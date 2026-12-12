// Google's Gemini, for the desktop app only: "AI polish" for an Instagram caption, and picking a
// Highlight's cover from a few frames of the video (the frames are sent only when that switch is on).
// "Style it" asks DeepSeek (not Gemini) for the look of the Story's words, with one frame of the video.
//
// A local config file, outside the project, says which file holds the key and which model to ask:
//   ~/.config/nocap-edit/gemini.json
//   { "apiKeyFile": "~/.config/nocap-edit/gemini_key", "model": "gemini-flash-latest" }
// Without that file, or with no key in the key file, the button does not appear. The key is read here and never reaches the page.
//
// The Recap panel's moment names go to the Mac Studio (desktop/studioProxy.mjs) first, and to DeepSeek
// only when the Studio does not answer: what is sent is the transcript text of each moment.
// The trailer's hook (opening line and which moment to start with) goes to DeepSeek first, only when the
// user presses Suggest, and to the Studio when DeepSeek cannot answer.
//
// DeepSeek can stand in when Gemini is too busy to answer (the same two jobs, so the notes or frames go
// there instead). It is on only with its own config file, ~/.config/nocap-edit/deepseek.json:
//   { "apiKeyFile": "~/path/to/key-or-env-file", "model": "deepseek-flash" }
import { ipcMain } from "electron";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { isAppUrl } from "./lib/appUrl.mjs";
import { captionRequest, captionFromReply, parseGeminiConfig } from "./lib/captionAi.mjs";
import { coverFromReply, coverRequest, validCoverFrames } from "./lib/coverAi.mjs";
import { styleFromReply, styleRequest, validStyleAsk } from "./lib/styleAi.mjs";
import { titleMessages, titlesFromReply, validTitleAsk } from "./lib/clipTitles.mjs";
import { chatMessages, chatReply, spareRequest, validChatAsk } from "./lib/reelChat.mjs";
import { isTikTokFacts } from "./lib/tiktokCoach.mjs";
import { hookFromReply, hookMessages, validHookAsk } from "./lib/hookAi.mjs";
import { validHookAsk as validCoachAsk, hookMessages as coachMessages, parseHookReply } from "./lib/hookCoach.mjs";
import { fixCheckMessages, parseFixCheck, applyFixCheck } from "./lib/fixCheck.mjs";
import { validCoverAsk, coverMessages, parseCoverReply } from "./lib/coverPick.mjs";
import { validShotAsk, shotMessages, parseShotReply } from "./lib/insightsShot.mjs";
import { validPackageAsk, packageMessages, parsePackageReply } from "./lib/postPackage.mjs";
import { validWatchAsk, watchMessages, parseWatchReply } from "./lib/watchVideo.mjs";
import { studioChat } from "./studioProxy.mjs";
import { asGeminiReply, keyFromFile, parseDeepseekConfig, toDeepseekRequest } from "./lib/deepseek.mjs";
import { spareVisionRequest } from "./lib/spareVision.mjs";
import { askStudioTwice } from "./lib/studioRetry.mjs";

const CONFIG_FILE = process.env.NOCAP_GEMINI_CONFIG ?? path.join(os.homedir(), ".config", "nocap-edit", "gemini.json");

const DEEPSEEK_CONFIG_FILE = process.env.NOCAP_DEEPSEEK_CONFIG ?? path.join(os.homedir(), ".config", "nocap-edit", "deepseek.json");

/** The stand-in, when it is set up and has a key. */
async function loadSpare() {
  try {
    const config = parseDeepseekConfig(await fsp.readFile(DEEPSEEK_CONFIG_FILE, "utf8"), os.homedir());
    if (!config) return null;
    const key = keyFromFile(await fsp.readFile(config.apiKeyFile, "utf8"));
    return key ? { key, model: config.model } : null;
  } catch {
    return null;
  }
}

async function loadConfig() {
  try {
    return parseGeminiConfig(await fsp.readFile(CONFIG_FILE, "utf8"), os.homedir());
  } catch {
    return null;
  }
}

/** A lighter model that answers when the usual one is too busy to. */
const SPARE_MODEL = "gemini-flash-lite-latest";

/** Gemini could not take the request just now (busy, over its limit, or silent): worth asking elsewhere. */
class Busy extends Error {}

/**
 * Sends one request to a model and returns Gemini's reply: the model in the config file unless
 * another is named.
 * @param {unknown} request
 * @param {{ model?: string, timeout?: number }} [opts]
 */
async function ask(request, opts = {}) {
  const config = await loadConfig();
  if (!config) throw new Error("Gemini is not set up on this Mac.");
  let key;
  try {
    key = (await fsp.readFile(config.apiKeyFile, "utf8")).trim();
  } catch {
    throw new Error("The Gemini key file could not be read.");
  }
  if (!key) throw new Error("The Gemini key file is empty.");
  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(opts.model ?? config.model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(opts.timeout ?? 45_000),
    });
  } catch {
    throw new Busy("Gemini did not answer. Check the internet connection.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const why = typeof body?.error?.message === "string" ? body.error.message.slice(0, 200) : `status ${res.status}`;
    const Kind = res.status === 429 || res.status >= 500 ? Busy : Error;
    throw new Kind(`Gemini refused the request: ${why}`);
  }
  return body;
}

/**
 * Sends a request to DeepSeek and returns its answer in the shape Gemini's takes.
 * @param {{ key: string, model: string }} spare
 * @param {unknown} request
 */
async function askDeepseek(spare, request) {
  let res;
  try {
    res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${spare.key}` },
      body: JSON.stringify(toDeepseekRequest(request, spare.model)),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    throw new Error("DeepSeek did not answer.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const why = typeof body?.error?.message === "string" ? body.error.message.slice(0, 200) : `status ${res.status}`;
    throw new Error(`DeepSeek refused the request: ${why}`);
  }
  return asGeminiReply(body);
}

/**
 * Asks Gemini; when it is too busy to answer, asks DeepSeek if that is set up, else the lighter
 * Gemini model when the caller allows it.
 * @param {unknown} request
 * @param {{ lighter?: boolean }} [opts]
 * @returns {Promise<{ reply: unknown, by: "Gemini" | "DeepSeek" }>}
 */
async function answer(request, opts = {}) {
  const spare = await loadSpare();
  try {
    // With somewhere else to go, a silent Gemini is given up on sooner.
    return { reply: await ask(request, { timeout: spare || opts.lighter ? 30_000 : 45_000 }), by: "Gemini" };
  } catch (e) {
    if (!(e instanceof Busy)) throw e;
    if (spare) {
      const reply = await askDeepseek(spare, request).catch((d) => {
        throw new Error(`${e.message} ${d.message}`);
      });
      return { reply, by: "DeepSeek" };
    }
    if (opts.lighter) return { reply: await ask(request, { model: SPARE_MODEL }), by: "Gemini" };
    throw e;
  }
}

/** @param {string} notes */
async function polish(notes) {
  const { reply, by } = await answer(captionRequest(notes));
  const caption = captionFromReply(reply);
  if (!caption) throw new Error(`${by} sent back no caption.`);
  return caption;
}

/** @param {string[]} frames base64 JPEGs of moments in the video */
async function pickCover(frames) {
  const { reply, by } = await answer(coverRequest(frames), { lighter: true });
  const pick = coverFromReply(reply, frames.length);
  if (!pick) throw new Error(`${by} did not pick a frame.`);
  return { ...pick, by };
}

/** @param {{ words: string, slot: string, frame: string, previous: string[] }} look */
async function styleText(look) {
  const spare = await loadSpare();
  if (!spare) throw new Error("DeepSeek is not set up on this Mac.");
  const style = styleFromReply(await askDeepseek(spare, styleRequest(look)));
  if (!style) throw new Error("DeepSeek's answer could not be used. Try again.");
  return style;
}

/**
 * A short name for each moment: the Mac Studio first, DeepSeek when it does not answer.
 * @param {string[]} texts what is said in each moment
 * @returns {Promise<{ titles: string[], by: "Mac Studio" | "DeepSeek" }>}
 */
async function titleClips(texts) {
  const [system, user] = titleMessages(texts);
  try {
    const content = await studioChat({ messages: [system, user], temperature: 0.6, max_tokens: 800 }, 60_000);
    const titles = titlesFromReply(content, texts.length);
    if (titles) return { titles, by: "Mac Studio" };
    console.error("[titles] the Mac Studio's answer could not be used");
  } catch (e) {
    console.error("[titles]", e instanceof Error ? e.message : e);
  }
  const spare = await loadSpare();
  if (!spare) throw new Error("The Mac Studio did not answer, and DeepSeek is not set up on this Mac.");
  const reply = await askDeepseek(spare, {
    systemInstruction: { parts: [{ text: system.content }] },
    contents: [{ parts: [{ text: user.content }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.6, maxOutputTokens: 800 },
  }).catch((e) => {
    throw new Error(`The Mac Studio did not answer. ${e.message}`);
  });
  const titles = titlesFromReply(/** @type {any} */ (reply)?.candidates?.[0]?.content?.parts?.[0]?.text, texts.length);
  if (!titles) throw new Error("DeepSeek's answer could not be used.");
  return { titles, by: "DeepSeek" };
}

/**
 * Asks the Mac Studio with stills; when it does not answer, asks DeepSeek with the same messages,
 * pictures included. Shared by the hook coach and the cover picker.
 * @param {unknown[]} messages
 * @param {{ temperature: number, maxTokens: number, parse: (content: unknown) => unknown, tag: string }} opts
 * @returns {Promise<{ ok: true, reply: unknown, by: "Mac Studio" | "DeepSeek" } | { ok: false, why: string }>}
 */
async function studioThenSpare(messages, { temperature, maxTokens, parse, tag }) {
  const ask = () => studioChat({ messages, temperature, max_tokens: maxTokens }, 120_000);
  const onError = (message, detail) => console.error(`[${tag}]`, detail || message);
  const result = await askStudioTwice(ask, parse, onError);
  if (result.reply !== null && result.reply !== undefined) return { ok: true, reply: result.reply, by: "Mac Studio" };
  const why = result.why;
  const spare = await loadSpare();
  if (!spare) return { ok: false, why };
  try {
    const reply = await askDeepseek(spare, spareVisionRequest(messages, temperature, maxTokens));
    const parsed = parse(/** @type {any} */ (reply)?.candidates?.[0]?.content?.parts?.[0]?.text);
    if (parsed) return { ok: true, reply: parsed, by: "DeepSeek" };
    console.error(`[${tag}]`, "DeepSeek's answer could not be read");
  } catch (e) {
    console.error(`[${tag}]`, e instanceof Error ? e.message : e);
  }
  return { ok: false, why: `${why} DeepSeek did not help.` };
}

/**
 * A hook coach that looks at stills of the video: the Mac Studio first, and only when it does not
 * answer are the same pictures and the video's words sent to DeepSeek's cloud, if it is set up.
 * @param {{ facts: string, measures: string, frames: { time: number, jpeg: string }[] }} ask
 * @returns {Promise<{ ok: true, reply: unknown, by: "Mac Studio" | "DeepSeek" } | { ok: false, why: string }>}
 */
async function coachHook(ask) {
  const result = await studioThenSpare(coachMessages(ask), {
    temperature: 0.3,
    maxTokens: 1400,
    parse: (content) => parseHookReply(content),
    tag: "coach",
  });
  if (!result.ok) return result;
  const reply = result.reply;
  if (reply && Array.isArray(reply.fixes) && reply.fixes.length > 0 && typeof ask.facts === "string" && ask.facts.trim()) {
    try {
      const checkResult = await studioThenSpare(fixCheckMessages(ask.facts, reply.fixes), {
        temperature: 0,
        maxTokens: 400,
        parse: (content) => parseFixCheck(content, reply.fixes.length),
        tag: "fixcheck",
      });
      if (checkResult.ok) {
        const { kept, dropped } = applyFixCheck(reply.fixes, checkResult.reply);
        return { ...result, reply: { ...reply, fixes: kept, dropped } };
      }
    } catch {
      // Fail open
    }
    return { ...result, reply: { ...reply, dropped: [] } };
  }
  return result;
}

/**
 * Picks the cover picture from stills of the video: the Mac Studio first, and only when it does
 * not answer are the same pictures and the video's words sent to DeepSeek's cloud, if it is set up.
 * @param {{ facts: string, frames: { time: number, jpeg: string }[] }} ask
 * @returns {Promise<{ ok: true, reply: unknown, by: "Mac Studio" | "DeepSeek" } | { ok: false, why: string }>}
 */
async function coverPick(ask) {
  return studioThenSpare(coverMessages(ask), {
    temperature: 0.2,
    maxTokens: 700,
    parse: (content) => parseCoverReply(content, ask.frames.length),
    tag: "coverpick",
  });
}

/**
 * Reads numbers from screenshots of Instagram Insights: the Mac Studio only, never any other service.
 * @param {{ jpegs: string[] }} ask
 * @returns {Promise<{ ok: true, reply: unknown, by: "Mac Studio" } | { ok: false, why: string }>}
 */
async function readInsights(ask) {
  let content;
  try {
    content = await studioChat({ messages: shotMessages(ask), temperature: 0, max_tokens: 400 }, 120_000);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    console.error("[insights]", msg);
    return { ok: false, why: msg.includes("not set up") ? "The Mac Studio is not set up." : "The Mac Studio did not answer." };
  }
  const reply = parseShotReply(content);
  if (!reply) return { ok: false, why: "The Mac Studio's answer could not be read." };
  return { ok: true, reply, by: "Mac Studio" };
}

/**
 * Writes a post package from text facts only: the Mac Studio first, DeepSeek when it does not answer.
 * @param {{ facts: string }} ask
 * @returns {Promise<{ ok: true, reply: unknown, by: "Mac Studio" | "DeepSeek" } | { ok: false, why: string }>}
 */
async function packagePost(ask) {
  try {
    const content = await studioChat({ messages: packageMessages(ask), temperature: 0.6, max_tokens: 700 }, 90_000);
    const reply = parsePackageReply(content);
    if (reply) return { ok: true, reply, by: "Mac Studio" };
    console.error("[package] the Mac Studio's answer could not be used");
  } catch (e) {
    console.error("[package]", e instanceof Error ? e.message : e);
  }
  const spare = await loadSpare();
  if (!spare) return { ok: false, why: "Neither the Mac Studio nor DeepSeek gave an answer." };
  const [system, user] = packageMessages(ask);
  const reply = await askDeepseek(spare, {
    systemInstruction: { parts: [{ text: system.content }] },
    contents: [{ parts: [{ text: user.content }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.6, maxOutputTokens: 700 },
  }).catch((e) => {
    console.error("[package]", e instanceof Error ? e.message : e);
    return null;
  });
  const parsed = parsePackageReply(/** @type {any} */ (reply)?.candidates?.[0]?.content?.parts?.[0]?.text);
  if (!parsed) return { ok: false, why: "Neither the Mac Studio nor DeepSeek gave an answer." };
  return { ok: true, reply: parsed, by: "DeepSeek" };
}

/**
 * A free-form chat about the short highlight video: the Mac Studio first, DeepSeek when it does not answer.
 * @param {{ facts: string, turns: { role: "you" | "ai", text: string }[], spare?: boolean, hint?: string }} ask
 * @returns {Promise<{ reply: string, by: "Mac Studio" | "DeepSeek" }>}
 */
async function reelChat(ask) {
  if (ask.spare !== true) {
    try {
      const content = await studioChat({ messages: chatMessages(ask), temperature: 0.7, max_tokens: 1200 }, 90_000);
      const reply = chatReply(content, isTikTokFacts(ask.facts));
      if (reply) return { reply, by: "Mac Studio" };
      console.error("[chat] the Mac Studio's answer could not be used");
    } catch (e) {
      console.error("[chat]", e instanceof Error ? e.message : e);
    }
  }
  const spare = await loadSpare();
  if (!spare) throw new Error("The Mac Studio did not answer, and DeepSeek is not set up on this Mac.");
  const reply = await askDeepseek(spare, spareRequest(chatMessages(ask))).catch((e) => {
    throw new Error(`The Mac Studio did not answer. ${e.message}`);
  });
  const text = chatReply(/** @type {any} */ (reply)?.candidates?.[0]?.content?.parts?.[0]?.text, isTikTokFacts(ask.facts));
  if (!text) throw new Error("DeepSeek's answer could not be used.");
  return { reply: text, by: "DeepSeek" };
}

/**
 * Opening lines for the trailer and the moment to start with: DeepSeek, or the Mac Studio when it cannot.
 * @param {{ text: string, seconds: number }[]} moments
 */
async function suggestHook(moments) {
  const [system, user] = hookMessages(moments);
  let why = "DeepSeek is not set up on this Mac.";
  const spare = await loadSpare();
  if (spare) {
    try {
      const reply = await askDeepseek(spare, {
        systemInstruction: { parts: [{ text: system.content }] },
        contents: [{ parts: [{ text: user.content }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.9, maxOutputTokens: 600 },
      });
      const hook = hookFromReply(/** @type {any} */ (reply)?.candidates?.[0]?.content?.parts?.[0]?.text, moments.length);
      if (hook) return { ...hook, by: "DeepSeek" };
      why = "DeepSeek's answer could not be used.";
    } catch (e) {
      why = e instanceof Error ? e.message : String(e);
    }
  }
  console.error("[hook]", why);
  try {
    const hook = hookFromReply(await studioChat({ messages: [system, user], temperature: 0.9, max_tokens: 600 }, 60_000), moments.length);
    if (hook) return { ...hook, by: "Mac Studio" };
  } catch (e) {
    console.error("[hook]", e instanceof Error ? e.message : e);
  }
  throw new Error(`${why} The Mac Studio did not answer either.`);
}

export function registerCaptionAi() {
  /** @param {string} channel @param {(...args: any[]) => unknown} fn */
  const handle = (channel, fn) =>
    ipcMain.handle(channel, (event, ...args) => {
      if (!event.senderFrame || !isAppUrl(event.senderFrame.url)) throw new Error("not allowed");
      return fn(...args);
    });
  // Available only once there is a key to use, so the button never appears just to fail.
  handle("caption:info", async () => {
    // "style" needs only DeepSeek; the rest need Gemini.
    const spare = !!(await loadSpare());
    const config = await loadConfig();
    if (!config) return { available: false, style: spare };
    const key = await fsp.readFile(config.apiKeyFile, "utf8").catch(() => "");
    return key.trim() ? { available: true, model: config.model, spare, style: spare } : { available: false, style: spare };
  });
  handle("caption:polish", (notes) => {
    if (typeof notes !== "string" || !notes.trim()) throw new Error("Write a few notes first.");
    return polish(notes.slice(0, 4000));
  });
  handle("caption:cover", (frames) => {
    if (!validCoverFrames(frames)) throw new Error("The video's frames could not be used.");
    return pickCover(/** @type {string[]} */ (frames));
  });
  handle("caption:titles", (texts) => {
    if (!validTitleAsk(texts)) throw new Error("The moments' words could not be used.");
    return titleClips(/** @type {string[]} */ (texts));
  });
  handle("caption:chat", (ask) => {
    if (!validChatAsk(ask)) throw new Error("That message could not be sent.");
    return reelChat(/** @type {{ facts: string, turns: { role: "you" | "ai", text: string }[], spare?: boolean, hint?: string }} */ (ask));
  });
  handle("caption:coach", (ask) => {
    if (!validCoachAsk(ask)) throw new Error("That could not be sent.");
    return coachHook(/** @type {{ facts: string, measures: string, frames: { time: number, jpeg: string }[] }} */ (ask));
  });
  handle("caption:watch", (ask) => {
    if (!validWatchAsk(ask)) throw new Error("That could not be sent.");
    return studioThenSpare(watchMessages(/** @type {any} */ (ask)), {
      temperature: 0.3,
      maxTokens: 400,
      parse: (content) => parseWatchReply(content),
      tag: "watch",
    });
  });
  handle("caption:coverpick", (ask) => {
    if (!validCoverAsk(ask)) throw new Error("That could not be sent.");
    return coverPick(/** @type {{ facts: string, frames: { time: number, jpeg: string }[] }} */ (ask));
  });
  handle("caption:insights", (ask) => {
    if (!validShotAsk(ask)) throw new Error("That could not be sent.");
    return readInsights(/** @type {{ jpegs: string[] }} */ (ask));
  });
  handle("caption:package", (ask) => {
    if (!validPackageAsk(ask)) throw new Error("That could not be sent.");
    return packagePost(/** @type {{ facts: string }} */ (ask));
  });
  handle("caption:hook", (moments) => {
    if (!validHookAsk(moments)) throw new Error("The moments' words could not be used.");
    return suggestHook(/** @type {{ text: string, seconds: number }[]} */ (moments));
  });
  handle("caption:style", (look) => {
    if (!validStyleAsk(look)) throw new Error("The words or the picture could not be used.");
    return styleText(/** @type {{ words: string, slot: string, frame: string, previous: string[] }} */ (look));
  });
}
