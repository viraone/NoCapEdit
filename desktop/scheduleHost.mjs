// Scheduled Instagram Stories (the `schedule` list in desktop/preload.cjs).
//
// The app keeps the queue and posts at the set time, so it works with the window closed. When to post
// and what state a post is in are decided by lib/schedule.mjs and lib/scheduleRunner.mjs (tested);
// the phone steps are phoneHost.mjs. This file keeps the files, runs the clock and tells the user.
//
// The page never names a path: a picture or video is chosen in the Mac's own file window, or the page
// hands over the bytes of the open project's video. Either way the app keeps its own copy in its data
// folder (schedule/), so the original can be renamed or deleted.
import { app, BrowserWindow, dialog, ipcMain, Notification, powerMonitor, powerSaveBlocker } from "electron";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { savedFolder } from "./exportFolderHost.mjs";
import { findFfmpeg } from "./ffmpegHost.mjs";
import { askFlyer, flyerReady } from "./flyerAi.mjs";
import { listHighlights, phoneReady, postScheduledPost, postScheduledStory, rehearseScheduledPost, rehearseScheduledStory, stopScheduledStory, storyResults, warmPhone } from "./phoneHost.mjs";
import { isPost, parsePostQueue, parsePostWanted, queueFileText } from "./lib/postRules.mjs";
import { checkLink } from "./lib/linkCheck.mjs";
import { nightlyDue } from "./lib/nightly.mjs";
import { addToLog, runText } from "./lib/runLog.mjs";
import { cleanTemplate, dueReminders, emptyExtras, extraFor, nextWeek, parseExtras } from "./lib/scheduleExtras.mjs";
import { isAppUrl } from "./lib/appUrl.mjs";
import { typeable } from "./lib/phone.mjs";
import { draftName, emptyQueue, keepsRunning, LATE_LIMIT_MS, newItem, parseWanted } from "./lib/schedule.mjs";
import { createScheduleRunner } from "./lib/scheduleRunner.mjs";

/** @typedef {import("./lib/schedule.mjs").Item} Item */
/** @typedef {import("./lib/schedule.mjs").Wanted} Wanted */
/** @typedef {{ name: string, source: "picture" | "video", post?: boolean }} Draft */

const PICTURES = [".jpg", ".jpeg", ".png", ".webp"];
const VIDEOS = [".mp4", ".m4v", ".mov"];
/** How long a picture stays up as a Story. */
const STILL_SECONDS = 15;
const TICK_MS = 15_000;
/** The most a project's video may be when the page hands it over. */
const UPLOAD_MAX_BYTES = 4 * 1024 * 1024 * 1024;

/**
 * The phone steps. Tests replace them from the main process (`globalThis.nocapScheduleFake`), which
 * nothing in the page can reach, so a test run never drives the emulator.
 * @returns {{ postScheduledPost: typeof postScheduledPost, rehearseScheduledPost: typeof rehearseScheduledPost, postScheduledStory: typeof postScheduledStory, stopScheduledStory: typeof stopScheduledStory, warmPhone: typeof warmPhone, rehearseScheduledStory: typeof rehearseScheduledStory, phoneReady: typeof phoneReady, listHighlights: typeof listHighlights, storyResults: typeof storyResults }}
 */
const phone = () =>
  /** @type {any} */ (globalThis).nocapScheduleFake ?? { postScheduledPost, rehearseScheduledPost, postScheduledStory, stopScheduledStory, warmPhone, rehearseScheduledStory, phoneReady, listHighlights, storyResults };

const root = () => path.join(app.getPath("userData"), "schedule");
const filesDir = () => path.join(root(), "files");
const queueFile = () => path.join(root(), "queue.json");
const videoFile = (/** @type {string} */ id) => path.join(filesDir(), `${id}.mp4`);
const thumbFile = (/** @type {string} */ id) => path.join(filesDir(), `${id}.jpg`);
/** The flyer itself, kept for a feed post (".jpeg", so it goes once shared; the ".jpg" thumbnail stays). */
const photoFile = (/** @type {string} */ id) => path.join(filesDir(), `${id}.photo.jpeg`);

/** @type {ReturnType<typeof createScheduleRunner> | null} */
let runner = null;
/** @type {Map<string, Draft>} */
const drafts = new Map();
/** Videos the page is still handing over. @type {Map<string, { file: string, bytes: number, sender: Electron.WebContents }>} */
const uploads = new Map();
/** @type {Map<string, string>} */
const thumbs = new Map();
let step = "";
/** @type {number | null} */
let blocker = null;
let quitAnyway = false;

/** A quit was stopped further on (a job is running): ask about waiting Stories again next time. */
export function scheduleQuitStopped() {
  quitAnyway = false;
}
/** @type {() => void} */
let showSchedule = () => {};

/** True while closing the window must not quit the app: something is waiting to be posted. */
export function scheduleKeepsRunning() {
  return !!runner && keepsRunning(runner.state().queue);
}

/** @param {string} id */
function thumbOf(id) {
  let data = thumbs.get(id);
  if (data === undefined) {
    try {
      data = `data:image/jpeg;base64,${fs.readFileSync(thumbFile(id)).toString("base64")}`;
    } catch {
      data = "";
    }
    thumbs.set(id, data);
  }
  return data;
}

function pageState() {
  const { queue, running } = /** @type {NonNullable<typeof runner>} */ (runner).state();
  const read = loadResults();
  return {
    items: queue.items.map((item) => ({ ...item, ...extraFor(extras, item.id), results: read[item.id] ?? null, thumb: thumbOf(item.id) })).sort((a, b) => a.at - b.at),
    templates: extras.templates,
    paused: queue.paused,
    nightly: nightlyOn,
    running,
    rehearsing,
    step: running || rehearsing ? step : "",
  };
}

// ---- Extra facts kept beside the queue (repeat, templates, rehearsals) -------------------------
// They are in their own file, so the queue and its posting rules are exactly as before.

const extrasFile = () => path.join(root(), "extras.json");
let extras = emptyExtras();
/** @type {string | null} */
let rehearsing = null;
/** A rehearsal is refused when a Story posts sooner than this. */
const REHEARSE_CLEAR_MS = 10 * 60_000;
const REPEAT_NOTE = "Next week's copy. It will not post until you press Change, check it and press Schedule.";

function saveExtras() {
  try {
    const part = `${extrasFile()}.part`;
    fs.writeFileSync(part, JSON.stringify(extras, null, 2));
    fs.renameSync(part, extrasFile());
  } catch (error) {
    console.error("[schedule] extras not saved:", error);
  }
}

/** @param {string} id @param {Partial<ReturnType<typeof extraFor>>} patch */
function patchExtra(id, patch) {
  extras.items[id] = { ...extraFor(extras, id), ...patch };
  saveExtras();
}

function tellPage() {
  if (!runner) return;
  const state = pageState();
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send("schedule:changed", state);
}

/** Keeps the Mac from sleeping while something is waiting (a closed lid still sleeps). */
function holdAwake() {
  const wanted = scheduleKeepsRunning();
  if (wanted && blocker === null) blocker = powerSaveBlocker.start("prevent-app-suspension");
  else if (!wanted && blocker !== null) {
    powerSaveBlocker.stop(blocker);
    blocker = null;
  }
}

/**
 * A shared Story set to repeat gets next week's copy, waiting for the user's OK: "needsYou" is never
 * posted or marked missed by itself.
 */
function makeRepeats() {
  if (!runner) return;
  for (const item of [...runner.state().queue.items]) {
    const extra = extraFor(extras, item.id);
    if (item.status !== "shared" || isPost(item) || !extra.repeat || extra.repeated || !fs.existsSync(videoFile(item.id))) continue;
    const id = newId();
    try {
      fs.copyFileSync(videoFile(item.id), videoFile(id));
      if (fs.existsSync(thumbFile(item.id))) fs.copyFileSync(thumbFile(item.id), thumbFile(id));
      const wanted = { at: nextWeek(extra.plannedAt ?? item.at, Date.now()), audience: item.audience, highlight: item.highlight, options: item.options };
      extras.items[id] = { repeat: true, repeated: false, project: extra.project, rehearsal: null, plannedAt: wanted.at };
      runner.add({ ...newItem(id, item.name, item.source, wanted, Date.now()), status: "needsYou", note: REPEAT_NOTE });
      patchExtra(item.id, { repeated: true });
      say("Next week's Story needs your OK", `"${item.name}" was shared. Its copy for next week waits in Schedule.`);
    } catch (error) {
      console.error("[schedule] repeat not made:", error);
    }
  }
}

/** One notification for a weekly template that has nothing scheduled for its coming day. */
function remind() {
  if (!runner) return;
  // Weekly templates are for Stories: a post at that time does not count as the Story.
  const due = dueReminders(extras, runner.state().queue.items.filter((i) => !isPost(i)), Date.now());
  for (const r of due) {
    const day = new Date(r.slot).toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" });
    say("No Story scheduled yet", `Nothing is waiting for "${r.name}" (${day}).`);
    extras.reminded.push(r.key);
  }
  if (due.length > 0) {
    extras.reminded = extras.reminded.slice(-100);
    saveExtras();
  }
}

/** Removes the copies nothing refers to any more. Posted ones keep only their small picture. */
function tidyFiles() {
  if (!runner) return;
  makeRepeats(); // before the shared video is removed
  const items = runner.state().queue.items;
  let names;
  try {
    names = fs.readdirSync(filesDir());
  } catch {
    return;
  }
  for (const name of names) {
    const id = name.split(".")[0];
    const item = items.find((i) => i.id === id);
    const keep = uploads.has(id) || drafts.has(id) || (!!item && (item.status !== "shared" || name.endsWith(".jpg")));
    if (!keep) fs.rmSync(path.join(filesDir(), name), { force: true });
  }
}

/** @param {string} title @param {string} body */
function say(title, body) {
  try {
    if (!Notification.isSupported()) return;
    const note = new Notification({ title, body });
    note.on("click", () => showSchedule());
    note.show();
  } catch (error) {
    console.error("[schedule] notification failed:", error);
  }
}

/** @param {"headsUp" | "shared" | "needsYou" | "missed"} kind @param {Item} item */
function notify(kind, item) {
  const time = new Date(item.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const what = isPost(item) ? "Post" : "Story";
  if (kind === "headsUp") say(`${what} coming up`, `"${item.name}" posts at ${time}. Open NoCap Edit to postpone or remove it.`);
  else if (kind === "shared") say(`${what} shared`, `"${item.name}" was shared.`);
  else if (kind === "missed") say(`${what} missed`, `"${item.name}" (${time}) was not posted. Its time passed.`);
  else say(`A ${what} needs you`, `"${item.name}": ${item.note}`);
}

/** @param {Item} item @param {{ beforeShare(): boolean }} hooks */
async function post(item, hooks) {
  const file = isPost(item) ? photoFile(item.id) : videoFile(item.id);
  if (!fs.existsSync(file)) return { shared: false, why: "The app's copy of the file is gone. Remove this and schedule it again.", tapped: false };
  const log = runLogger(isPost(item) ? "post" : "story", item);
  const job = { file, name: `scheduled-${item.id}`, options: item.options, until: item.at + LATE_LIMIT_MS };
  const hooked = { step: log.step, beforeShare: () => hooks.beforeShare() };
  try {
    // A post must never go out as a Story, so each kind has its own call.
    const out = isPost(item)
      ? await phone().postScheduledPost(job, hooked)
      : await phone().postScheduledStory({ ...job, audience: item.audience, highlight: item.highlight }, hooked);
    log.end(out.shared, out.why ?? "", out.details ?? []);
    return out;
  } catch (error) {
    log.end(false, error instanceof Error ? error.message : String(error), []);
    throw error;
  } finally {
    step = "";
  }
}

// ---- What each run did ------------------------------------------------------------------------
// A row shows only its latest attempt, and Post now clears even that, so every run is also written to
// schedule/runs.log with its steps and times.

const runsFile = () => path.join(root(), "runs.log");

/** @param {"story" | "post" | "rehearsal"} kind @param {Item} item */
function runLogger(kind, item) {
  const startedAt = Date.now();
  /** @type {{ at: number, label: string }[]} */
  const steps = [];
  return {
    step: (/** @type {string} */ label) => {
      steps.push({ at: Date.now(), label });
      step = label;
      tellPage();
    },
    end: (/** @type {boolean} */ ok, /** @type {string} */ why, /** @type {string[]} */ details) => {
      // A log that cannot be written must never change what a run did.
      try {
        const before = fs.existsSync(runsFile()) ? fs.readFileSync(runsFile(), "utf8") : "";
        fs.writeFileSync(runsFile(), addToLog(before, runText({ kind, id: item.id, name: item.name, startedAt, endedAt: Date.now(), steps, ok, why, details })));
      } catch (error) {
        console.error("[schedule] run log", error);
      }
    },
  };
}

// ---- Rehearse the night before ----------------------------------------------------------------
// On unless the user switched it off, which is remembered by the file being there.

const nightlyOffFile = () => path.join(root(), "nightly-off");
let nightlyOn = true;

async function nightly() {
  if (!runner || !nightlyOn || rehearsing) return;
  const { queue, running } = runner.state();
  if (running || queue.paused) return;
  const now = /** @type {any} */ (globalThis).nocapScheduleFake?.nightlyNow ?? Date.now();
  // Flyer posts are not rehearsed at night yet.
  const free = queue.items.filter((item) => !runner?.isHeld(item.id) && !isPost(item));
  const item = nightlyDue(free, (id) => extraFor(extras, id).rehearsal, now);
  if (!item) return;
  // The same checks as the Rehearse button; when it is refused, a later tick tries again.
  const asked = await rehearse(item.id);
  const result = extraFor(extras, item.id).rehearsal;
  if (asked.ok && result && !result.ok) say("Tonight's rehearsal failed", `"${item.name}": ${result.notes[0] ?? "see Scheduled Stories"}`);
}

function setNightly(/** @type {boolean} */ on) {
  if (on) fs.rmSync(nightlyOffFile(), { force: true });
  else fs.writeFileSync(nightlyOffFile(), "");
  nightlyOn = on;
  tellPage();
}

function tick() {
  runner?.tick().then(() => tidyFiles()).then(() => nightly()).catch((error) => console.error("[schedule]", error));
  try {
    remind();
  } catch (error) {
    console.error("[schedule]", error);
  }
}

/** Runs every step of one Story or post except Share. @param {string} id */
async function rehearse(id) {
  const { queue, running } = /** @type {NonNullable<typeof runner>} */ (runner).state();
  const item = queue.items.find((i) => i.id === id);
  if (!item || item.status === "shared" || !fs.existsSync(videoFile(id))) return { ok: false, why: "This Story cannot be rehearsed." };
  if (running || rehearsing) return { ok: false, why: "The phone is busy. Try again when it is done." };
  if (queue.items.some((i) => i.status === "scheduled" && i.at - Date.now() < REHEARSE_CLEAR_MS)) {
    return { ok: false, why: "A Story posts within 10 minutes, so the phone is left alone until then." };
  }
  rehearsing = id;
  step = "Rehearsing";
  tellPage();
  const log = runLogger("rehearsal", item);
  try {
    const job = { file: videoFile(id), name: `rehearsal-${id}`, options: item.options, until: Date.now() + REHEARSE_CLEAR_MS };
    const out = isPost(item)
      ? await phone().rehearseScheduledPost({ ...job, file: photoFile(id) }, { step: log.step })
      : await phone().rehearseScheduledStory({ ...job, audience: item.audience, highlight: item.highlight }, { step: log.step });
    patchExtra(id, { rehearsal: { at: Date.now(), ok: out.ok, notes: out.notes.slice(0, 20) } });
    log.end(out.ok, "", out.notes);
    return { ok: true };
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    patchExtra(id, { rehearsal: { at: Date.now(), ok: false, notes: [why] } });
    log.end(false, why, []);
    return { ok: true };
  } finally {
    rehearsing = null;
    step = "";
    tellPage();
  }
}

// ---- Preparing a picked file ------------------------------------------------------------------

/** @param {string} program @param {string[]} args @returns {Promise<{ code: number, log: string }>} */
function ffmpegRun(program, args) {
  return new Promise((resolve) => {
    execFile(program, args, { timeout: 5 * 60_000, maxBuffer: 16 * 1024 * 1024 }, (error, _out, log) => resolve({ code: error ? 1 : 0, log: String(log) }));
  });
}

/**
 * Makes the app's own Story video (and small picture) from the picked file.
 * @param {string} source @param {string} id @returns {Promise<"picture" | "video">}
 */
async function prepare(source, id) {
  const ff = await findFfmpeg();
  if (!ff) throw new Error("The ffmpeg program was not found on this Mac, and scheduling needs it.");
  const ext = path.extname(source).toLowerCase();
  const picture = PICTURES.includes(ext);
  if (!picture && !VIDEOS.includes(ext)) throw new Error("Pick a picture (JPG, PNG, WebP) or a video (MP4, MOV).");
  await fsp.mkdir(filesDir(), { recursive: true });
  const out = videoFile(id);
  // file: stops a name with a colon in it from being read as an address.
  const input = `file:${source}`;
  const silence = ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100"];
  const base = ["-y", "-hide_banner", "-nostdin"];
  /** @type {string[]} */
  let args;
  if (picture) {
    // A still video, with a silent sound track so Instagram has a sound to mute and replace with a song.
    args = [...base, "-loop", "1", "-framerate", "30", "-i", input, ...silence, "-t", String(STILL_SECONDS),
      "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:black,format=yuv420p",
      "-c:v", "libx264", "-preset", "veryfast", "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", out];
  } else {
    const probe = await ffmpegRun(ff.path, ["-hide_banner", "-i", input]);
    if (!/Stream #.*Video:/.test(probe.log)) throw new Error("That file has no picture the app can read.");
    args = /Stream #.*Audio:/.test(probe.log)
      ? [...base, "-i", input, "-c", "copy", "-movflags", "+faststart", out]
      : [...base, "-i", input, ...silence, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-shortest", "-movflags", "+faststart", out];
  }
  let made = await ffmpegRun(ff.path, args);
  // Some sound or picture kinds cannot be put into an MP4 as they are: encode them again.
  if (made.code !== 0 && !picture) {
    made = await ffmpegRun(ff.path, [...base, "-i", input, "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", out]);
  }
  if (made.code !== 0) throw new Error("The app could not read that file.");
  await ffmpegRun(ff.path, [...base, "-i", out, "-frames:v", "1", "-vf", "scale=180:-2", thumbFile(id)]);
  // A feed post uses the picture as it is (at most 2160 wide), not the Story's tall video.
  if (picture) await ffmpegRun(ff.path, [...base, "-i", input, "-frames:v", "1", "-vf", "scale='min(2160,iw)':-2", "-q:v", "2", photoFile(id)]);
  return picture ? "picture" : "video";
}

/** @param {string} id */
function dropDraft(id) {
  if (!drafts.delete(id)) return;
  thumbs.delete(id);
  fs.rmSync(videoFile(id), { force: true });
  fs.rmSync(thumbFile(id), { force: true });
  fs.rmSync(photoFile(id), { force: true });
}

const newId = () => randomUUID().replace(/-/g, "").slice(0, 12);

/** @param {string} id */
function dropUpload(id) {
  const up = uploads.get(id);
  if (!up) return;
  uploads.delete(id);
  fs.rmSync(up.file, { force: true });
}

/** Turns a picked or handed-over file into a draft the page can schedule. @param {string} source @param {string} id @param {string} name */
async function makeDraft(source, id, name) {
  drafts.set(id, { name, source: "video" });
  try {
    const kind = await prepare(source, id);
    drafts.set(id, { name, source: kind });
    return { draftId: id, name, source: kind, thumb: thumbOf(id) };
  } catch (error) {
    dropDraft(id);
    throw error;
  }
}

/**
 * The user's choices, checked: the time rules, and that Instagram can type every character asked for.
 * @param {unknown} raw @param {boolean} post @returns {{ ok: true, value: Wanted } | { ok: false, why: string }}
 */
function checked(raw, post) {
  if (post) return parsePostWanted(raw, Date.now());
  const parsed = parseWanted(raw, Date.now());
  if (!parsed.ok) return parsed;
  const { overlay, linkLabel } = parsed.value.options;
  const dropped = [...typeable(overlay).dropped, ...typeable(linkLabel).dropped];
  if (dropped.length > 0) return { ok: false, why: `Instagram's text boxes cannot type ${[...new Set(dropped)].join(" ")}. Take it out, or put it in the picture itself.` };
  return parsed;
}

// ---- The fixed list the page can call ---------------------------------------------------------

/** Reading the Highlight names drives Instagram, so it keeps clear of posts the way a rehearsal does. */
async function highlights() {
  const { queue, running } = /** @type {NonNullable<typeof runner>} */ (runner).state();
  if (running || rehearsing) return { ok: false, why: "The phone is busy. Try again when it is done." };
  if (queue.items.some((i) => i.status === "scheduled" && i.at - Date.now() < REHEARSE_CLEAR_MS)) {
    return { ok: false, why: "A Story posts within 10 minutes, so the phone is left alone until then." };
  }
  return phone().listHighlights();
}

/** One frame of the app's own copy of a Story, sent to DeepSeek only when the user presses the button. */
async function readFlyer(/** @type {string} */ id) {
  const no = (/** @type {string} */ why) => ({ ok: false, why });
  const known = drafts.has(id) || !!runner?.state().queue.items.some((i) => i.id === id);
  if (!known || !fs.existsSync(videoFile(id))) return no("The app's copy of the file is gone.");
  const ff = await findFfmpeg();
  if (!ff) return no("The ffmpeg program was not found on this Mac.");
  const dir = await fsp.mkdtemp(path.join(app.getPath("temp"), "nocap-flyer-"));
  try {
    const shot = path.join(dir, "flyer.jpg");
    await ffmpegRun(ff.path, ["-y", "-hide_banner", "-nostdin", "-i", `file:${videoFile(id)}`, "-frames:v", "1", "-vf", "scale=720:-2", "-q:v", "3", shot]);
    if (!fs.existsSync(shot)) return no("The picture could not be read from the file.");
    const ask = /** @type {any} */ (globalThis).nocapScheduleFake?.readFlyer ?? askFlyer;
    return await ask((await fsp.readFile(shot)).toString("base64"));
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
}

// ---- Results ------------------------------------------------------------------------------------
// A shared Story's numbers, read from Instagram only when the button is pressed; kept in their own file.

const resultsFile = () => path.join(root(), "results.json");

function loadResults() {
  try {
    const saved = JSON.parse(fs.readFileSync(resultsFile(), "utf8"));
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

async function results(/** @type {string} */ id) {
  const { queue, running } = /** @type {NonNullable<typeof runner>} */ (runner).state();
  const item = queue.items.find((i) => i.id === id);
  if (!item || isPost(item) || item.status !== "shared" || !item.finishedAt) return { ok: false, why: "Only a shared Story has numbers." };
  if (running || rehearsing || reading) return { ok: false, why: "The phone is busy. Try again when it is done." };
  if (queue.items.some((i) => i.status === "scheduled" && i.at - Date.now() < REHEARSE_CLEAR_MS)) {
    return { ok: false, why: "A Story posts within 10 minutes, so the phone is left alone until then." };
  }
  reading = true;
  try {
    const out = await phone().storyResults(item.finishedAt);
    if (!out.ok) return out;
    const kept = Object.fromEntries(Object.entries(loadResults()).filter(([key]) => queue.items.some((i) => i.id === key)));
    kept[id] = { at: Date.now(), postedAt: out.postedAt, numbers: out.numbers };
    fs.writeFileSync(resultsFile(), JSON.stringify(kept));
    tellPage();
    return { ok: true };
  } finally {
    reading = false;
  }
}
let reading = false;

/** @param {Electron.IpcMainInvokeEvent} event */
function trusted(event) {
  return !!event.senderFrame && event.senderFrame === event.sender.mainFrame && isAppUrl(event.senderFrame.url);
}

/** @param {string} channel @param {(event: Electron.IpcMainInvokeEvent, ...args: any[]) => unknown} fn */
function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!trusted(event)) throw new Error("not allowed");
    return fn(event, ...args);
  });
}

function loadQueue() {
  let text;
  try {
    text = fs.readFileSync(queueFile(), "utf8");
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") return emptyQueue();
    throw error;
  }
  const queue = parsePostQueue(text);
  if (queue) return queue;
  // Unreadable: set it and its files aside rather than lose them, and say so.
  const aside = Date.now();
  fs.renameSync(queueFile(), path.join(root(), `queue.broken-${aside}.json`));
  if (fs.existsSync(filesDir())) fs.renameSync(filesDir(), path.join(root(), `files.broken-${aside}`));
  say("The schedule could not be read", "Nothing will be posted from it. Check what was scheduled and add it again.");
  return emptyQueue();
}

/** @param {{ show: () => void }} app_ */
export function registerSchedule({ show }) {
  showSchedule = show;
  fs.mkdirSync(root(), { recursive: true });
  const saved = loadQueue();
  fs.mkdirSync(filesDir(), { recursive: true });
  extras = parseExtras(fs.existsSync(extrasFile()) ? fs.readFileSync(extrasFile(), "utf8") : null);
  nightlyOn = !fs.existsSync(nightlyOffFile());
  runner = createScheduleRunner({
    queue: saved,
    save: (queue) => {
      const part = `${queueFile()}.part`;
      fs.writeFileSync(part, queueFileText(queue));
      fs.renameSync(part, queueFile());
    },
    now: () => Date.now(),
    post,
    stopPost: () => phone().stopScheduledStory(),
    warmUp: () => void phone().warmPhone(),
    notify,
    changed: () => {
      try {
        holdAwake();
        tellPage();
      } catch (error) {
        console.error("[schedule]", error);
      }
    },
  });
  const queue = () => /** @type {NonNullable<typeof runner>} */ (runner);
  tidyFiles();
  holdAwake();

  setInterval(tick, TICK_MS);
  setTimeout(tick, 4000);
  powerMonitor.on("resume", () => setTimeout(tick, 4000));

  // Quitting would leave the waiting Stories unposted, so it is asked first.
  app.on("before-quit", (event) => {
    if (quitAnyway || !scheduleKeepsRunning()) return;
    event.preventDefault();
    void dialog
      .showMessageBox({
        type: "warning",
        buttons: ["Keep Running", "Quit Anyway"],
        defaultId: 0,
        cancelId: 0,
        message: queue().state().queue.items.some((i) => isPost(i) && i.status === "scheduled") ? "A post is still scheduled" : "A Story is still scheduled",
        detail: "NoCap Edit has to be open to post it. Closing the window is fine; quitting is not.",
      })
      .then(({ response }) => {
        if (response !== 1) return;
        quitAnyway = true;
        app.quit();
      });
  });

  // A Story is held (not posted) while the user has it open. The page releases it; a window that is
  // closed, reloaded or crashes cannot, so all holds are released then. One window at a time.
  /** @type {WeakSet<Electron.WebContents>} */
  const watched = new WeakSet();
  /** @param {Electron.WebContents} sender */
  const watch = (sender) => {
    if (watched.has(sender)) return;
    watched.add(sender);
    // A half-handed-over video goes too: the page that was sending it is gone.
    const gone = () => {
      queue().releaseAll();
      for (const [id, up] of uploads) if (up.sender === sender) dropUpload(id);
    };
    sender.on("destroyed", gone);
    sender.on("render-process-gone", gone);
    sender.on("did-start-navigation", (details) => {
      if (details.isMainFrame && !details.isSameDocument) gone();
    });
  };

  handle("schedule:state", () => pageState());
  handle("schedule:hold", (event, id) => {
    watch(event.sender);
    if (rehearsing === String(id)) return { ok: false, why: "It is being rehearsed. Press Stop first." };
    return queue().hold(String(id));
  });
  handle("schedule:release", (_event, id) => queue().release(String(id)));
  handle("schedule:pick", async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    /** @type {Electron.OpenDialogOptions} */
    const options = {
      title: "Pick a picture or video for the Story",
      defaultPath: savedFolder() ?? app.getPath("desktop"),
      properties: ["openFile"],
      filters: [{ name: "Pictures and videos", extensions: [...PICTURES, ...VIDEOS].map((e) => e.slice(1)) }],
    };
    const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    const source = picked.filePaths[0];
    if (picked.canceled || !source) return null;
    return makeDraft(source, newId(), path.basename(source));
  });
  // The open project's video, in pieces. The app names the file itself.
  handle("schedule:begin", async (event) => {
    watch(event.sender);
    const id = newId();
    await fsp.mkdir(filesDir(), { recursive: true });
    const file = path.join(filesDir(), `${id}.upload.mp4`);
    uploads.set(id, { file, bytes: 0, sender: event.sender });
    await fsp.writeFile(file, new Uint8Array(0));
    return id;
  });
  handle("schedule:write", async (event, id, data) => {
    const up = uploads.get(String(id));
    if (!up || up.sender !== event.sender) throw new Error("no such upload");
    if (!(data instanceof Uint8Array)) throw new Error("bad data");
    up.bytes += data.length;
    if (up.bytes > UPLOAD_MAX_BYTES) {
      dropUpload(String(id));
      throw new Error("The video is too big to schedule.");
    }
    await fsp.appendFile(up.file, data);
  });
  handle("schedule:fromUpload", async (event, id, name) => {
    const up = uploads.get(String(id));
    if (!up || up.sender !== event.sender) throw new Error("no such upload");
    try {
      return await makeDraft(up.file, String(id), draftName(name));
    } finally {
      dropUpload(String(id));
    }
  });
  handle("schedule:discard", (_event, id) => {
    dropUpload(String(id));
    dropDraft(String(id));
  });
  handle("schedule:add", (_event, id, wanted) => {
    const draft = drafts.get(String(id));
    if (!draft) return { ok: false, why: "Pick the file again." };
    const post = draft.post === true || /** @type {{ kind?: unknown }} */ (wanted)?.kind === "post";
    if (post && (draft.source !== "picture" || !fs.existsSync(photoFile(String(id))))) return { ok: false, why: "A post needs a picture. Pick the flyer again." };
    const parsed = checked(wanted, post);
    if (!parsed.ok) return parsed;
    try {
      queue().add(newItem(String(id), draft.name, draft.source, parsed.value, Date.now()));
    } catch {
      return { ok: false, why: "Could not save the schedule to disk." };
    }
    drafts.delete(String(id));
    patchExtra(String(id), { plannedAt: parsed.value.at });
    tick();
    return { ok: true };
  });
  handle("schedule:change", (_event, id, wanted) => {
    const sid = String(id);
    if (rehearsing === sid) return { ok: false, why: "It is being rehearsed. Press Stop first." };
    // Which kind it is comes from the saved item, never from the page.
    const parsed = checked(wanted, isPost(queue().state().queue.items.find((i) => i.id === sid)));
    if (!parsed.ok) return parsed;
    const result = queue().change(sid, parsed.value);
    if (result.ok) {
      // The old rehearsal was of the old settings. A weekly repeat counts from the time chosen here.
      patchExtra(sid, { rehearsal: null, plannedAt: parsed.value.at });
      tellPage();
    }
    tick();
    return result;
  });
  handle("schedule:remove", (_event, id) => {
    const sid = String(id);
    if (rehearsing === sid) return { ok: false, why: "It is being rehearsed. Press Stop first." };
    const result = queue().remove(sid);
    if (result.ok) {
      thumbs.delete(sid);
      delete extras.items[sid];
      saveExtras();
      tidyFiles();
    }
    return result;
  });
  handle("schedule:postNow", (_event, id) => {
    if (rehearsing !== null) return { ok: false, why: "A rehearsal is running. Press Stop first." };
    const result = queue().postNow(String(id));
    if (result.ok) tick();
    return result;
  });
  handle("schedule:postpone", (_event, id) => queue().postpone(String(id)));
  handle("schedule:pause", (_event, paused) => {
    queue().setPaused(paused === true);
    tick();
  });
  handle("schedule:stop", () => {
    if (rehearsing) phone().stopScheduledStory();
    return queue().stop();
  });
  handle("schedule:rehearse", (_event, id) => rehearse(String(id)));
  handle("schedule:ready", async () => ({ ...(await phone().phoneReady()), onPower: !powerMonitor.isOnBatteryPower() }));
  handle("schedule:highlights", () => highlights());
  handle("schedule:results", (_event, id) => results(String(id)));
  handle("schedule:flyerReady", () => (/** @type {any} */ (globalThis).nocapScheduleFake?.flyerReady ?? flyerReady)());
  handle("schedule:readFlyer", (_event, id) => readFlyer(String(id)));
  handle("schedule:setNightly", (_event, on) => setNightly(on === true));
  handle("schedule:checkLink", (_event, url) => (/** @type {any} */ (globalThis).nocapScheduleFake?.checkLink ?? checkLink)(String(url).slice(0, 2000)));
  handle("schedule:setMeta", (_event, id, meta) => {
    const sid = String(id);
    if (!queue().state().queue.items.some((i) => i.id === sid)) return;
    const m = meta ?? {};
    const patch = { repeat: m.repeat === true && !isPost(queue().state().queue.items.find((i) => i.id === sid)) };
    if (m.project && typeof m.project.id === "string" && Number.isFinite(m.project.stamp)) patch.project = { id: m.project.id, stamp: m.project.stamp };
    patchExtra(sid, patch);
    tellPage();
  });
  handle("schedule:duplicate", (_event, id) => {
    const sid = String(id);
    const item = queue().state().queue.items.find((i) => i.id === sid);
    if (!item || !fs.existsSync(videoFile(sid))) return null;
    const newId_ = newId();
    fs.copyFileSync(videoFile(sid), videoFile(newId_));
    if (fs.existsSync(thumbFile(sid))) fs.copyFileSync(thumbFile(sid), thumbFile(newId_));
    if (fs.existsSync(photoFile(sid))) fs.copyFileSync(photoFile(sid), photoFile(newId_));
    drafts.set(newId_, { name: item.name, source: item.source, post: isPost(item) });
    return { draftId: newId_, name: item.name, source: item.source, thumb: thumbOf(newId_) };
  });
  handle("schedule:swapVideo", async (_event, id, draftId, project) => {
    const sid = String(id);
    const did = String(draftId);
    const draft = drafts.get(did);
    const item = queue().state().queue.items.find((i) => i.id === sid);
    if (!draft || !item) return { ok: false, why: "Make the video again." };
    if (rehearsing === sid) return { ok: false, why: "It is being rehearsed. Press Stop first." };
    if (item.status === "shared") return { ok: false, why: "It has already been shared." };
    if (isPost(item)) return { ok: false, why: "A post is a picture, not the project's video." };
    const held = queue().hold(sid);
    if (!held.ok) return held;
    try {
      try {
        fs.renameSync(videoFile(did), videoFile(sid));
        if (fs.existsSync(thumbFile(did))) fs.renameSync(thumbFile(did), thumbFile(sid));
      } catch {
        return { ok: false, why: "Could not replace the video." };
      }
    } finally {
      queue().release(sid);
    }
    drafts.delete(did);
    thumbs.delete(sid);
    thumbs.delete(did);
    const proj = project && typeof project.id === "string" && Number.isFinite(project.stamp) ? { id: project.id, stamp: project.stamp } : null;
    patchExtra(sid, { project: proj, rehearsal: null });
    tellPage();
    return { ok: true };
  });
  handle("schedule:saveTemplate", (_event, raw) => {
    const t = cleanTemplate(raw);
    if (!t) return { ok: false, why: "A template needs a name, a day and a time." };
    const list = extras.templates;
    const idx = list.findIndex((x) => x.id === t.id);
    if (idx >= 0) list[idx] = t;
    else {
      if (list.length >= 20) return { ok: false, why: "That is 20 templates already. Remove one first." };
      list.push(t);
    }
    saveExtras();
    tellPage();
    return { ok: true };
  });
  handle("schedule:removeTemplate", (_event, id) => {
    const sid = String(id);
    extras.templates = extras.templates.filter((t) => t.id !== sid);
    saveExtras();
    tellPage();
  });
}
