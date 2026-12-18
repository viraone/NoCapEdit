// The Android emulator, for the page (desktop app only).
//
// The page can: ask whether an emulator is running, send it a finished video, watch its screen,
// tap and type on it, and have Instagram opened on that video and walked through the Reel steps.
// Everything goes through `adb`, the Android tool already on this Mac; the page never runs a
// command of its own, it only picks from the fixed list below (desktop/preload.cjs).
//
// Sharing is its own call ("phone:share"), made only when the page asks for it.
import { app, ipcMain, nativeImage } from "electron";
import { execFile, execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterShare } from "./lib/afterShare.mjs";
import { isAppUrl } from "./lib/appUrl.mjs";
import { findFfmpeg } from "./ffmpegHost.mjs";
import { inOnePiece } from "./lib/joinVideo.mjs";
import { cleanMentions, findMentionRow } from "./lib/mentions.mjs";
import { Busy, createGate } from "./lib/oneAtATime.mjs";
import { barNames, byThemAlone, pickTrack } from "./lib/songPick.mjs";
import { clearlyNoSong, hasStickers } from "./lib/storyDraft.mjs";
import { cleanLinkPos, stickerTarget } from "./lib/stickerPos.mjs";
import { clearingKeys, guardedSteps } from "./lib/guardedType.mjs";
import { runPost } from "./lib/postRun.mjs";
import { walkTikTok } from "./lib/tiktokWalk.mjs";
import { keepingShape, preparePost, shapeChoice, sharePrepared, windowPostWanted } from "./lib/windowPost.mjs";
import { highlightNames, highlightsInView, onProfile } from "./lib/highlights.mjs";
import { AFTER_MS, BEFORE_MS, insightDate, insightNumbers, oldestInView, rowKey, rowsAged } from "./lib/results.mjs";
import {
  ANIMATION_KEYS,
  avdImageDir,
  cleanLinkUrl,
  emulatorStatus,
  findHighlight,
  findUi,
  firstDevice,
  inputTextPieces,
  INSTAGRAM,
  INSTAGRAM_REEL,
  INSTAGRAM_STORY,
  launchFailure,
  parseAvdList,
  parseUi,
  PHONE_FOLDER,
  phoneFileName,
  pickAvd,
  pickResult,
  restoreSetting,
  screenSize,
  shellQuote,
  songQuery,
  storyAgeMinutes,
  storyOwner,
  STORY_SLOTS,
  storySlotY,
  streamSize,
  thumbnailMinutes,
  typeable,
  wallMinutes,
} from "./lib/phone.mjs";

const MEDIA_URI = /^content:\/\/media\/external\/video\/media\/\d+$/;
/** Keys the page may press: Home, Back, Enter, Delete, Tab, arrows, app switcher. */
const KEYS = new Set([3, 4, 66, 67, 61, 19, 20, 21, 22, 187]);
/** Longest side of the streamed picture, in pixels. */
const STREAM_LONG_SIDE = 1212;

/** @type {string | null | undefined} */
let adbPath;

function adbCandidates() {
  return [
    process.env.NOCAP_ADB,
    "/opt/homebrew/share/android-commandlinetools/platform-tools/adb",
    path.join(os.homedir(), "Library/Android/sdk/platform-tools/adb"),
    "/opt/homebrew/bin/adb",
    "/usr/local/bin/adb",
  ].filter((p) => typeof p === "string" && p !== "");
}

async function findAdb() {
  if (adbPath !== undefined) return adbPath;
  adbPath = null;
  if (process.env.NOCAP_ADB === "off") return adbPath;
  for (const file of adbCandidates()) {
    try {
      await fsp.access(/** @type {string} */ (file), fs.constants.X_OK);
      adbPath = /** @type {string} */ (file);
      break;
    } catch {
      // not here; try the next place
    }
  }
  return adbPath;
}

/**
 * Runs adb and returns what it printed. Rejects when adb is missing, fails or takes too long.
 * @param {string[]} args
 * @param {{ timeout?: number, serial?: string | null }} [opts]
 * @returns {Promise<string>}
 */
async function adb(args, opts = {}) {
  const file = await findAdb();
  if (!file) throw new Error("adb was not found on this Mac.");
  const full = opts.serial ? ["-s", opts.serial, ...args] : args;
  return new Promise((resolve, reject) => {
    execFile(file, full, { timeout: opts.timeout ?? 20_000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(String(stderr || err.message).trim().slice(0, 300)));
      else resolve(String(stdout));
    });
  });
}

/** `adb shell` with each argument quoted for the phone's own shell. */
function sh(/** @type {string | null} */ serial, /** @type {string[]} */ args, timeout = 20_000) {
  return adb(["shell", args.map(shellQuote).join(" ")], { serial, timeout });
}

const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

async function device() {
  try {
    return firstDevice(await adb(["devices"], { timeout: 6000 }));
  } catch {
    return null;
  }
}

async function requireDevice() {
  const serial = await device();
  if (!serial) throw new Error("The Android emulator is not running.");
  return serial;
}

// ---- Starting the emulator ------------------------------------------------------------------

/** How long a started emulator may take to show up before it counts as not running. */
const LAUNCH_WAIT_MS = 5 * 60_000;

/** @type {string[] | undefined} */
let emulatorPaths;

/**
 * Every emulator program on this Mac. There can be two (Android Studio's SDK and the command-line
 * tools'), each with its own system images, so a virtual phone made with one only starts from that one.
 */
async function findEmulators() {
  if (emulatorPaths !== undefined) return emulatorPaths;
  emulatorPaths = [];
  if (process.env.NOCAP_EMULATOR === "off") return emulatorPaths;
  const places = [process.env.NOCAP_EMULATOR, path.join(os.homedir(), "Library/Android/sdk/emulator/emulator"), "/opt/homebrew/share/android-commandlinetools/emulator/emulator"];
  for (const file of places) {
    if (typeof file !== "string" || file === "" || emulatorPaths.includes(file)) continue;
    try {
      await fsp.access(file, fs.constants.X_OK);
      emulatorPaths.push(file);
    } catch {
      // not here; try the next place
    }
  }
  return emulatorPaths;
}

const findEmulator = async () => (await findEmulators())[0] ?? null;

/**
 * The emulator program that can start this virtual phone: the one whose SDK holds the phone's
 * system image. Falls back to the first program found.
 * @param {string} avd
 * @returns {Promise<{ file: string, sdk: string | null } | null>}
 */
async function emulatorFor(avd) {
  const all = await findEmulators();
  if (all.length === 0) return null;
  try {
    const home = process.env.ANDROID_AVD_HOME || path.join(os.homedir(), ".android/avd");
    const image = avdImageDir(await fsp.readFile(path.join(home, `${avd}.avd`, "config.ini"), "utf8"));
    for (const file of image ? all : []) {
      const sdk = path.dirname(path.dirname(file));
      if (fs.existsSync(path.join(sdk, /** @type {string} */ (image)))) return { file, sdk };
    }
  } catch {
    // no readable config: let the first program work it out
  }
  return { file: all[0], sdk: null };
}

/** @type {{ at: number, list: string[] } | null} */
let avdCache = null;

/** The virtual phones set up on this Mac, by name. Empty when the emulator program is missing. */
async function listAvds() {
  const file = await findEmulator();
  if (!file) return [];
  if (avdCache && Date.now() - avdCache.at < 30_000) return avdCache.list;
  const list = await new Promise((/** @type {(list: string[]) => void} */ resolve) => {
    execFile(file, ["-list-avds"], { timeout: 10_000 }, (err, stdout) => resolve(err ? [] : parseAvdList(String(stdout))));
  });
  avdCache = { at: Date.now(), list };
  return list;
}

// The virtual phone that ran last is the one the button starts. Kept beside the projects, not in them.
const lastAvdFile = () => path.join(app.getPath("userData"), "emulator.json");
/** @type {string | null | undefined} */
let lastAvdName;

function lastAvd() {
  if (lastAvdName !== undefined) return lastAvdName;
  lastAvdName = null;
  try {
    const saved = JSON.parse(fs.readFileSync(lastAvdFile(), "utf8")).avd;
    if (typeof saved === "string") lastAvdName = saved;
  } catch {
    // nothing remembered yet
  }
  return lastAvdName;
}

function rememberAvd(/** @type {string} */ name) {
  if (!/^[A-Za-z0-9._-]+$/.test(name) || name === lastAvd()) return;
  lastAvdName = name;
  try {
    fs.writeFileSync(lastAvdFile(), JSON.stringify({ avd: name }));
  } catch {
    // remembering is a convenience; the first phone in the list is started instead
  }
}

/** The emulator this app started and is still waiting for. @type {{ avd: string, at: number, until: number } | null} */
let launch = null;
/** Why the last start did not work, until the next one. @type {string | null} */
let launchError = null;

/**
 * Whether an emulator is on (running and finished starting up), starting, or off.
 * @param {string} devices what `adb devices` printed
 * @returns {Promise<{ state: "on" | "starting" | "off", avd?: string }>}
 */
async function emulatorState(devices) {
  const emu = emulatorStatus(devices);
  if (emu.state === "ready" && emu.serial) {
    let booted = false;
    let name = "";
    try {
      booted = (await sh(emu.serial, ["getprop", "sys.boot_completed"], 5000)).trim() === "1";
      if (booted) name = (await sh(emu.serial, ["getprop", "ro.boot.qemu.avd_name"], 5000)).trim();
    } catch {
      // it is listed but not answering yet
    }
    if (!booted) return { state: "starting", avd: launch?.avd };
    if (name) rememberAvd(name);
    launch = null;
    launchError = null;
    return { state: "on", avd: name || undefined };
  }
  if (emu.state === "starting") return { state: "starting", avd: launch?.avd };
  if (launch && Date.now() < launch.until) return { state: "starting", avd: launch.avd };
  launch = null;
  return { state: "off" };
}

async function devicesText() {
  try {
    return await adb(["devices"], { timeout: 6000 });
  } catch {
    return "";
  }
}

/**
 * Starts a virtual phone in the emulator's own window and returns at once; the page then asks
 * `phone:info` until it is on. The emulator keeps running when this app quits.
 * @param {unknown} asked the virtual phone's name, or nothing for the one used last
 */
async function launchEmulator(asked) {
  if (!(await findEmulator())) throw new Error("The Android emulator program was not found on this Mac.");
  const now = await emulatorState(await devicesText());
  if (now.state !== "off") return { state: now.state, avd: now.avd ?? "" };
  avdCache = null;
  const avd = pickAvd(await listAvds(), typeof asked === "string" ? asked : null, lastAvd());
  if (!avd) throw new Error("No virtual phone is set up yet. Make one in Android Studio (Device Manager) first.");

  const program = await emulatorFor(avd);
  if (!program) throw new Error("The Android emulator program was not found on this Mac.");

  launchError = null;
  // What the emulator prints goes to a file, so a start that fails can say why.
  const logFile = path.join(app.getPath("userData"), "emulator.log");
  const out = fs.openSync(logFile, "w");
  let child;
  try {
    // The SDK is named so the emulator looks for the phone's system image in the right one.
    const env = program.sdk ? { ...process.env, ANDROID_SDK_ROOT: program.sdk, ANDROID_HOME: program.sdk } : process.env;
    child = spawn(program.file, ["-avd", avd], { detached: true, stdio: ["ignore", out, out], env });
  } finally {
    fs.closeSync(out);
  }
  const mine = { avd, at: Date.now(), until: Date.now() + LAUNCH_WAIT_MS };
  launch = mine;
  child.on("error", (e) => {
    if (launch !== mine) return;
    launch = null;
    launchError = `The emulator could not be started: ${e.message}`.slice(0, 300);
  });
  child.on("exit", (code) => {
    // Still waiting for it and it has gone: the start failed. (Once it is on, `launch` is cleared.)
    if (launch !== mine) return;
    if (code === 0) {
      // A clean exit can be the starter handing over to the emulator proper: give that a moment to appear.
      mine.until = Math.min(mine.until, Date.now() + 30_000);
      return;
    }
    launch = null;
    let log = "";
    try {
      log = fs.readFileSync(logFile, "utf8").slice(-4000);
    } catch {
      // no log; the plain message is used
    }
    launchError = launchFailure(log);
  });
  child.unref();
  return { state: "starting", avd };
}

async function phoneInfo() {
  if (!(await findAdb())) return { available: false, reason: "The Android tool (adb) is not installed on this Mac.", emulator: "off" };
  const devices = await devicesText();
  const emu = await emulatorState(devices);
  /** What the Start button needs: the state, the virtual phones to pick from, and the one it would start. */
  let extra;
  if (emu.state === "on") {
    extra = { emulator: emu.state, avd: emu.avd };
  } else {
    const avds = await listAvds();
    extra = { emulator: emu.state, avds, avd: emu.avd ?? pickAvd(avds, null, lastAvd()) ?? undefined, launchError: launchError ?? undefined };
  }
  // While it starts up nothing is sent anywhere, not even to a real phone that happens to be plugged in.
  if (emu.state === "starting") return { available: false, reason: "The Android emulator is starting up.", ...extra };
  const serial = firstDevice(devices);
  if (!serial) return { available: false, reason: "The Android emulator is off.", ...extra };
  let size = null;
  let instagram = false;
  try {
    size = screenSize(await sh(serial, ["wm", "size"], 6000));
    instagram = (await sh(serial, ["pm", "list", "packages", INSTAGRAM], 8000)).includes(`package:${INSTAGRAM}`);
  } catch {
    // answered once already, so it is there; the details are optional
  }
  return { available: true, device: serial, width: size?.width ?? 1080, height: size?.height ?? 1920, instagram, ...extra };
}

// ---- Sending a video ------------------------------------------------------------------------

/** @type {Map<string, { file: string, sender: import("electron").WebContents }>} */
const uploads = new Map();
let nextUpload = 1;

function uploadRoot() {
  return path.join(fs.realpathSync(app.getPath("temp")), "nocap-edit-phone");
}

/**
 * Copies an uploaded file to the phone's gallery and returns its gallery address.
 * @param {string} file @param {string} name
 */
async function pushToPhone(file, name) {
  const serial = await requireDevice();
  const remote = `${PHONE_FOLDER}/${phoneFileName(name)}`;
  await sh(serial, ["mkdir", "-p", PHONE_FOLDER]);
  const ready = await inOnePiece(file, findFfmpeg);
  try {
    await adb(["push", ready.file, remote], { serial, timeout: 10 * 60_000 });
  } finally {
    await ready.done();
  }
  // Tells the gallery about the file right away; it answers with the file's gallery address.
  await sh(serial, ["content", "call", "--uri", "content://media", "--method", "scan_file", "--arg", remote], 30_000);
  const rows = await sh(serial, ["content", "query", "--uri", "content://media/external/video/media", "--projection", "_id", "--where", `_data LIKE '%/${phoneFileName(name)}'`], 15_000);
  const ids = [...rows.matchAll(/_id=(\d+)/g)].map((m) => Number(m[1]));
  if (!ids.length) throw new Error("The video reached the phone but the gallery did not list it.");
  return { path: remote, uri: `content://media/external/video/media/${Math.max(...ids)}` };
}

// ---- Watching the screen --------------------------------------------------------------------

/** @type {{ child: import("node:child_process").ChildProcess | null, sender: import("electron").WebContents, wanted: boolean } | null} */
let screen = null;

async function startScreen(/** @type {import("electron").WebContents} */ sender) {
  stopScreen();
  const serial = await requireDevice();
  const file = /** @type {string} */ (await findAdb());
  const size = streamSize(screenSize(await sh(serial, ["wm", "size"], 6000)) ?? { width: 1080, height: 1920 }, STREAM_LONG_SIDE);
  const state = { child: /** @type {import("node:child_process").ChildProcess | null} */ (null), sender, wanted: true };
  screen = state;
  const run = () => {
    if (!state.wanted || sender.isDestroyed()) return;
    // The phone's own screen recorder, writing raw H.264 to adb's output. It stops by itself after
    // three minutes at most, so it is started again each time it ends.
    const child = spawn(file, ["-s", serial, "exec-out", "screenrecord", "--output-format=h264", "--bit-rate", "6000000", "--size", `${size.width}x${size.height}`, "--time-limit", "170", "-"], {
      stdio: ["ignore", "pipe", "ignore"],
    });
    state.child = child;
    const started = Date.now();
    child.stdout.on("data", (chunk) => {
      if (state.wanted && !sender.isDestroyed()) sender.send("phone:video", chunk);
    });
    child.on("close", () => {
      state.child = null;
      if (!state.wanted || sender.isDestroyed()) return;
      sender.send("phone:video", null); // a new stream follows: the page starts its decoder afresh
      setTimeout(run, Date.now() - started < 2000 ? 1500 : 100);
    });
  };
  run();
  return size;
}

function stopScreen() {
  if (!screen) return;
  screen.wanted = false;
  screen.child?.kill("SIGKILL");
  screen = null;
}

// ---- Touch and typing -----------------------------------------------------------------------

const whole = (/** @type {unknown} */ n, max = 10_000) => (typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n))) : null);

/** Types text into whatever has the cursor. `asWritten` keeps a keyboard from capitalising sentence starts. Returns the characters it could not type. */
async function typeText(/** @type {string} */ serial, /** @type {string} */ text, asWritten = false) {
  const { lines, dropped } = typeable(text.slice(0, 2500));
  for (let i = 0; i < lines.length; i++) {
    for (const step of asWritten ? guardedSteps(lines[i]) : [{ text: lines[i] }]) {
      if ("keys" in step) await sh(serial, ["input", "keyevent", ...step.keys.map(String)], 30_000);
      else for (const piece of inputTextPieces(step.text)) await sh(serial, ["input", "text", piece], 30_000);
    }
    if (i < lines.length - 1) await sh(serial, ["input", "keyevent", "66"]);
  }
  return dropped;
}

/** @param {unknown} action */
async function phoneInput(action) {
  const serial = await requireDevice();
  const a = /** @type {Record<string, unknown>} */ (action && typeof action === "object" ? action : {});
  if (a.kind === "tap") {
    const [x, y] = [whole(a.x), whole(a.y)];
    if (x === null || y === null) throw new Error("bad tap");
    await sh(serial, ["input", "tap", String(x), String(y)]);
  } else if (a.kind === "swipe") {
    const [x1, y1, x2, y2] = [whole(a.x1), whole(a.y1), whole(a.x2), whole(a.y2)];
    const ms = whole(a.ms, 3000) ?? 200;
    if (x1 === null || y1 === null || x2 === null || y2 === null) throw new Error("bad swipe");
    await sh(serial, ["input", "swipe", String(x1), String(y1), String(x2), String(y2), String(Math.max(60, ms))]);
  } else if (a.kind === "key") {
    if (typeof a.code !== "number" || !KEYS.has(a.code)) throw new Error("bad key");
    await sh(serial, ["input", "keyevent", String(a.code)]);
  } else if (a.kind === "text") {
    if (typeof a.text !== "string") throw new Error("bad text");
    return { dropped: await typeText(serial, a.text) };
  } else {
    throw new Error("bad input");
  }
  return {};
}

// ---- Instagram ------------------------------------------------------------------------------

/** What is on the phone's screen right now. Tried a few times: a playing video can make the dump fail. */
async function look(/** @type {string} */ serial) {
  for (let i = 0; i < 4; i++) {
    try {
      // The old file goes first: Android's reader gives up on a screen that keeps moving ("could not get
      // idle state"), and the last screen it did read must not be taken for this one.
      const xml = await adb(["shell", "rm -f /sdcard/nocap-ui.xml; uiautomator dump /sdcard/nocap-ui.xml >/dev/null 2>&1; cat /sdcard/nocap-ui.xml"], { serial, timeout: 20_000 });
      if (xml.includes("<hierarchy")) {
        screenUnread = false;
        return parseUi(xml);
      }
    } catch {
      // try again
    }
    await wait(700);
  }
  screenUnread = true;
  return [];
}

/** True when the last look() got nothing from Android at all (the screen kept moving, or adb failed). */
let screenUnread = false;
const UNREAD = "The app could not read the phone's screen (it keeps moving), so it cannot tell what Instagram is showing.";

// Instagram's speech bubbles and feed never stop moving, and Android will not read a moving screen.
// For the steps that need those screens (Highlight, cover, Home) the emulator's animations are turned
// off and then put back. Only ever on an emulator: a real phone's settings are left alone.

/** What the speeds were, kept on disk while they are off, so a quit in the middle can still be undone. */
const stillFile = () => path.join(app.getPath("userData"), "emulator-animations.json");
/** @type {{ serial: string, depth: number, before: Promise<Record<string, string>> } | null} */
let still = null;
/** Putting back runs to its end before the speeds are read again. */
let restoring = Promise.resolve();

async function stopAnimations(/** @type {string} */ serial) {
  await restoring;
  /** @type {Record<string, string>} */
  let before = {};
  try {
    // Left over from a run that never finished: those are the real values, not the zeros on the phone now.
    before = JSON.parse(await fsp.readFile(stillFile(), "utf8"));
  } catch {
    for (const key of ANIMATION_KEYS) before[key] = (await sh(serial, ["settings", "get", "global", key], 6000)).trim();
    await fsp.writeFile(stillFile(), JSON.stringify(before));
  }
  for (const key of ANIMATION_KEYS) await sh(serial, ["settings", "put", "global", key, "0"], 6000);
  return before;
}

async function restoreAnimations(/** @type {string} */ serial, /** @type {Record<string, string>} */ before) {
  for (const key of ANIMATION_KEYS) await sh(serial, restoreSetting(key, before[key]), 6000);
  await fsp.rm(stillFile(), { force: true });
}

/**
 * Runs `work` with the emulator's animations off. Calls inside one another share the one switch.
 * @template T
 * @param {string} serial
 * @param {() => Promise<T>} work
 * @returns {Promise<T>}
 */
async function withStillScreen(serial, work) {
  if (!serial.startsWith("emulator-")) return work();
  still ??= { serial, depth: 0, before: stopAnimations(serial).catch(() => ({})) };
  const mine = still;
  mine.depth++;
  try {
    await mine.before;
    return await work();
  } finally {
    if (--mine.depth === 0) {
      still = null;
      restoring = mine.before.then((before) => (Object.keys(before).length ? restoreAnimations(serial, before) : undefined)).catch(() => undefined);
      await restoring;
    }
  }
}

/** The app is quitting in the middle of a step: put the speeds back before it goes. */
function restoreAnimationsNow() {
  if (!still || !adbPath) return;
  try {
    const before = JSON.parse(fs.readFileSync(stillFile(), "utf8"));
    for (const key of ANIMATION_KEYS) execFileSync(adbPath, ["-s", still.serial, "shell", restoreSetting(key, before[key]).map(shellQuote).join(" ")], { timeout: 5000 });
    fs.rmSync(stillFile(), { force: true });
  } catch {
    // the file stays, and the next step puts them back
  }
}

/**
 * Waits until an element shows up, closing Instagram's own pop-up sheets on the way.
 * @param {string} serial
 * @param {{ id?: string, text?: string, desc?: string }} want
 * @param {number} [ms]
 */
async function waitFor(serial, want, ms = 20_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const nodes = await look(serial);
    const hit = findUi(nodes, want);
    if (hit) return { hit, nodes };
    // Android's own "fill in your address" suggestion hides everything else from the dump; Escape closes it.
    // Seen 2026-12-01 on Instagram's location search: the suggestion reads as 5 items, with its own name.
    if (nodes.some((n) => n.id === "autofill_dataset_picker") || (nodes.length > 0 && nodes.length <= 4 && nodes.some((n) => n.id === "text1"))) await sh(serial, ["input", "keyevent", "111"]);
    const sheet = findUi(nodes, { desc: "Close sheet" });
    if (sheet) await sh(serial, ["input", "tap", String(sheet.x), String(sheet.y)]);
    // A one-time notice ("Your text and stickers will be translated" and the like): its only job is to be read.
    const notice = findUi(nodes, { id: "igds_headline_headline" }) && findUi(nodes, { id: "primary_button", text: "OK" });
    if (notice) await sh(serial, ["input", "tap", String(notice.x), String(notice.y)]);
    await wait(600);
  }
  return null;
}

const tap = (/** @type {string} */ serial, /** @type {{ x: number, y: number }} */ n) => sh(serial, ["input", "tap", String(n.x), String(n.y)]);

/** The Post window's prepared post, until it is shared or Instagram is handed anything else. @type {import("./lib/windowPost.mjs").Wanted | null} */
let waitingPost = null;

/**
 * Closes Instagram and opens it again, before anything is handed to it. With an editor left open (a
 * run that failed, or one half done by hand) Instagram shows that old draft instead of the new media,
 * and the steps would work on, and could share, the wrong thing. Only ever on an emulator.
 */
async function startInstagramFresh(/** @type {string} */ serial) {
  waitingPost = null;
  await sh(serial, ["am", "force-stop", INSTAGRAM], 15_000);
  // A handoff to an Instagram that is not running yet lands on its home feed, so it is started first.
  await sh(serial, ["monkey", "-p", INSTAGRAM, "-c", "android.intent.category.LAUNCHER", "1"], 30_000);
  await wait(7000);
}

/** Hands a video in the phone's gallery to Instagram's Reel or Story screen. */
async function openInstagram(/** @type {string} */ serial, /** @type {"reel" | "story"} */ mode, /** @type {string} */ uri) {
  if (!MEDIA_URI.test(uri)) throw new Error("bad video address");
  await startInstagramFresh(serial);
  await sh(serial, [
    "am", "start", "-a", "android.intent.action.SEND", "-t", "video/mp4", "--eu", "android.intent.extra.STREAM", uri,
    "--grant-read-uri-permission", "-n", mode === "story" ? INSTAGRAM_STORY : INSTAGRAM_REEL,
  ]);
}

const TIKTOK = "com.zhiliaoapp.musically";

/**
 * Hands a video in the phone's gallery to TikTok and stops there. Nothing is tapped in TikTok, so
 * nothing can be posted from here. TikTok is closed first so an old draft is never shown instead.
 */
async function openTikTok(/** @type {string} */ serial, /** @type {string} */ uri) {
  if (!MEDIA_URI.test(uri)) throw new Error("bad video address");
  const packages = await sh(serial, ["pm", "list", "packages", TIKTOK], 15_000);
  if (!packages.includes(`package:${TIKTOK}`)) throw new Error("TikTok is not on the virtual phone. Install it there first.");
  // Without this permission TikTok takes the video, cannot read it and closes itself. Allowing it is the user's call.
  const details = await sh(serial, ["dumpsys", "package", TIKTOK], 15_000);
  if (!/(READ_MEDIA_VIDEO|READ_EXTERNAL_STORAGE): granted=true/.test(details))
    throw new Error("TikTok is not allowed to see this phone's videos. On the virtual phone: Settings, Apps, TikTok, Permissions, Photos and videos, Allow all. Then press the button again.");
  await sh(serial, ["am", "force-stop", TIKTOK], 15_000);
  // Started first, as for Instagram, so the video does not arrive while TikTok is still starting.
  await sh(serial, ["monkey", "-p", TIKTOK, "-c", "android.intent.category.LAUNCHER", "1"], 30_000);
  await wait(7000);
  await sh(serial, [
    "am", "start", "-a", "android.intent.action.SEND", "-t", "video/mp4", "--eu", "android.intent.extra.STREAM", uri,
    "--grant-read-uri-permission", "-n", `${TIKTOK}/com.ss.android.ugc.aweme.share.SystemShareActivity`,
  ], 30_000);
  await wait(5000);
  const activities = await sh(serial, ["dumpsys", "activity", "activities"], 15_000);
  if (!(activities.match(/topResumedActivity=.*/)?.[0] ?? "").includes(`${TIKTOK}/`))
    throw new Error("TikTok did not open with the video. The video is in the phone's gallery: pick it in TikTok.");
}

/**
 * Shows Instagram's own home feed, if that can be done without losing anything: Instagram is brought
 * to the front, and its Home tab is tapped when it is on screen. With an editor or a draft open the
 * tab is not there; nothing is pressed then, so no draft is ever discarded from here.
 * @returns {Promise<{ state: "home" | "busy" }>}
 */
async function instagramHome() {
  const serial = await requireDevice();
  const focus = await sh(serial, ["dumpsys", "window"], 15_000).catch(() => "");
  const inFront = (focus.match(/mCurrentFocus=.*/)?.[0] ?? "").includes(`${INSTAGRAM}/`);
  if (!inFront) {
    const running = (await sh(serial, ["pidof", INSTAGRAM]).catch(() => "")).trim() !== "";
    await sh(serial, ["monkey", "-p", INSTAGRAM, "-c", "android.intent.category.LAUNCHER", "1"], 30_000);
    await wait(running ? 1500 : 7000);
  }
  for (let i = 0; i < 2; i++) {
    const tab = findUi(await look(serial), { id: "feed_tab" });
    if (tab) {
      await tap(serial, tab);
      return { state: "home" };
    }
    await wait(700);
  }
  return { state: "busy" };
}

/** Everything that drives Instagram goes through here, one at a time: two at once would tap each other's screens. */
const gate = createGate();

class Stopped extends Error {}

/**
 * Walks Instagram through the Reel steps the user ticked, up to but not including Share.
 * @param {import("electron").WebContents} sender
 * @param {string} uri
 * @param {Record<string, unknown>} raw
 * @param {{ cancelled: boolean }} mine this run's own Stop flag
 */
async function runReel(sender, uri, raw, mine) {
  const serial = await requireDevice();
  const o = {
    keepFull: raw.keepFull !== false,
    next: raw.next !== false,
    overlay: typeof raw.overlay === "string" ? raw.overlay.trim().slice(0, 200) : "",
    caption: typeof raw.caption === "string" ? raw.caption.trim().slice(0, 2200) : "",
    location: typeof raw.location === "string" ? raw.location.trim().slice(0, 80) : "",
    people: Array.isArray(raw.people) ? raw.people.filter((p) => typeof p === "string").map((p) => p.trim().replace(/^@/, "")).filter((p) => /^[A-Za-z0-9._]{1,30}$/.test(p)).slice(0, 10) : [],
  };
  /** @type {string[]} */
  const notes = [];
  /** Things asked for that did not happen: nothing is shared by itself while there are any. @type {string[]} */
  const problems = [];
  const step = async (/** @type {string} */ label, /** @type {() => Promise<void>} */ fn) => {
    if (mine.cancelled) throw new Stopped("Stopped.");
    if (!sender.isDestroyed()) sender.send("phone:step", label);
    await fn();
  };
  const need = async (/** @type {{ id?: string, text?: string, desc?: string }} */ want, /** @type {string} */ what, ms = 20_000) => {
    const found = await waitFor(serial, want, ms);
    if (!found) throw new Error(`Instagram did not show ${what}. Finish in the phone panel.`);
    return found;
  };
  const shareScreen = () => need({ id: "caption_input_text_view" }, "the caption screen");

  try {
    await step("Opening Instagram", async () => {
      await openInstagram(serial, "reel", uri);
      await need({ id: "clips_right_action_button" }, "the Reel editor", 40_000);
    });

    if (!o.keepFull) {
      await step("Opening the trim tools", async () => {
        const { hit } = await need({ id: "clips_left_action_button" }, "the Edit video button");
        await tap(serial, hit);
      });
      return { ready: false, stoppedAt: "trim", notes, problems };
    }

    if (o.overlay) {
      await step("Adding the text", async () => {
        const { hit } = await need({ id: "clips_action_bar_add_text_button" }, "the Text button");
        await tap(serial, hit);
        await need({ id: "text_composer_edit_text" }, "the text box");
        const dropped = await typeText(serial, o.overlay);
        if (dropped.length) notes.push(`Left out of the text (the phone cannot type them): ${dropped.join(" ")}`);
        const done = await need({ id: "done_button" }, "the Done button");
        await tap(serial, done.hit);
        await need({ id: "clips_right_action_button" }, "the Reel editor");
      });
    }

    if (!o.next) return { ready: false, stoppedAt: "editor", notes, problems };

    await step("Going to the caption screen", async () => {
      const { hit } = await need({ id: "clips_right_action_button" }, "the Next button");
      await tap(serial, hit);
      await shareScreen();
    });

    if (o.caption) {
      await step("Writing the caption", async () => {
        const { hit } = await shareScreen();
        await tap(serial, hit);
        await wait(900);
        const dropped = await typeText(serial, o.caption, true);
        if (dropped.length) notes.push(`Left out of the caption (the phone cannot type them): ${dropped.join(" ")}`);
        // The tick at the top right closes the keyboard and keeps the caption.
        const nodes = await look(serial);
        const done = findUi(nodes, { desc: "Done" });
        if (done) await tap(serial, done);
        else await sh(serial, ["input", "keyevent", "4"]);
        await shareScreen();
      });
    }

    if (o.location) {
      await step("Adding the location", async () => {
        const { hit } = await need({ text: "Add location" }, "Add location");
        await tap(serial, hit);
        const box = await need({ id: "row_search_edit_text" }, "the location search");
        const clear = findUi(box.nodes, { desc: "Clear text" });
        if (clear) await tap(serial, clear);
        else await tap(serial, box.hit);
        await wait(500);
        await typeText(serial, o.location);
        await wait(3500);
        const row = pickResult(await look(serial), "row_venue_title", o.location);
        if (!row) {
          problems.push(`No place found for "${o.location}".`);
          await sh(serial, ["input", "keyevent", "4"]);
          await wait(600);
          if (!(await waitFor(serial, { id: "caption_input_text_view" }, 3000))) await sh(serial, ["input", "keyevent", "4"]);
        } else {
          notes.push(`Location: ${row.text}`);
          await tap(serial, row);
        }
        await shareScreen();
      });
    }

    if (o.people.length) {
      await step("Tagging people", async () => {
        const { hit } = await need({ text: "Tag people" }, "Tag people");
        await tap(serial, hit);
        for (const person of o.people) {
          if (mine.cancelled) throw new Stopped("Stopped.");
          const add = await need({ id: "add_people_tag_button" }, "the Add tag button");
          await tap(serial, add.hit);
          await need({ id: "search_edit_text" }, "the people search");
          await typeText(serial, person);
          await wait(3500);
          // Only an exact match of the username is tagged; a near miss would tag a stranger.
          const row = (await look(serial)).find((n) => n.id === "row_search_user_username" && n.text.trim().toLowerCase() === person.toLowerCase());
          if (row) {
            await tap(serial, row);
            notes.push(`Tagged @${person}`);
          } else {
            problems.push(`No account named exactly @${person}; not tagged.`);
            await sh(serial, ["input", "keyevent", "4"]);
            await wait(600);
            if (!(await waitFor(serial, { id: "add_people_tag_button" }, 3000))) await sh(serial, ["input", "keyevent", "4"]);
          }
        }
        const done = await need({ id: "clips_people_tagging_done_button" }, "the Done button");
        await tap(serial, done.hit);
        await shareScreen();
      });
    }

    // Stop pressed during the last step must not read as "ready".
    if (mine.cancelled) throw new Stopped("Stopped.");
    return { ready: true, notes, problems };
  } catch (err) {
    if (err instanceof Stopped) return { ready: false, stoppedAt: "cancelled", notes, problems };
    return { ready: false, stoppedAt: "failed", error: err instanceof Error ? err.message : String(err), notes, problems };
  }
}

// ---- Story ------------------------------------------------------------------------------------

/**
 * Types into the field with this id and checks what landed there: typed too soon after a tap, the
 * first letters can be lost while the keyboard opens. One retry; returns false when it still differs.
 * @param {string} serial @param {string} fieldId @param {string} text plain keyboard characters
 */
async function typeChecked(serial, fieldId, text) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const field = findUi(await look(serial), { id: fieldId });
    if (!field) return false;
    await tap(serial, field);
    await wait(1400);
    if (field.text && attempt > 0) for (const keys of clearingKeys(field.text.length)) await sh(serial, ["input", "keyevent", ...keys.map(String)], 60_000);
    await typeText(serial, text, fieldId === "caption_input_text_view");
    await wait(700);
    const now = findUi(await look(serial), { id: fieldId });
    if (now && now.text.trim() === text.trim()) return true;
  }
  return false;
}

/**
 * Drags a sticker (or a line of text) on the Story to a height on the screen. A drag lands a little
 * short of where it was aimed, so it is corrected once.
 * @param {string} serial
 * @param {(n: import("./lib/phone.mjs").UiNode) => boolean} which
 * @param {number} targetY
 * @param {number} [targetX] left out, the sticker keeps its place across the screen
 */
async function dragSticker(serial, which, targetY, targetX) {
  for (let i = 0; i < 2; i++) {
    const node = (await look(serial)).find(which);
    if (!node) return false;
    if (Math.abs(node.y - targetY) < 50 && (targetX === undefined || Math.abs(node.x - targetX) < 50)) return true;
    await sh(serial, ["input", "swipe", String(node.x), String(node.y), String(targetX ?? node.x), String(targetY), "900"]);
    await wait(900);
  }
  return true;
}

const isLinkSticker = (/** @type {import("./lib/phone.mjs").UiNode} */ n) => n.desc.startsWith("Sticker. Touch and hold");
const isTextSticker = (/** @type {import("./lib/phone.mjs").UiNode} */ n) => n.desc.includes(", Sticker. Touch and hold");

// ---- A song from Instagram's own music list ---------------------------------------------------
// Instagram silences well-known songs that are part of an uploaded video, so the song is added with
// Instagram's Music button instead. Nothing here is guessed: the song is picked only when exactly one
// row in the search results is that title by that artist (of an explicit and clean pair, the clean one),
// and the player bar then names the same song.

/**
 * The song asked for: null for none, "half" when only the title or only the artist was given.
 * @param {unknown} raw
 * @returns {{ title: string, artist: string } | "half" | null}
 */
function wantedSong(raw) {
  if (!raw || typeof raw !== "object") return null;
  const text = (/** @type {unknown} */ v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 80) : "");
  const { title, artist } = /** @type {Record<string, unknown>} */ (raw);
  const song = { title: text(title), artist: text(artist) };
  if (!song.title && !song.artist) return null;
  return song.title && song.artist ? song : "half";
}

/**
 * With Instagram's music list open: searches for the song and puts it on the Story.
 * @param {string} serial
 * @param {{ title: string, artist: string }} want
 * @param {{ cancelled: boolean }} mine this run's own Stop flag
 * @returns {Promise<{ ok: true, title: string, artist: string } | { ok: false, why: string }>}
 */
async function pickSong(serial, want, mine) {
  const label = `"${want.title}" by ${want.artist}`;
  const no = (/** @type {string} */ why) => /** @type {const} */ ({ ok: false, why });
  // Without "(feat. …)", which Instagram writes its own way, and short enough for its search box.
  const query = typeable(songQuery(want.title, want.artist)).lines.join(" ").trim();
  if (!query) return no(`The phone cannot type ${label}, so no song was added.`);
  if (!(await waitFor(serial, { id: "row_search_edit_text" }, 15_000))) return no(`Instagram's music list did not open, so ${label} was not added.`);
  if (!(await typeChecked(serial, "row_search_edit_text", query))) return no(`The song's name did not type correctly into Instagram's music search, so ${label} was not added.`);

  // The results replace Instagram's own suggestions a moment after the typing.
  /** @type {ReturnType<typeof findTrack>} */
  let found = { row: null, count: 0, seen: [] };
  let results = false;
  for (const until = Date.now() + 15_000; Date.now() < until && found.count === 0; ) {
    await wait(1500);
    const nodes = await look(serial);
    if (!findUi(nodes, { id: "music_search_results_container" })) continue;
    results = true;
    // true: a title with "(feat. …)" that no row carries may be the row without it (baseTrack in lib/phone.mjs).
    found = pickTrack(nodes, want.title, want.artist, true);
  }
  if (!results) return no(`Instagram's music search showed no results, so ${label} was not added.`);
  if (found.count === 0) return no(`Instagram's music search has no song that is exactly ${label}, so no song was added.`);
  if (found.count > 1 || !found.row) return no(`Instagram's music search shows ${found.count} songs that are ${label}, so none was picked.`);

  if (mine.cancelled) throw new Stopped("Stopped.");
  await tap(serial, found.row);
  // The list can change under a tap, so the player bar has to name the same song before it is used.
  const bar = await waitFor(serial, { id: "audio_bar_select_tap_target" }, 12_000);
  const named = bar ? barNames(found.row.desc, bar.hit.desc, want.title, want.artist) : null;
  // A song by that artist alone must not turn into a version with others on it between row and bar.
  const widened = !!bar && byThemAlone(found.row.desc, want.title, want.artist) && !byThemAlone(bar.hit.desc, want.title, want.artist);
  if (!bar || !named || widened) return no(`Instagram did not show ${label} as the chosen song, so no song was added.`);
  if (mine.cancelled) throw new Stopped("Stopped.");
  await tap(serial, bar.hit);
  const done = await waitFor(serial, { id: "music_editor_done_button" }, 20_000);
  if (!done) return no(`Instagram did not show the song's Done button, so ${label} was not added.`);
  await tap(serial, done.hit);
  // With a song on the Story, Instagram takes its volume button away: that is the sign the song is there.
  const back = await waitFor(serial, { id: "your_story_share_shortcut_button" }, 20_000);
  if (!back || findUi(back.nodes, { desc: "Unmute volume" }) || findUi(back.nodes, { desc: "Mute volume" })) {
    return no(`Instagram did not confirm that ${label} is on the Story.`);
  }
  return { ok: true, title: named.title, artist: named.artist };
}

/**
 * From Instagram's music list or its clip screen back to the Story screen. Never discards the Story:
 * if a Back too many brings up "Discard edits?", "Keep editing" is tapped.
 * @param {string} serial
 */
async function backToStory(serial) {
  for (let i = 0; i < 6; i++) {
    const nodes = await look(serial);
    if (nodes.length > 0) {
      const keep = findUi(nodes, { id: "igds_alert_dialog_cancel_button" });
      if (keep) await tap(serial, keep);
      else if (findUi(nodes, { id: "your_story_share_shortcut_button" })) return true;
      else {
        const cancel = findUi(nodes, { id: "music_editor_cancel_button" });
        if (cancel) await tap(serial, cancel);
        else await sh(serial, ["input", "keyevent", "4"]);
      }
    }
    await wait(1100);
  }
  return false;
}

/**
 * Walks Instagram's Story screen through what the user ticked, up to but not including sharing.
 * @param {import("electron").WebContents} sender
 * @param {string} uri
 * @param {Record<string, unknown>} raw
 * @param {{ cancelled: boolean }} mine this run's own Stop flag
 */
async function runStory(sender, uri, raw, mine) {
  const serial = await requireDevice();
  const slot = (/** @type {unknown} */ v) => (typeof v === "string" && /** @type {readonly string[]} */ (STORY_SLOTS).includes(v) ? v : "middle");
  const o = {
    mute: raw.mute === true,
    overlay: typeof raw.overlay === "string" ? typeable(raw.overlay.trim().slice(0, 200)).lines.join(" ").trim() : "",
    overlayAt: slot(raw.overlayAt),
    linkUrl: cleanLinkUrl(raw.linkUrl),
    linkLabel: typeof raw.linkLabel === "string" ? typeable(raw.linkLabel.trim().slice(0, 60)).lines.join(" ").trim() : "",
    linkAt: slot(raw.linkAt),
    // Dragged in the preview: wins over linkAt.
    linkPos: cleanLinkPos(raw.linkPos),
    music: wantedSong(raw.music),
  };
  /** @type {string[]} */
  const notes = [];
  /** Things asked for that did not happen: nothing is shared by itself while there are any. @type {string[]} */
  const problems = [];
  if (o.music === "half") problems.push("A song needs both its title and its artist, so no song was added.");
  const song = typeof o.music === "object" ? o.music : null;
  // Instagram's song plays in place of the video's own sound, so that sound is always turned off first.
  if (song) o.mute = true;
  let muted = false;
  if (typeof raw.linkUrl === "string" && raw.linkUrl.trim() && !o.linkUrl) problems.push("The link is not a web address the phone can type, so no link sticker was added.");
  const step = async (/** @type {string} */ label, /** @type {() => Promise<void>} */ fn) => {
    if (mine.cancelled) throw new Stopped("Stopped.");
    if (!sender.isDestroyed()) sender.send("phone:step", label);
    await fn();
  };
  const need = async (/** @type {{ id?: string, text?: string, desc?: string }} */ want, /** @type {string} */ what, ms = 20_000) => {
    const found = await waitFor(serial, want, ms);
    // An unread screen is not Instagram's doing: say so (2026-12-07, a Story stopped with the Story screen up).
    if (!found) throw new Error(`${screenUnread ? UNREAD : `Instagram did not show ${what}.`} Finish in the phone panel.`);
    return found;
  };
  const editor =() => need({ id: "your_story_share_shortcut_button" }, "the Story screen");

  try {
    const screen = screenSize(await sh(serial, ["wm", "size"], 6000));
    const height = screen?.height ?? 2424;

    await step("Opening Instagram", async () => {
      await openInstagram(serial, "story", uri);
      const { nodes } = await need({ id: "your_story_share_shortcut_button" }, "the Story screen", 40_000);
      if (hasStickers(nodes)) throw new Error("Instagram showed a Story that already had things on it, not the new one. Discard it in the phone panel.");
    });

    if (o.mute) {
      await step("Muting the video's sound", async () => {
        // Since Instagram 455 (2026-12-04) the button sits behind "Show more tools", and tapping it closes that
        // menu again. So the menu is opened to find it, opened once more to see that it now says "Unmute",
        // and closed, which leaves the screen as the next steps know it.
        const volume = async () => {
          let nodes = (await editor()).nodes;
          const more = findUi(nodes, { desc: "Mute volume" }) || findUi(nodes, { desc: "Unmute volume" }) ? null : findUi(nodes, { desc: "Show more tools" });
          if (more) {
            await tap(serial, more);
            await wait(700);
            nodes = await look(serial);
          }
          return { nodes, opened: !!more };
        };
        const closeTools = async (/** @type {Awaited<ReturnType<typeof look>>} */ nodes) => {
          const fewer = findUi(nodes, { desc: "Show fewer tools" });
          if (fewer) await tap(serial, fewer);
          if (fewer) await wait(500);
        };
        const first = await volume();
        const off = findUi(first.nodes, { desc: "Mute volume" });
        if (off && first.opened) {
          await tap(serial, off);
          await wait(700);
          const after = await volume();
          muted = !!findUi(after.nodes, { desc: "Unmute volume" });
          await closeTools(after.nodes);
        } else if (off) {
          await tap(serial, off);
          await wait(700);
          const now = await look(serial);
          muted = now.length === 0 || !findUi(now, { desc: "Mute volume" });
        } else {
          if (findUi(first.nodes, { desc: "Unmute volume" })) muted = true;
          else problems.push("The mute button was not found; the sound was left as it is.");
          await closeTools(first.nodes);
        }
      });
    }

    // The link goes on first and is moved out of the centre before the text arrives there, so the two never sit on top of each other.
    if (o.linkUrl) {
      await step("Adding the link sticker", async () => {
        const { nodes } = await editor();
        const tray = findUi(nodes, { id: "asset_button" });
        if (!tray) throw new Error("Instagram did not show the Stickers button. Finish in the phone panel.");
        await tap(serial, tray);
        const link = await need({ desc: "Link Sticker" }, "the Link sticker");
        await tap(serial, link.hit);
        await need({ id: "link_sticker_list_web_url_edit_text" }, "the link's address box");
        if (!(await typeChecked(serial, "link_sticker_list_web_url_edit_text", /** @type {string} */ (o.linkUrl)))) {
          throw new Error("The link's address did not type correctly. Fix it in the phone panel.");
        }
        if (o.linkLabel) {
          const now = await look(serial);
          if (!findUi(now, { id: "link_sticker_custom_cta_edit_text" })) {
            const row = findUi(now, { id: "link_sticker_custom_cta_row" });
            if (row) await tap(serial, row);
            await need({ id: "link_sticker_custom_cta_edit_text" }, "the sticker text box");
          }
          if (!(await typeChecked(serial, "link_sticker_custom_cta_edit_text", o.linkLabel))) problems.push("The sticker's text did not type correctly; check it in the phone panel.");
        }
        const done = findUi(await look(serial), { id: "link_sticker_list_done_icon_button" });
        if (!done) throw new Error("Instagram did not show the link's Done button. Finish in the phone panel.");
        await tap(serial, done);
        await editor();
        if (o.linkPos) {
          const to = stickerTarget(o.linkPos, { width: screen?.width ?? 1080, height });
          await dragSticker(serial, isLinkSticker, to.y, to.x);
          // A place the user chose and did not get is a problem, so nothing is shared by itself.
          const at = (await look(serial)).find(isLinkSticker);
          if (!at || Math.abs(at.x - to.x) > 90 || Math.abs(at.y - to.y) > 90) problems.push("The link sticker did not move to where you dragged it; check it in the phone panel.");
        } else await dragSticker(serial, isLinkSticker, storySlotY(o.linkAt, height, o.overlay !== "" && o.overlayAt === o.linkAt));
        notes.push(`Link sticker: ${o.linkUrl}`);
      });
    }

    if (o.overlay) {
      await step("Adding the text", async () => {
        const { nodes } = await editor();
        const button = findUi(nodes, { id: "add_text_button" });
        if (!button) throw new Error("Instagram did not show the Text button. Finish in the phone panel.");
        await tap(serial, button);
        await need({ id: "text_overlay_edit_text" }, "the text box");
        await wait(900);
        await typeText(serial, o.overlay);
        const done = await need({ id: "done_button" }, "the Done button");
        await tap(serial, done.hit);
        await editor();
        await dragSticker(serial, isTextSticker, storySlotY(o.overlayAt, height));
      });
    }

    // The song goes on last: if it cannot be picked, everything else is already in place and only the song is left to do by hand.
    if (song) {
      await step("Adding the song", async () => {
        const label = `"${song.title}" by ${song.artist}`;
        const byHand = "The video's own sound is off, so without a song the Story posts silent: add one with the Music button in the phone panel.";
        if (!muted) {
          problems.push(`The video's own sound could not be turned off, so ${label} was not added.`);
          return;
        }
        const { nodes } = await editor();
        const button = findUi(nodes, { id: "music_button" });
        if (!button) {
          problems.push(`Instagram did not show its Music button, so ${label} was not added. ${byHand}`);
          return;
        }
        await tap(serial, button);
        let picked = await pickSong(serial, song, mine);
        // Once more, and only onto a Story that clearly has no song yet, so two can never go on.
        if (!picked.ok && (await backToStory(serial))) {
          const screen = await look(serial);
          const again = findUi(screen, { id: "music_button" });
          if (again && clearlyNoSong(screen)) {
            if (mine.cancelled) throw new Stopped("Stopped.");
            notes.push(`First try at the song: ${picked.why}`);
            await tap(serial, again);
            picked = await pickSong(serial, song, mine);
          }
        }
        if (picked.ok) {
          notes.push(`Song: ${picked.title} by ${picked.artist}`);
          return;
        }
        await backToStory(serial);
        problems.push(`${picked.why} ${byHand}`);
      });
    }

    await editor();
    if (mine.cancelled) throw new Stopped("Stopped.");
    return { ready: true, notes, problems };
  } catch (err) {
    if (err instanceof Stopped) return { ready: false, stoppedAt: "cancelled", notes, problems };
    return { ready: false, stoppedAt: "failed", error: err instanceof Error ? err.message : String(err), notes, problems };
  }
}

/** Shares the Story that is open. Only ever called when the page asks, after its own countdown. */
async function shareStory(/** @type {unknown} */ audience, /** @type {{ cancelled: boolean }} */ mine) {
  const serial = await requireDevice();
  const id = audience === "close" ? "close_friends_story_share_shortcut_button" : "your_story_share_shortcut_button";
  const found = await waitFor(serial, { id }, 8000);
  if (!found) throw new Error("Instagram's share button is not on screen. Finish in the phone panel.");
  const pid = await instagramPid(serial);
  if (mine.cancelled) throw new Stopped("Stopped before Share was tapped. Nothing was posted.");
  await tap(serial, found.hit);
  return leftScreen(serial, "your_story_share_shortcut_button", pid);
}

// ---- Highlights -------------------------------------------------------------------------------

/** How long a just-shared Story is given to finish uploading before the Highlight step gives up. */
const UPLOAD_WAIT_MS = 8 * 60_000;

/**
 * Adds the Story that was just shared to one of the account's Highlights, the free way: open the
 * posted Story, More, Highlight, then the Highlight with exactly this name. Sharing straight to a
 * Highlight is a paid Instagram feature, and nothing here goes near that.
 *
 * Nothing is added unless exactly one Highlight has the name. A Story still uploading cannot be
 * read (its spinner never lets the screen settle), so the wait for it is simply "until the screen reads".
 *
 * @param {import("electron").WebContents} sender
 * @param {unknown} rawName
 * @param {unknown} rawMaxAge how recent (minutes) the Story must be to count as the one just shared
 * @param {{ cancelled: boolean }} mine this run's own Stop flag
 * @returns {Promise<{ added: boolean, note: string }>}
 */
async function addToHighlight(sender, rawName, rawMaxAge, mine) {
  const serial = await requireDevice();
  const name = typeof rawName === "string" ? rawName.trim().slice(0, 60) : "";
  if (!name) return { added: false, note: "No Highlight name was given." };
  const maxAge = typeof rawMaxAge === "number" && rawMaxAge > 0 && rawMaxAge <= 1440 ? rawMaxAge : 20;
  const say = (/** @type {string} */ label) => {
    if (!sender.isDestroyed()) sender.send("phone:step", label);
  };
  const back = () => sh(serial, ["input", "keyevent", "4"]);
  /** Closes whatever of the sheet, the menu and the viewer is still open, without pressing Back past Instagram's feed. */
  const leave = async () => {
    for (let i = 0; i < 4; i++) {
      const nodes = await look(serial);
      if (!nodes.length || findUi(nodes, { id: "feed_tab" })) return;
      await back();
      await wait(900);
    }
  };

  try {
    if (mine.cancelled) throw new Stopped("Stopped.");
    say("Opening your Story");
    if ((await instagramHome()).state !== "home") return { added: false, note: "Instagram has something else open, so the Story was not added to a Highlight." };
    await wait(1800);
    const feed = await look(serial);
    if (!feed.length) return { added: false, note: "Instagram's home screen could not be read because something on it kept moving, so the Story was not added to a Highlight. Add it by hand: open your Story, More, Highlight." };
    const label = feed.find((n) => n.id === "username" && n.text.trim() === "Your story");
    const entry = label && feed.find((n) => storyOwner(n.desc) !== null && Math.abs(n.x - label.x) < 90 && n.y < label.y);
    const me = entry ? storyOwner(entry.desc) : null;
    if (!entry || !me) return { added: false, note: "Your Story was not found on Instagram's home screen." };
    await tap(serial, entry);

    // Find the Story just shared: the newest of the account's own, once it has finished uploading.
    say("Waiting for Instagram to finish uploading the Story");
    const size = screenSize(await sh(serial, ["wm", "size"], 6000)) ?? { width: 1080, height: 2424 };
    const until = Date.now() + UPLOAD_WAIT_MS;
    let advances = 0;
    let reopened = 0;
    let unknown = 0;
    let opens = 0;
    /** The menu's Highlight row, once the menu is open over the right Story. */
    let row = null;
    while (Date.now() < until) {
      if (mine.cancelled) throw new Stopped("Stopped.");
      const nodes = await look(serial);
      if (!nodes.length) {
        await wait(2500);
        continue;
      }
      if (findUi(nodes, { id: "feed_tab" })) {
        // The viewer closed by itself (it does after the last Story): open it again.
        if (++reopened > 4) break;
        const again = nodes.find((n) => storyOwner(n.desc) === me && n.y < 800);
        if (!again) break;
        await tap(serial, again);
        await wait(1500);
        continue;
      }
      const head = findUi(nodes, { id: "reel_viewer_text_container" });
      if (!head) {
        // An advert between Stories has no heading: if it stays, close it and start from the home screen.
        if (++unknown >= 3) {
          unknown = 0;
          await leave();
        }
        await wait(1200);
        continue;
      }
      unknown = 0;
      // A failed upload stays in the viewer with a menu that only offers Delete: stop and say so.
      if (storyOwner(head.desc) === me && nodes.some((n) => /couldn.?t upload/i.test(`${n.text} ${n.desc}`))) {
        await leave();
        return { added: false, note: "Instagram says it could not upload this Story, so it is NOT posted. Delete the failed one in your Story and try again. Nothing was added to a Highlight." };
      }
      if (storyOwner(head.desc) !== me) {
        // Instagram has moved on to other people's Stories: back to the home screen and in again.
        await leave();
        if (++reopened > 4) return { added: false, note: "The Story just shared was not found among your Stories; nothing was added to a Highlight." };
        continue;
      }
      const age = storyAgeMinutes(head.desc);
      const more = findUi(nodes, { id: "self_toolbar_menu_button" });
      if (age !== null && age <= maxAge && more) {
        // Reading a playing Story takes seconds, long enough for Instagram to move on, so More is tapped
        // at once: it pauses the Story. The heading behind the open menu then says which Story it is for.
        await tap(serial, more);
        const menu = await waitFor(serial, { id: "action_sheet_row_text_view", text: "Highlight" }, 12_000);
        const behind = menu && findUi(menu.nodes, { id: "reel_viewer_text_container" });
        const behindAge = behind ? storyAgeMinutes(behind.desc) : null;
        if (menu && behind && storyOwner(behind.desc) === me && behindAge !== null && behindAge <= maxAge) {
          row = menu.hit;
          break;
        }
        if (++opens >= 3) break;
        // Not the Story meant, or no menu: close whatever opened and look again.
        await leave();
        continue;
      }
      // One of the account's older Stories: on to the next.
      if (++advances > 15) break;
      await sh(serial, ["input", "tap", String(Math.round(size.width * 0.9)), String(Math.round(size.height * 0.5))]);
      await wait(1300);
    }
    if (!row) {
      await leave();
      return { added: false, note: "The Story was still uploading, or was not found, so it was not added to a Highlight. Add it by hand from the Story's More menu." };
    }

    say(`Adding the Story to "${name}"`);
    await tap(serial, row);
    const sheet = await waitFor(serial, { id: "header_text", text: "Add to highlights" }, 8000);
    if (!sheet) throw new Error("Instagram did not show the list of Highlights.");

    // The list scrolls sideways; look along it until the name turns up or nothing new comes into view.
    let found = findHighlight(sheet.nodes, name);
    let nodes = sheet.nodes;
    for (let i = 0; i < 8 && found.count === 0; i++) {
      const anyLabel = nodes.find((n) => n.id === "username" && n.y > sheet.hit.y);
      if (!anyLabel) break;
      const before = found.seen.join("|");
      await sh(serial, ["input", "swipe", String(Math.round(size.width * 0.85)), String(anyLabel.y - 110), String(Math.round(size.width * 0.2)), String(anyLabel.y - 110), "450"]);
      await wait(900);
      nodes = await look(serial);
      found = findHighlight(nodes, name);
      if (found.seen.join("|") === before) break;
    }
    if (found.count !== 1 || !found.label) {
      await leave();
      return {
        added: false,
        note: found.count > 1 ? `More than one Highlight is called "${name}", so nothing was added. Give them different names on Instagram.` : `No Highlight is called "${name}", so nothing was added.`,
      };
    }
    const target = found.label;
    const picture = nodes.find((n) => n.id === "avatar_image_view" && Math.abs(n.x - target.x) < 70 && n.y < target.y && target.y - n.y < 260);
    // This tap is what changes the profile.
    if (mine.cancelled) throw new Stopped("Stopped.");
    await tap(serial, picture ?? { x: target.x, y: target.y - 124 });
    let gone = false;
    for (let i = 0; i < 5 && !gone; i++) {
      await wait(1200);
      const now = await look(serial);
      gone = now.length > 0 && !findUi(now, { id: "header_text", text: "Add to highlights" });
    }
    await leave();
    return gone ? { added: true, note: `Added to the Highlight "${name}".` } : { added: false, note: `"${name}" was tapped, but Instagram's list stayed open, so check the Highlight on your profile.` };
  } catch (err) {
    await leave().catch(() => undefined);
    if (err instanceof Stopped) return { added: false, note: "Stopped before the Story was added to a Highlight." };
    return { added: false, note: `${err instanceof Error ? err.message : String(err)} Nothing was added to a Highlight.` };
  }
}

// ---- Mentions ---------------------------------------------------------------------------------

/** The highest-numbered picture in the Activity list's row of your Stories ("Story thumbnail, 3 of 4, …"). */
function newestThumbnail(/** @type {import("./lib/phone.mjs").UiNode[]} */ nodes) {
  let best = null;
  for (const n of nodes) {
    const m = n.desc.match(/^Story thumbnail, (\d+) of (\d+)/);
    if (m && (!best || Number(m[1]) > best.index)) best = { index: Number(m[1]), of: Number(m[2]), x: n.x, y: n.y };
  }
  return best;
}

/**
 * True when the picture on screen has the Story viewer's black top and bottom bars. Read from pixels
 * because it takes under a second; Instagram's feed and lists are light there.
 * @param {string} serial @returns {Promise<boolean>}
 */
async function viewerShowing(serial) {
  const file = await findAdb();
  if (!file) return false;
  return new Promise((resolve) => {
    execFile(file, ["-s", serial, "exec-out", "screencap"], { encoding: "buffer", timeout: 15_000, maxBuffer: 64 * 1024 * 1024 }, (err, raw) => {
      if (err || raw.length < 16) return resolve(false);
      const width = raw.readUInt32LE(0);
      const height = raw.readUInt32LE(4);
      const start = raw.length - width * height * 4;
      if (start < 0) return resolve(false);
      const dark = (/** @type {number} */ y) => {
        const at = start + (y * width + 8) * 4;
        return raw[at] + raw[at + 1] + raw[at + 2] < 80;
      };
      resolve(dark(8) && dark(Math.round(height * 0.912)));
    });
  });
}

/**
 * Mentions accounts on the Story just shared, through its own Mention button, so no name shows on the
 * picture. Only an exact username is ticked. Add, which notifies them, is tapped once and never retried.
 *
 * @param {import("electron").WebContents} sender
 * @param {string[]} handles usernames without "@" (cleanMentions)
 * @param {number} sharedAt when Share was tapped: only a Story no older than that is touched
 * @param {{ cancelled: boolean }} mine this run's own Stop flag
 * @returns {Promise<string>} what happened, for the list of Stories
 */
async function addMentions(sender, handles, sharedAt, mine) {
  const serial = await requireDevice();
  const at = (/** @type {string[]} */ list) => list.map((h) => `@${h}`).join(" ");
  const no = (/** @type {string} */ why) => `Not mentioned (${at(handles)}): ${why} Add them with the Story's Mention button.`;
  const say = (/** @type {string} */ label) => {
    if (!sender.isDestroyed()) sender.send("phone:step", label);
  };
  /** Closes whatever of the list and the viewer is still open, without pressing Back past Instagram's feed. */
  const leave = async () => {
    for (let i = 0; i < 6; i++) {
      const nodes = await look(serial);
      if (!nodes.length || findUi(nodes, { id: "feed_tab" })) return;
      await sh(serial, ["input", "keyevent", "4"]);
      await wait(900);
    }
  };
  const fresh = (/** @type {number | null} */ age) => age !== null && age <= Math.ceil((Date.now() - sharedAt) / 60_000) + 1;
  let tappedAdd = false;

  try {
    if (mine.cancelled) throw new Stopped("Stopped.");
    say("Opening your Story to mention people");
    if ((await instagramHome()).state !== "home") return no("Instagram has something else open.");
    await wait(1800);
    const feed = await look(serial);
    const label = feed.find((n) => n.id === "username" && n.text.trim() === "Your story");
    const entry = label && feed.find((n) => storyOwner(n.desc) !== null && Math.abs(n.x - label.x) < 90 && n.y < label.y);
    const me = entry ? storyOwner(entry.desc) : null;
    if (!entry || !me) return no("your Story was not found on Instagram's home screen.");
    // A Story plays for about as long as one read of the screen can take, so it is never read while it
    // plays. The route is through the viewer's Activity list instead: it exists only for one's own
    // Stories, holds still, and shows them all, the newest last. Tapped on anything else, that spot
    // opens a reply box or a post, and nothing is sent.
    const size = screenSize(await sh(serial, ["wm", "size"], 6000)) ?? { width: 1080, height: 2424 };
    const toolbarY = Math.round(size.height * 0.912);
    const until = Date.now() + UPLOAD_WAIT_MS;
    let open = false;
    for (let tries = 0; !open && tries < 12 && Date.now() < until; tries++) {
      if (mine.cancelled) throw new Stopped("Stopped.");
      // The upload may not have finished: give it a moment before looking again.
      if (tries > 0) {
        await leave();
        await wait(Math.min(30_000, tries * 5000));
      }
      await sh(serial, ["input", "tap", String(entry.x), String(entry.y)]);
      await wait(1500);
      await sh(serial, ["input", "tap", String(Math.round(size.width * 0.127)), String(toolbarY)]); // Activity
      await wait(1500);

      // Move along the thumbnails until the newest is the one in the middle.
      let newest = false;
      for (let i = 0; i < 20 && !newest; i++) {
        const last = newestThumbnail(await look(serial));
        if (!last) break;
        newest = last.index === last.of && Math.abs(last.x - size.width / 2) < size.width * 0.06;
        if (!newest) {
          await sh(serial, ["input", "tap", String(Math.min(last.x, size.width - 42)), String(last.y)]);
          await wait(1200);
        }
      }
      if (!newest) continue;

      // Closing the list plays that Story from its start, which leaves plenty of time for one tap.
      await sh(serial, ["input", "keyevent", "4"]);
      await wait(900);
      if (!(await viewerShowing(serial))) continue;
      await sh(serial, ["input", "tap", String(Math.round(size.width * 0.765)), String(toolbarY)]); // Mention
      const list = await waitFor(serial, { id: "mention_user_search_container" }, 30_000);
      const behind = list && findUi(list.nodes, { id: "reel_viewer_text_container" });
      // The list pauses the Story. Nothing is ticked unless the heading behind it is the Story just shared.
      open = !!behind && storyOwner(behind.desc) === me && fresh(storyAgeMinutes(behind.desc));
    }
    if (!open) {
      await leave();
      return no("the Story just shared was not found.");
    }

    /** @type {string[]} */
    const ticked = [];
    /** @type {string[]} */
    const missing = [];
    for (const handle of handles) {
      if (mine.cancelled) throw new Stopped("Stopped.");
      say(`Looking for @${handle}`);
      const clear = (await look(serial)).find((n) => n.id === "action_button" && n.desc === "Clear");
      if (clear) {
        await tap(serial, clear);
        await wait(700);
      }
      const field = findUi(await look(serial), { id: "search_edit_text" });
      if (!field) throw new Error("Instagram's search box for mentions was not found.");
      await tap(serial, field);
      await wait(900);
      await typeText(serial, handle);
      let row = null;
      // Counted in tries, not seconds: on a busy Mac one read of the screen can take longer than any deadline.
      for (let i = 0; i < 6 && !row; i++) {
        await wait(1500);
        const nodes = await look(serial);
        // The rows of an earlier search must not be taken for this one's.
        if (findUi(nodes, { id: "search_edit_text" })?.text.trim().toLowerCase() === handle) row = findMentionRow(nodes, handle);
      }
      if (!row) {
        missing.push(handle);
        continue;
      }
      await tap(serial, row); // ticks the box; nothing is sent until Add
      await wait(900);
      ticked.push(handle);
    }

    const notFound = missing.length > 0 ? ` Not found, so not mentioned: ${at(missing)}.` : "";
    if (ticked.length === 0) {
      await leave();
      return `Nobody was mentioned.${notFound}`;
    }
    const add = (await look(serial)).find((n) => n.id === "bb_primary_action_container" && n.desc === "Add");
    if (!add) throw new Error("Instagram did not show the Add button.");
    // This tap is what notifies them.
    if (mine.cancelled) throw new Stopped("Stopped.");
    tappedAdd = true;
    await tap(serial, add);
    let gone = false;
    for (let i = 0; i < 5 && !gone; i++) {
      await wait(1200);
      const now = await look(serial);
      gone = now.length > 0 && !findUi(now, { id: "mention_user_search_container" });
    }
    await leave();
    return gone ? `Mentioned: ${at(ticked)}.${notFound}` : `Add was tapped, but Instagram's list stayed open: check the Story for ${at(ticked)}.${notFound}`;
  } catch (err) {
    await leave().catch(() => undefined);
    const why = err instanceof Stopped ? "it was stopped." : err instanceof Error ? err.message : String(err);
    return tappedAdd ? `Add was tapped, then something went wrong (${why}) Check the Story for ${at(handles)}.` : no(why);
  }
}

/** How long Instagram is given to leave the screen it was shared from. */
const SHARE_WAIT_MS = 90_000;

/** Instagram's process number: "" when it is not running, null when the phone could not be asked. */
function instagramPid(/** @type {string} */ serial) {
  return adb(["shell", `pidof ${INSTAGRAM} || true`], { serial, timeout: 6000 }).then((out) => out.trim(), () => null);
}

/**
 * After a share is tapped: waits for Instagram to leave the screen that has the element `id`.
 * It keeps that screen up while it gets the video ready, which took well over 20 seconds for a
 * real Story on the emulator, so a short wait reported a Story that did post as not shared.
 * A crash also takes that screen away, so Instagram must still be running and in front, twice in
 * a row (rules in lib/afterShare.mjs). Nothing is tapped here: a second tap could post twice.
 * @param {string} serial @param {string} id @param {string | null} pidBefore from before the tap
 * @returns {Promise<{ shared: boolean, why?: string }>} why is set when Instagram closed
 */
async function leftScreen(serial, id, pidBefore) {
  const until = Date.now() + SHARE_WAIT_MS;
  let left = 0;
  while (Date.now() < until) {
    await wait(1500);
    const nodes = await look(serial);
    // Asked after the screen was read, so a crash during the read is seen.
    const pidNow = await instagramPid(serial);
    const focus = await sh(serial, ["dumpsys", "window"], 15_000).catch(() => "");
    const state = afterShare({ nodes, shareId: id, pidBefore: pidBefore ?? "", pidNow, focus });
    if (state === "closed") return { shared: false, why: "Share was tapped, then Instagram closed. It may or may not have been posted: check Instagram before posting it again." };
    left = state === "left" ? left + 1 : 0;
    if (left === 2) return { shared: true };
  }
  return { shared: false };
}

/** Taps Instagram's Share. Only ever called when the page asks, after its own countdown. */
async function shareReel(/** @type {{ cancelled: boolean }} */ mine) {
  const serial = await requireDevice();
  const first = await waitFor(serial, { id: "share_button" }, 8000);
  if (!first) throw new Error("Instagram's Share button is not on screen. Finish in the phone panel.");
  const pid = await instagramPid(serial);
  if (mine.cancelled) throw new Stopped("Stopped before Share was tapped. Nothing was posted.");
  await tap(serial, first.hit);
  // The first time, Instagram puts up a notice about original audio with its own Share button.
  for (let i = 0; i < 4; i++) {
    await wait(1200);
    const nodes = await look(serial);
    const sheetShare = nodes.find((n) => n.text.trim() === "Share" && nodes.some((s) => s.id.startsWith("clips_original_audio_nux_sheet")));
    if (!sheetShare) break;
    if (mine.cancelled) throw new Stopped("Stopped on Instagram's original audio notice. Look at the phone panel.");
    await tap(serial, sheetShare);
  }
  return leftScreen(serial, "caption_input_text_view", pid);
}

// ---- Highlight cover --------------------------------------------------------------------------

/** Folder for cover pictures: Android's gallery lists pictures from here. */
const COVER_FOLDER = "/sdcard/Pictures/NoCapEdit";
const COVER_MAX_BYTES = 8 * 1024 * 1024;

/** Copies the cover picture to the phone's gallery, newest first in its list of photos. */
async function pushCover(/** @type {string} */ serial, /** @type {Uint8Array} */ jpeg) {
  await fsp.mkdir(uploadRoot(), { recursive: true });
  const name = `cover-${Date.now()}.jpg`;
  const file = path.join(uploadRoot(), name);
  const remote = `${COVER_FOLDER}/${name}`;
  try {
    await fsp.writeFile(file, jpeg);
    await sh(serial, ["mkdir", "-p", COVER_FOLDER]);
    await adb(["push", file, remote], { serial, timeout: 60_000 });
    await sh(serial, ["content", "call", "--uri", "content://media", "--method", "scan_file", "--arg", remote], 30_000);
  } finally {
    await fsp.rm(file, { force: true });
  }
}

/**
 * Gives the Highlight with exactly this name a new cover picture: press and hold it on the profile,
 * Edit highlight, Edit cover, pick the picture just copied across, Done.
 *
 * The cover is only saved when every screen on the way is the expected one: the Highlight's name on
 * the edit screen matches, and the photo picked is one made in the last few minutes. When something
 * is off, the screens are left without saving; if Instagram then asks whether to discard, that
 * question is left on the phone for the user.
 *
 * @param {import("electron").WebContents} sender
 * @param {unknown} rawName
 * @param {unknown} jpeg
 * @param {{ cancelled: boolean }} mine this run's own Stop flag
 */
async function setHighlightCover(sender, rawName, jpeg, mine) {
  const serial = await requireDevice();
  const name = typeof rawName === "string" ? rawName.trim().slice(0, 60) : "";
  if (!name) return { set: false, note: "No Highlight name was given." };
  if (!(jpeg instanceof Uint8Array) || jpeg.length < 100 || jpeg.length > COVER_MAX_BYTES || jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg[2] !== 0xff) {
    return { set: false, note: "The cover picture could not be used." };
  }
  const say = (/** @type {string} */ label) => {
    if (!sender.isDestroyed()) sender.send("phone:step", label);
  };
  const stopCheck = () => {
    if (mine.cancelled) throw new Stopped("Stopped.");
  };
  let asking = false;
  /** Leaves the cover screens without saving, never answering Instagram's "discard?" question itself. */
  const leave = async () => {
    for (let i = 0; i < 5; i++) {
      const nodes = await look(serial);
      if (!nodes.length || findUi(nodes, { id: "feed_tab" })) return;
      if (findUi(nodes, { id: "igds_alert_dialog_headline" })) {
        asking = true;
        return;
      }
      const cancel = findUi(nodes, { id: "profile_picture_cancel_button" });
      if (cancel) await tap(serial, cancel);
      else await sh(serial, ["input", "keyevent", "4"]);
      await wait(1200);
    }
  };
  const notSet = async (/** @type {string} */ why) => {
    await leave().catch(() => undefined);
    const question = asking ? " Instagram is asking whether to discard the change; answer it in the phone panel." : "";
    return { set: false, note: `${why} The cover was not changed.${question}` };
  };
  const need = async (/** @type {{ id?: string, text?: string, desc?: string }} */ want, /** @type {string} */ missing, ms = 10_000) => {
    stopCheck();
    const found = await waitFor(serial, want, ms);
    if (!found) throw new Error(missing);
    return found;
  };

  try {
    stopCheck();
    say("Sending the cover picture to the phone");
    await pushCover(serial, jpeg);
    stopCheck();

    say(`Opening the Highlight "${name}"`);
    if ((await instagramHome()).state !== "home") return { set: false, note: "Instagram has something else open, so the cover was not changed." };
    await wait(1200);
    const profile = await need({ id: "profile_tab" }, "Instagram's profile button was not found.");
    await tap(serial, profile.hit);
    // A second tap scrolls a profile that was left further down back to the top, where the Highlights are.
    await wait(1500);
    await tap(serial, profile.hit);
    await wait(1800);

    const size = screenSize(await sh(serial, ["wm", "size"], 6000)) ?? { width: 1080, height: 2424 };
    let nodes = await look(serial);
    let found = findHighlight(nodes, name);
    for (let i = 0; i < 8 && found.count === 0; i++) {
      stopCheck();
      const anyLabel = nodes.find((n) => n.id === "username");
      if (!anyLabel) break;
      const before = found.seen.join("|");
      await sh(serial, ["input", "swipe", String(Math.round(size.width * 0.85)), String(anyLabel.y - 124), String(Math.round(size.width * 0.2)), String(anyLabel.y - 124), "450"]);
      await wait(1000);
      nodes = await look(serial);
      found = findHighlight(nodes, name);
      if (found.seen.join("|") === before) break;
    }
    if (found.count !== 1 || !found.label) {
      return await notSet(found.count > 1 ? `More than one Highlight is called "${name}".` : `No Highlight called "${name}" was found on your profile.`);
    }
    const target = found.label;
    const picture = nodes.find((n) => n.id === "avatar_image_view" && Math.abs(n.x - target.x) < 70 && n.y < target.y && target.y - n.y < 260);
    const at = picture ?? { x: target.x, y: target.y - 124 };
    stopCheck();
    await sh(serial, ["input", "swipe", String(at.x), String(at.y), String(at.x), String(at.y), "1200"]);
    await tap(serial, (await need({ id: "context_menu_item_label", text: "Edit highlight" }, "Instagram did not offer Edit highlight.")).hit);

    // The edit screen must be for this Highlight and no other.
    const title = await need({ id: "highlight_title" }, "Instagram's edit screen did not open.");
    if (title.hit.text.trim().toLowerCase() !== name.toLowerCase()) return await notSet(`Instagram opened "${title.hit.text.trim()}" instead of "${name}".`);

    say("Choosing the new cover");
    await tap(serial, (await need({ id: "edit_cover_link" }, "Instagram's Edit cover was not found.")).hit);
    await tap(serial, (await need({ desc: "Open Gallery" }, "Instagram's photo button was not found.")).hit);
    const grid = await need({ id: "gallery_grid_item_thumbnail" }, "Instagram did not show your photos. It may be asking for permission in the phone panel.", 12_000);

    // The first photo in the list must be the one just copied across.
    const first = grid.nodes.filter((n) => n.id === "gallery_grid_item_thumbnail").sort((a, b) => a.y - b.y || a.x - b.x)[0];
    const now = wallMinutes(await sh(serial, ["date", "+%Y-%m-%d %H:%M"], 6000));
    const made = thumbnailMinutes(first.desc);
    if (now === null || made === null || now - made > 5 || made - now > 3) return await notSet("Instagram's photo list did not show the new picture first.");
    if (first.desc.startsWith("Unselected")) {
      await tap(serial, first);
      await wait(900);
    }
    stopCheck();
    await tap(serial, (await need({ id: "profile_picture_done_button" }, "Instagram's Done button was not found.")).hit);
    await wait(2000);

    // Instagram comes back to Edit cover (Done again) or straight to the edit screen.
    let screen = await look(serial);
    if (!findUi(screen, { id: "highlight_title" })) {
      const done = findUi(screen, { desc: "Done" });
      if (!done) return await notSet("Instagram's cover screen did not look as expected.");
      stopCheck();
      await tap(serial, done);
      await wait(2000);
      screen = await look(serial);
    }
    const again = findUi(screen, { id: "highlight_title" });
    const save = findUi(screen, { desc: "Done" });
    if (!again || !save || again.text.trim().toLowerCase() !== name.toLowerCase()) return await notSet("Instagram's edit screen did not come back as expected.");

    say("Saving the new cover");
    stopCheck();
    await tap(serial, save);
    // Saved once the edit screen is gone. Instagram may then offer to post the Highlight to the Story: Back closes that.
    let saved = false;
    for (let i = 0; i < 8; i++) {
      await wait(1500);
      const after = await look(serial);
      if (!after.length) continue;
      if (findUi(after, { text: "Try it" })) {
        saved = true;
        await sh(serial, ["input", "keyevent", "4"]);
        break;
      }
      if (!findUi(after, { id: "highlight_title" })) {
        saved = true;
        if (i >= 3) break;
      }
    }
    return saved
      ? { set: true, note: `Gave "${name}" a new cover.` }
      : { set: false, note: `Done was tapped, but Instagram stayed on the edit screen, so check "${name}" on your profile.` };
  } catch (err) {
    if (err instanceof Stopped) return await notSet("Stopped.");
    return await notSet(err instanceof Error ? err.message : String(err));
  }
}

// ---- Scheduled Stories (desktop/scheduleHost.mjs) ---------------------------------------------

/** The scheduled run's Stop flag while it holds the gate. @type {{ cancelled: boolean } | null} */
let scheduledRun = null;
/** Stop was pressed for the scheduled Story, also while it still waits for the phone. */
let scheduledStop = false;

const STOPPED_BEFORE_SHARE = "Stopped before Share was tapped. Nothing was posted.";

/** Starts the emulator if it is off, ahead of a scheduled Story. */
export async function warmPhone() {
  try {
    if ((await phoneInfo()).emulator === "off") await launchEmulator(null);
  } catch {
    // the run itself says what is wrong
  }
}

export function stopScheduledStory() {
  scheduledStop = true;
  if (scheduledRun) scheduledRun.cancelled = true;
}

/**
 * Posts one scheduled Story from start to finish: emulator, video, Instagram's Story screen, Share,
 * Highlight. Share is tapped only when every step asked for went through and `beforeShare` (which
 * records it first) says yes.
 *
 * @param {{ file: string, name: string, audience: "story" | "close", highlight: string, options: Record<string, unknown>, until: number, rehearse?: boolean, kind?: "post" }} job
 *   `until`: after this time nothing is started any more; `rehearse`: stop before Share and discard;
 *   `kind` "post": a flyer in the feed instead of a Story (`file` is then a JPEG)
 * @param {{ step(label: string): void, beforeShare(): boolean }} hooks
 * @returns {Promise<{ shared: boolean, why?: string, details: string[], tapped?: boolean }>}
 *   `tapped` is left out when Share may or may not have been tapped
 */
export async function postScheduledStory(job, hooks) {
  scheduledStop = false;
  /** @type {string[]} */
  const details = [];
  const fail = (/** @type {string} */ why) => ({ shared: false, why, details, tapped: false });

  hooks.step("Checking the emulator");
  let info = await phoneInfo();
  if (info.emulator === "off") {
    hooks.step("Starting the emulator");
    await launchEmulator(null);
    info = await phoneInfo();
  }
  while (!info.available) {
    if (scheduledStop) return fail(STOPPED_BEFORE_SHARE);
    if (Date.now() > job.until) return fail("The Android emulator did not start in time. Nothing was posted.");
    if ("launchError" in info && info.launchError) return fail(`${info.launchError} Nothing was posted.`);
    hooks.step("Waiting for the emulator");
    await wait(4000);
    info = await phoneInfo();
  }
  if (!info.instagram) return fail("Instagram is not on the emulator. Nothing was posted.");

  /** @param {{ cancelled: boolean }} mine */
  const post = async (mine) => {
    if (scheduledStop) return fail(STOPPED_BEFORE_SHARE);
    if (Date.now() > job.until) return fail("The phone was busy until it was too late. Nothing was posted.");
    scheduledRun = mine;
    try {
      const serial = await requireDevice();
      await sh(serial, ["input", "keyevent", "224"]); // wake the screen
      await sh(serial, ["wm", "dismiss-keyguard"]).catch(() => "");
      hooks.step("Sending it to the phone");
      if (job.kind === "post") {
        const size = nativeImage.createFromPath(job.file).getSize();
        if (!size.width || !size.height) return fail("The flyer could not be read. Nothing was posted.");
        const phone = keepingShape(postPhone(serial, await pushPicture(job.file, job.name), hooks.step, mine), shapeChoice(size.width, size.height));
        return await runPost(phone, /** @type {Parameters<typeof runPost>[1]} */ (/** @type {unknown} */ (job)), hooks);
      }
      const { uri } = await pushToPhone(job.file, job.name);
      const sender = /** @type {import("electron").WebContents} */ (/** @type {unknown} */ ({
        isDestroyed: () => false,
        send: (/** @type {string} */ _channel, /** @type {string} */ label) => hooks.step(label),
      }));
      const out = await runStory(sender, uri, job.options, mine);
      details.push(...out.notes, ...out.problems);
      const shareId = job.audience === "close" ? "close_friends_story_share_shortcut_button" : "your_story_share_shortcut_button";
      // A rehearsal ends here, whatever happened above. Share is never reached.
      if (job.rehearse) {
        if (mine.cancelled) return fail("The rehearsal was stopped. The draft may still be open on the phone.");
        const shareThere = out.ready && !!(await waitFor(serial, { id: shareId }, 8000));
        const why = !out.ready ? (out.error ?? "A step failed.") : out.problems.length > 0 ? "Something did not go through." : shareThere ? "" : "Instagram's share button is not on screen.";
        hooks.step("Discarding the draft");
        if (!(await discardStoryDraft(serial))) details.push("The draft may still be open on the phone: discard it there.");
        return fail(why);
      }
      if (!out.ready) return fail(out.stoppedAt === "cancelled" ? STOPPED_BEFORE_SHARE : `${out.error ?? "A step failed."} Nothing was shared.`);
      // The reason goes into the note itself: "something did not go through" told nobody what.
      if (out.problems.length > 0) return fail(`Not shared: ${out.problems.join(" ")} Instagram is where it was left, in the phone panel.`);
      if (!(await waitFor(serial, { id: shareId }, 8000))) return fail("Instagram's share button is not on screen. Nothing was shared.");
      if (mine.cancelled) return fail(STOPPED_BEFORE_SHARE);
      if (!hooks.beforeShare()) return fail("Not shared: it was stopped or paused, or it was more than 30 minutes late.");

      hooks.step("Sharing");
      const sharedAt = Date.now();
      let shared = false;
      /** @type {string | undefined} */
      let why;
      try {
        ({ shared, why } = await shareStory(job.audience, mine));
      } catch (err) {
        if (err instanceof Stopped) return fail(STOPPED_BEFORE_SHARE);
        return { shared: false, why: `${err instanceof Error ? err.message : String(err)} It may or may not have been posted: check Instagram.`, details };
      }
      if (!shared) return { shared: false, why: why ?? "Share was tapped, but Instagram stayed on the Story screen. Check Instagram before posting it again.", details, tapped: true };

      // Posted. What follows cannot make it "not posted" again.
      const { handles } = cleanMentions(job.options.mentions);
      if (handles.length > 0) {
        try {
          details.push(await withStillScreen(serial, () => addMentions(sender, handles, sharedAt, mine)));
        } catch (err) {
          details.push(`Not mentioned: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      if (job.highlight) {
        try {
          const added = await withStillScreen(serial, () => addToHighlight(sender, job.highlight, 20, mine));
          details.push(added.note);
        } catch (err) {
          details.push(`Not added to a Highlight: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      return { shared: true, details };
    } finally {
      scheduledRun = null;
    }
  };

  // Something else may be driving Instagram (the Story window): wait for it, up to the time limit.
  for (;;) {
    try {
      // keep: the Story / Post windows' Stop must not stop this run (only stopScheduledStory does).
      // Since Instagram 455 (2026-12-04) the Story screen never stops moving and Android cannot read it, so a
      // Story (rehearsals too) runs with the emulator's animations off from start to end. Flyer posts are as before.
      const still = async (/** @type {{ cancelled: boolean }} */ mine) => withStillScreen(await requireDevice(), () => post(mine));
      return await gate.run(job.kind === "post" ? post : still, { keep: true });
    } catch (err) {
      if (!(err instanceof Busy)) throw err;
      if (scheduledStop) return fail(STOPPED_BEFORE_SHARE);
      if (Date.now() > job.until) return fail("The phone was busy until it was too late. Nothing was posted.");
      hooks.step("Waiting for the phone to be free");
      await wait(15_000);
    }
  }
}

/** Leaves a rehearsal's draft: Back, then Instagram's own "Discard". Nothing else is ever pressed. */
async function discardStoryDraft(/** @type {string} */ serial) {
  try {
    for (let i = 0; i < 3; i++) {
      const discard = findUi(await look(serial), { text: "Discard" });
      if (discard) {
        await tap(serial, discard);
        return true;
      }
      if (i === 2) break;
      await sh(serial, ["input", "keyevent", "4"]);
      await wait(1200);
    }
  } catch {
    // the run's result says the draft may still be there
  }
  return false;
}

/**
 * Every step of a scheduled Story except Share. `beforeShare` always says no as well, so a mistake in
 * the rehearsal branch still cannot post.
 *
 * @param {Parameters<typeof postScheduledStory>[0]} job
 * @param {{ step(label: string): void }} hooks
 * @returns {Promise<{ ok: boolean, notes: string[] }>}
 */
export async function rehearseScheduledStory(job, hooks) {
  const out = await postScheduledStory({ ...job, rehearse: true }, { step: hooks.step, beforeShare: () => false });
  const why = out.why ?? "";
  return { ok: why === "", notes: [...(why ? [why] : []), ...out.details] };
}

// ---- A scheduled flyer post -------------------------------------------------------------------
// The screens are walked in lib/postWalk.mjs; whether Share is tapped is decided in lib/postRun.mjs.

/** Copies the flyer to the phone's gallery. @param {string} file @param {string} name */
async function pushPicture(file, name) {
  const serial = await requireDevice();
  const remote = `${COVER_FOLDER}/${phoneFileName(name).replace(/\.mp4$/, ".jpg")}`;
  await sh(serial, ["mkdir", "-p", COVER_FOLDER]);
  await adb(["push", file, remote], { serial, timeout: 60_000 });
  await sh(serial, ["content", "call", "--uri", "content://media", "--method", "scan_file", "--arg", remote], 30_000);
  const rows = await sh(serial, ["content", "query", "--uri", "content://media/external/images/media", "--projection", "_id", "--where", `_data LIKE '%/${path.posix.basename(remote)}'`], 15_000);
  const ids = [...rows.matchAll(/_id=(\d+)/g)].map((m) => Number(m[1]));
  if (!ids.length) throw new Error("The picture reached the phone but the gallery did not list it.");
  return `content://media/external/images/media/${Math.max(...ids)}`;
}

/** What the post steps may do on the phone. @param {string} serial @param {string} uri @param {(label: string) => void} step @param {{ cancelled: boolean }} mine */
function postPhone(serial, uri, step, mine) {
  return {
    open: async () => {
      await startInstagramFresh(serial);
      await sh(serial, ["am", "start", "-a", "android.intent.action.SEND", "-t", "image/jpeg", "--eu", "android.intent.extra.STREAM", uri, "--grant-read-uri-permission", "-n", `${INSTAGRAM}/com.instagram.share.handleractivity.ShareHandlerActivity`]);
    },
    look: () => look(serial),
    waitFor: (/** @type {Parameters<typeof waitFor>[1]} */ want, /** @type {number} */ ms) => waitFor(serial, want, ms),
    tap: (/** @type {{ x: number, y: number }} */ n) => tap(serial, n),
    type: (/** @type {string} */ text) => typeText(serial, text),
    typeChecked: (/** @type {string} */ id, /** @type {string} */ text) => typeChecked(serial, id, text),
    back: () => sh(serial, ["input", "keyevent", "4"]),
    scroll: async (/** @type {"down" | "up"} */ direction) => {
      const size = screenSize(await sh(serial, ["wm", "size"])) ?? { width: 1080, height: 2400 };
      const [x, low, high] = [size.width * 0.5, size.height * 0.72, size.height * 0.32].map((v) => String(Math.round(v)));
      const [from, to] = direction === "down" ? [low, high] : [high, low];
      await sh(serial, ["input", "swipe", x, from, x, to, "500"]);
    },
    share: async (/** @type {{ x: number, y: number }} */ node) => {
      const pid = await instagramPid(serial);
      if (mine.cancelled) throw new Stopped(STOPPED_BEFORE_SHARE);
      await tap(serial, node);
      return leftScreen(serial, "caption_input_text_view", pid);
    },
    wait,
    step,
    cancelled: () => mine.cancelled,
  };
}

/** A scheduled flyer post, with the same gate, time limit and Stop as a Story. @param {Omit<Parameters<typeof postScheduledStory>[0], "audience" | "highlight" | "kind">} job @param {Parameters<typeof postScheduledStory>[1]} hooks */
export const postScheduledPost = (job, hooks) => postScheduledStory({ ...job, kind: "post", audience: "story", highlight: "" }, hooks);
/** Every step of it except Share. @param {Parameters<typeof postScheduledPost>[0]} job @param {{ step(label: string): void }} hooks */
export const rehearseScheduledPost = (job, hooks) => rehearseScheduledStory({ ...job, kind: "post", audience: "story", highlight: "" }, hooks);

// ---- The Post window's picture post -----------------------------------------------------------

/** Puts the picture chosen in the window (a JPEG the page made) in the phone's gallery. */
async function receivePicture(/** @type {unknown} */ data) {
  if (!(data instanceof Uint8Array) || data.length > 20e6 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) throw new Error("That is not a picture the phone can take.");
  const size = nativeImage.createFromBuffer(Buffer.from(data)).getSize();
  if (!size.width || !size.height) throw new Error("That picture could not be read.");
  const file = path.join(os.tmpdir(), `nocap-post-${process.pid}-${Date.now()}.jpg`);
  await fsp.writeFile(file, data);
  try {
    const uri = await pushPicture(file, `post-${Date.now()}`);
    receivedPicture = { uri, choice: shapeChoice(size.width, size.height) };
    return uri;
  } finally {
    await fsp.rm(file, { force: true });
  }
}

/** The last picture the window sent, and the Ratio choice that keeps its shape. */
let receivedPicture = { uri: "", choice: "" };

/** Walks a feed post up to Share. @param {import("electron").WebContents} sender @param {string} uri @param {Record<string, unknown>} raw @param {{ cancelled: boolean }} mine */
async function runWindowPost(sender, uri, raw, mine) {
  waitingPost = null;
  const failed = (/** @type {string} */ error) => ({ ready: false, stoppedAt: "failed", error, notes: [], problems: [] });
  const wanted = windowPostWanted(raw);
  if (!wanted.ok) return failed(wanted.why);
  if (!/^content:\/\/media\/external\/images\/media\/\d+$/.test(uri) || uri !== receivedPicture.uri) return failed("bad picture address");
  try {
    const step = (/** @type {string} */ label) => {
      if (!sender.isDestroyed()) sender.send("phone:step", label);
    };
    const out = await preparePost(postPhone(await requireDevice(), uri, step, mine), wanted.value, receivedPicture.choice);
    if (out.ready && out.problems.length === 0 && !mine.cancelled) waitingPost = wanted.value;
    return out;
  } catch (err) {
    return failed(err instanceof Error ? err.message : String(err));
  }
}

/** Taps Share on the prepared post. Only ever called when the page asks, after its own countdown. */
async function shareWindowPost(/** @type {{ cancelled: boolean }} */ mine) {
  const wanted = waitingPost;
  waitingPost = null; // one try: a second tap could post twice
  if (!wanted) return { shared: false, why: "No post is waiting to be shared. Press Go again." };
  return sharePrepared(postPhone(await requireDevice(), "", () => {}, mine), wanted);
}

/** Whether the phone could post right now. Starts nothing. */
export async function phoneReady() {
  try {
    const info = await phoneInfo();
    return { running: !!info.available, instagram: !!info.instagram };
  } catch {
    return { running: false, instagram: false };
  }
}

// ---- The account's Highlight names ------------------------------------------------------------

/** Taps the profile button and swipes the Highlight row, nothing else. */
async function readHighlights(/** @type {string} */ serial, /** @type {{ cancelled: boolean }} */ mine) {
  const no = (/** @type {string} */ why) => ({ ok: /** @type {const} */ (false), why });
  if ((await instagramHome()).state !== "home") return no("Instagram has something else open, so the Highlights were not read.");
  await wait(1200);
  const profile = await waitFor(serial, { id: "profile_tab" }, 10_000);
  if (!profile) return no("Instagram's profile button was not found.");
  await tap(serial, profile.hit);
  // A second tap scrolls a profile that was left further down back to the top, where the Highlights are.
  await wait(1500);
  await tap(serial, profile.hit);
  await wait(1800);
  let nodes = await look(serial);
  if (!onProfile(nodes)) return no("Your profile did not open, so the Highlights were not read.");
  const size = screenSize(await sh(serial, ["wm", "size"], 6000)) ?? { width: 1080, height: 2424 };
  /** @type {Map<number, string>} */
  const seen = new Map();
  for (let i = 0; i < 12; i++) {
    if (mine.cancelled) return no("Stopped.");
    const view = highlightsInView(nodes);
    const before = seen.size;
    for (const h of view) seen.set(h.column, h.name);
    if (!view.length || (i > 0 && seen.size === before)) break;
    const y = String(view[0].y);
    await sh(serial, ["input", "swipe", String(Math.round(size.width * 0.85)), y, String(Math.round(size.width * 0.2)), y, "450"]);
    await wait(1000);
    nodes = await look(serial);
  }
  await instagramHome().catch(() => undefined);
  return { ok: /** @type {const} */ (true), names: highlightNames(seen) };
}

/** Reads the Highlight names, when nothing else is driving Instagram. */
export async function listHighlights() {
  try {
    return await gate.run(async (mine) => {
      const serial = await requireDevice();
      return withStillScreen(serial, () => readHighlights(serial, mine));
    });
  } catch (err) {
    const why = err instanceof Busy ? "The phone is busy. Try again when it is done." : err instanceof Error ? err.message : String(err);
    return { ok: /** @type {const} */ (false), why };
  }
}

// ---- A posted Story's numbers -----------------------------------------------------------------
// Profile, Your dashboard, Content, Stories, then the Story's own Insights. Opens screens and reads
// them; the only taps are those names, the rows of the list and Back.

/** Backs out of the dashboard until Instagram's Home button is there again, and taps it. */
async function leaveDashboard(/** @type {string} */ serial) {
  for (let i = 0; i < 6; i++) {
    const home = findUi(await look(serial), { id: "feed_tab" });
    if (home) return tap(serial, home);
    await sh(serial, ["input", "keyevent", "4"]);
    await wait(1200);
  }
}

/** The Stories list of the dashboard. */
async function openStoryList(/** @type {string} */ serial, /** @type {{ cancelled: boolean }} */ mine) {
  const step = async (/** @type {{ id?: string, text?: string, desc?: string }} */ want, /** @type {string} */ missing) => {
    if (mine.cancelled) throw new Stopped("Stopped.");
    const found = await waitFor(serial, want, 12_000);
    if (!found) throw new Error(missing);
    await tap(serial, found.hit);
    await wait(2200);
  };
  if ((await instagramHome()).state !== "home") throw new Error("Instagram has something else open, so the numbers were not read.");
  await wait(1200);
  await step({ id: "profile_tab" }, "Instagram's profile button was not found.");
  // A second tap scrolls a profile that was left further down back to the top.
  await step({ id: "profile_tab" }, "Instagram's profile button was not found.");
  await step({ desc: "Your dashboard entry point" }, "Your dashboard was not found on your profile.");
  await step({ id: "ig_text", text: "Content" }, "The dashboard's Content tab was not found.");
  // The list may be left on any kind from last time; its filter shows which.
  const nodes = await look(serial);
  if (findUi(nodes, { id: "ig_text", text: "Stories" })) return;
  const filter = ["All content", "Reels", "Posts", "Live videos"].map((text) => findUi(nodes, { id: "ig_text", text })).find(Boolean);
  if (!filter) throw new Error("The dashboard's content filter was not found.");
  await tap(serial, filter);
  await wait(1500);
  await step({ id: "ig_text", text: "Stories" }, "The dashboard did not offer Stories.");
}

/**
 * Reads the numbers of the Story posted at `sharedAt` from the dashboard's Stories list.
 * @param {number} sharedAt when the app finished posting the Story
 * @returns {Promise<{ ok: true, postedAt: number, numbers: Record<string, number> } | { ok: false, why: string }>}
 */
export async function storyResults(sharedAt) {
  try {
    return await gate.run(async (mine) => {
      const serial = await requireDevice();
      return withStillScreen(serial, () => readStoryResults(serial, sharedAt, mine));
    });
  } catch (err) {
    const why = err instanceof Busy ? "The phone is busy. Try again when it is done." : err instanceof Error ? err.message : String(err);
    return { ok: /** @type {const} */ (false), why };
  }
}

/**
 * The work behind `storyResults`, with the screen still. The only taps are the rows of the list;
 * nothing on the Insights screen is ever touched.
 * @param {string} serial
 * @param {number} sharedAt
 * @param {{ cancelled: boolean }} mine
 * @returns {Promise<{ ok: true, postedAt: number, numbers: Record<string, number> } | { ok: false, why: string }>}
 */
async function readStoryResults(serial, sharedAt, mine) {
  const no = (/** @type {string} */ why) => /** @type {const} */ ({ ok: /** @type {const} */ (false), why });
  if ((await instagramHome()).state !== "home") return no("Instagram has something else open, so the numbers were not read.");
  try {
    await openStoryList(serial, mine);
    const age = Date.now() - sharedAt;
    /** @type {Set<string>} */
    const tried = new Set();
    /** @type {{ postedAt: number, numbers: Record<string, number> }[]} */
    const matches = [];
    let nodes = await look(serial);
    for (let page = 0; page < 8; page++) {
      let rowsTried = 0;
      for (;;) {
        if (mine.cancelled) throw new Stopped("Stopped.");
        const row = rowsAged(nodes, age).find((r) => !tried.has(rowKey(nodes, r)));
        if (!row) break;
        tried.add(rowKey(nodes, row));
        if (++rowsTried > 8) break;
        await tap(serial, row);
        await wait(2500);
        const screen = await look(serial);
        const dated = screen.find((n) => insightDate(n.desc || n.text, sharedAt) !== null);
        const postedAt = dated ? insightDate(dated.desc || dated.text, sharedAt) : null;
        // Not the Story's Insights screen: tap nothing more there (the way out is leaveDashboard).
        if (postedAt === null) return no("The Story's Insights screen did not open as expected.");
        if (postedAt >= sharedAt - BEFORE_MS && postedAt <= sharedAt + AFTER_MS) {
          let numbers = insightNumbers(screen);
          for (let i = 0; i < 4; i++) {
            await sh(serial, ["input", "swipe", "540", "1800", "540", "600", "500"]);
            await wait(1200);
            numbers = { ...numbers, ...insightNumbers(await look(serial)) };
          }
          matches.push({ postedAt, numbers });
        }
        await sh(serial, ["input", "keyevent", "4"]);
        await wait(2000);
        nodes = await look(serial);
      }
      if (oldestInView(nodes) > age + 36 * 60 * 60 * 1000) break;
      const before = nodes.map((n) => n.text).join("|");
      await sh(serial, ["input", "swipe", "540", "1800", "540", "900", "500"]);
      await wait(1500);
      nodes = await look(serial);
      if (nodes.map((n) => n.text).join("|") === before) break;
    }
    if (matches.length >= 2) return no("Two Stories were posted around then, so the app cannot tell which is this one.");
    if (matches.length === 0 || matches[0].numbers.views === undefined) {
      return no("This Story's numbers were not found. Instagram lists the last 30 days, and a new Story can take a while to appear.");
    }
    return { ok: /** @type {const} */ (true), postedAt: matches[0].postedAt, numbers: matches[0].numbers };
  } finally {
    await leaveDashboard(serial).catch(() => undefined);
  }
}

// ---- The fixed list the page can call --------------------------------------------------------

export function registerPhone() {
  fs.rmSync(uploadRoot(), { recursive: true, force: true });
  app.on("will-quit", () => {
    restoreAnimationsNow();
    stopScreen();
    fs.rmSync(uploadRoot(), { recursive: true, force: true });
  });

  /** @param {string} channel @param {(event: import("electron").IpcMainInvokeEvent, ...args: any[]) => unknown} fn */
  const handle = (channel, fn) =>
    ipcMain.handle(channel, (event, ...args) => {
      if (!event.senderFrame || !isAppUrl(event.senderFrame.url)) throw new Error("not allowed");
      return fn(event, ...args);
    });

  handle("phone:info", () => phoneInfo());
  handle("phone:launch", (_event, avd) => launchEmulator(avd));

  handle("phone:begin", async (event) => {
    const id = `u${nextUpload++}`;
    await fsp.mkdir(uploadRoot(), { recursive: true });
    const file = path.join(uploadRoot(), `${id}.mp4`);
    await fsp.writeFile(file, new Uint8Array(0));
    uploads.set(id, { file, sender: event.sender });
    return id;
  });
  handle("phone:write", async (event, id, data) => {
    const up = uploads.get(String(id));
    if (!up || up.sender !== event.sender) throw new Error("no such upload");
    if (!(data instanceof Uint8Array)) throw new Error("bad data");
    await fsp.appendFile(up.file, data);
  });
  handle("phone:send", async (event, id, name) => {
    const up = uploads.get(String(id));
    if (!up || up.sender !== event.sender) throw new Error("no such upload");
    try {
      return await pushToPhone(up.file, typeof name === "string" ? name : "nocap-edit");
    } finally {
      uploads.delete(String(id));
      await fsp.rm(up.file, { force: true });
    }
  });

  handle("phone:screen", async (event, on) => {
    if (on) return startScreen(event.sender);
    stopScreen();
    return null;
  });
  handle("phone:input", (_event, action) => phoneInput(action));

  handle("phone:open", (_event, mode, uri) =>
    gate.run(async () => openInstagram(await requireDevice(), mode === "story" ? "story" : "reel", String(uri))),
  );
  // With a caption, it also goes to TikTok's Post screen and types it (lib/tiktokWalk.mjs). Never taps Post.
  handle("phone:tiktok", (_event, uri, caption) => gate.run(async (job) => withStillScreen(await requireDevice(), async () => {
    const serial = await requireDevice();
    await openTikTok(serial, String(uri));
    if (typeof caption !== "string" || !caption.trim()) return { problems: [] };
    const hands = { look: () => look(serial), tap: (n) => tap(serial, n), type: (text) => typeText(serial, text, true), space: () => sh(serial, ["input", "keyevent", "62"]), wait, cancelled: () => job.cancelled };
    // The video is already in TikTok, so a failure from here on is a note, not an error.
    return { problems: await walkTikTok(hands, caption).catch(() => ["The caption could not be typed. Paste it yourself."]) };
  })));
  handle("phone:instagramHome", () => gate.run(async () => withStillScreen(await requireDevice(), () => instagramHome())));
  handle("phone:reel", (event, uri, options) => gate.run((job) => runReel(event.sender, String(uri), options && typeof options === "object" ? options : {}, job)));
  // Still screen: the Story screen keeps moving since Instagram 455, and Android will not read a moving screen.
  handle("phone:story", (event, uri, options) => gate.run(async (job) => withStillScreen(await requireDevice(), () => runStory(event.sender, String(uri), options && typeof options === "object" ? options : {}, job))));
  handle("phone:shareStory", (_event, audience) => gate.run(async (job) => withStillScreen(await requireDevice(), () => shareStory(audience, job))));
  // The Story window's Mentions box: called by the page only after Share worked, with the time it was tapped.
  // The same walk as scheduled Stories (no name shows on the picture); one try, Add is never retried.
  handle("phone:mentions", (event, names, sharedAt) => gate.run(async (job) => {
    const { handles, bad } = cleanMentions(names);
    if (handles.length === 0 && bad.length === 0) return { note: "" };
    const left = bad.length > 0 ? ` Left out, not a username: ${bad.join(", ")}.` : "";
    if (handles.length === 0) return { note: `Nobody was mentioned.${left}` };
    const ago = typeof sharedAt === "number" ? Date.now() - sharedAt : NaN;
    if (!(ago >= 0 && ago <= 30 * 60_000)) return { note: `Not mentioned: the time of the share was not clear. Add them with the Story's Mention button.${left}` };
    try {
      return { note: (await withStillScreen(await requireDevice(), () => addMentions(event.sender, handles, sharedAt, job))) + left };
    } catch (err) {
      return { note: `Not mentioned: ${err instanceof Error ? err.message : String(err)}${left}` };
    }
  }));
  handle("phone:highlight", (event, name, maxAgeMinutes) => gate.run(async (job) => withStillScreen(await requireDevice(), () => addToHighlight(event.sender, name, maxAgeMinutes, job))));
  handle("phone:highlightCover", (event, name, jpeg) => gate.run(async (job) => withStillScreen(await requireDevice(), () => setHighlightCover(event.sender, name, jpeg, job))));
  handle("phone:cancel", () => gate.cancel());
  handle("phone:share", () => gate.run((job) => shareReel(job)));
  handle("phone:picture", (_event, data) => receivePicture(data));
  handle("phone:post", (event, uri, options) => gate.run((job) => runWindowPost(event.sender, String(uri), options && typeof options === "object" ? options : {}, job)));
  handle("phone:sharePost", () => gate.run((job) => shareWindowPost(job)));
}
