// DeepSeek, for the desktop app only: "AI polish" for an Instagram caption, and picking a
// Highlight's cover from a few frames of the video (the frames are sent only when that switch is on).
// "Style it" asks DeepSeek for the look of the Story's words, with one frame of the video.
//
// A local config file, outside the project, says which file holds the key and which model to ask:
//   ~/.config/nocap-edit/deepseek.json
//   { "apiKeyFile": "~/path/to/key-or-env-file", "model": "deepseek-flash" }
// Without that file, or with no key in the key file, the button does not appear. The key is read here and never reaches the page.
//
// The Recap panel's moment names go to the Mac Studio (desktop/studioProxy.mjs) first, and to DeepSeek
// only when the Studio does not answer: what is sent is the transcript text of each moment.
// The trailer's hook (opening line and which moment to start with) goes to DeepSeek first, only when the
// user presses Suggest, and to the Studio when DeepSeek cannot answer.
import { app, ipcMain } from "electron";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { isAppUrl } from "./lib/appUrl.mjs";
import { coachEntry, appendCoachLog } from "./lib/coachLog.mjs";
import { captionRequest, captionFromReply } from "./lib/captionAi.mjs";
import { coverFromReply, coverRequest, validCoverFrames } from "./lib/coverAi.mjs";
import { styleFromReply, styleRequest, validStyleAsk } from "./lib/styleAi.mjs";
import { titleMessages, titlesFromReply, validTitleAsk } from "./lib/clipTitles.mjs";
import { keyWordsRequest, readKeyWords } from "./lib/keyWords.mjs";
import { CHAT_MAX_TOKENS, chatMessages, chatReply, spareRequest, validChatAsk } from "./lib/reelChat.mjs";
import { askWithoutPicture } from "./lib/chatPicture.mjs";
import { isTikTokFacts } from "./lib/tiktokCoach.mjs";
import { playbookNote } from "./lib/playbook.mjs";
import { readPlaybook } from "./lib/playbookFile.mjs";
import { hookFromReply, hookMessages, validHookAsk } from "./lib/hookAi.mjs";
import { validHookAsk as validCoachAsk, hookMessages as coachMessages, parseHookReply } from "./lib/hookCoach.mjs";
import { fixCheckMessages, parseFixCheck, applyFixCheck } from "./lib/fixCheck.mjs";
import { validCoverAsk, coverMessages, parseCoverReply } from "./lib/coverPick.mjs";
import { validShotAsk, shotMessages, parseShotReply } from "./lib/insightsShot.mjs";
import { validPackageAsk, packageMessages, parsePackageReply, TIKTOK_MAX_HASHTAGS } from "./lib/postPackage.mjs";
import { checkMessages, applyCheck, ownWordsProblems } from "./lib/postCheck.mjs";
import { validWatchAsk, watchMessages, parseWatchReply } from "./lib/watchVideo.mjs";
import { productMessages, parseProductBox } from "./lib/productBox.mjs";
import { validBestPartAsk } from "./lib/bestPart.mjs";
import { shotMessages as suggestShotMessages, parseShot, suggestMessages, parseSuggestions } from "./lib/reelSuggest.mjs";
import { piecesMessages, parsePiecesReply, markedClauses } from "./lib/pickPieces.mjs";
import { storyGaps, againMessages, betterPick } from "./lib/storyGaps.mjs";
import { hookMessages as hookPickMessages, parseHookReply as parseHookPick, applyHook, findSetup, setupMessages as hookSetupMessages, parseSetupReply as parseHookSetup, extendHook } from "./lib/hookPick.mjs";
import { openOnWorksLine, worksLine, nameLine, needsNameLine, resultOpening } from "./lib/openingLine.mjs";
import { offIds, withRulesOff } from "./lib/rulesOff.mjs";
import { ensureStory } from "./lib/storyAdd.mjs";
import { findStory, isPromise } from "./lib/storyFind.mjs";
import { storyAskMessages, parseStoryReply, parseClosest } from "./lib/storyAsk.mjs";
import { storyMissing } from "./lib/storyMissing.mjs";
import { PARTS, partMessages, parsePartReply } from "./lib/partLines.mjs";
import { studioChat, studioChatStream } from "./studioProxy.mjs";
import { readChatStream, shownSoFar } from "./lib/sseText.mjs";
import { asGeminiReply, keyFromFile, parseDeepseekConfig, toDeepseekRequest } from "./lib/deepseek.mjs";
import { spareVisionRequest } from "./lib/spareVision.mjs";
import { askStudioTwice } from "./lib/studioRetry.mjs";
import { missedMessages, parseMissed, validMissedAsk, MISSED_MAX_TOKENS } from "./lib/missedAsks.mjs";
import { validPartsAsk, partsMessages, trimMessages, parsePartsReply, PARTS_MAX_TOKENS } from "./lib/keepPartsAi.mjs";

const DEEPSEEK_CONFIG_FILE = process.env.NOCAP_DEEPSEEK_CONFIG ?? path.join(os.homedir(), ".config", "nocap-edit", "deepseek.json");

/** The DeepSeek setup, when it is set up and has a key. */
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
 * Sends a streaming request to DeepSeek and reads its answer as it arrives.
 * @param {{ key: string, model: string }} spare
 * @param {Record<string, unknown>} request
 * @param {(textSoFar: string) => void} onText
 * @returns {Promise<string>}
 */
async function askDeepseekStream(spare, request, onText) {
  let res;
  try {
    res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${spare.key}` },
      body: JSON.stringify({ ...toDeepseekRequest(/** @type {any} */ (request), spare.model), stream: true }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    throw new Error("DeepSeek did not answer.");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const why = typeof body?.error?.message === "string" ? body.error.message.slice(0, 200) : `status ${res.status}`;
    throw new Error(`DeepSeek refused the request: ${why}`);
  }
  try {
    return await readChatStream(res, onText);
  } catch {
    throw new Error("DeepSeek did not answer.");
  }
}

/**
 * Asks DeepSeek.
 * @param {unknown} request
 * @returns {Promise<{ reply: unknown, by: "DeepSeek" }>}
 */
async function answer(request) {
  const spare = await loadSpare();
  if (!spare) throw new Error("DeepSeek is not set up on this Mac.");
  const reply = await askDeepseek(spare, request).catch((d) => {
    throw new Error(`DeepSeek failed: ${d.message}`);
  });
  return { reply, by: "DeepSeek" };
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
 * A keyword for each caption: the Mac Studio first, DeepSeek when it does not answer.
 * @param {string[]} texts the caption strings
 * @returns {Promise<{ words: ({text: string, index: number} | null)[], by: "Mac Studio" | "DeepSeek" }>}
 */
async function keyWords(texts) {
  const [system, user] = keyWordsRequest(texts);
  try {
    const content = await studioChat({ messages: [system, user], temperature: 0.6, max_tokens: 6000 }, 60_000);
    const words = readKeyWords(content, texts);
    if (words.some((w) => w !== null)) return { words, by: "Mac Studio" };
    console.error("[keywords] the Mac Studio's answer could not be used");
  } catch (e) {
    console.error("[keywords]", e instanceof Error ? e.message : e);
  }
  const spare = await loadSpare();
  if (!spare) throw new Error("The Mac Studio did not answer, and DeepSeek is not set up on this Mac.");
  const reply = await askDeepseek(spare, {
    systemInstruction: { parts: [{ text: system.content }] },
    contents: [{ parts: [{ text: user.content }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.6, maxOutputTokens: 6000 },
  }).catch((e) => {
    throw new Error(`The Mac Studio did not answer. ${e.message}`);
  });
  const words = readKeyWords(/** @type {any} */ (reply)?.candidates?.[0]?.content?.parts?.[0]?.text, texts);
  if (!words.some((w) => w !== null)) throw new Error("DeepSeek's answer could not be used.");
  return { words, by: "DeepSeek" };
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

async function judgeParts(lines, off = []) {
  const out = {};
  let any = false;
  for (const part of PARTS) {
    const asked = await studioThenSpare(withRulesOff(partMessages(lines, part, off), off), {
      temperature: 0.1,
      maxTokens: 150,
      parse: (c) => parsePartReply(c, lines),
      tag: "parts",
    });
    if (asked.ok) {
      out[part] = asked.reply;
      any = true;
    }
  }
  if (any) return { ok: true, reply: out };
  return { ok: false };
}

/**
 * Asks the model which piece is the hook and labels it. Any failure leaves the result as it was.
 * @param {{ ok: boolean, reply?: { pieces: any[] } }} result
 * @param {any} a
 * @param {any[]} marked
 */
async function withHook(result, a, marked) {
  try {
    if (!result.ok) return result;
    // A whole sentence that names the product and says it works always opens, even when she is only talking.
    const clauses = marked?.length ? marked : markedClauses(a.lines, a.noOpen, a.extraBanned);
    if (worksLine(clauses)) {
      return { ...result, reply: ensureStory(openOnWorksLine(result.reply, clauses, a.max), clauses, a.max) };
    }
    if (result.reply.pieces.length < 3) return result;
    const count = result.reply.pieces.length;
    const asked = await studioThenSpare(hookPickMessages(result.reply.pieces, typeof a.about === "string" ? a.about : ""), {
      temperature: 0.2, maxTokens: 40, parse: (content) => ({ n: parseHookPick(content, count) }), tag: "hook",
    });
    if (!asked.ok || !asked.reply.n) return result;
    const reply = applyHook(result.reply, asked.reply.n, marked);
    if (reply === result.reply) return result;
    console.error("[bestpart] hook: piece", asked.reply.n);
    a.notes?.push(`hook: piece ${asked.reply.n}`);
    let final = reply;
    const setup = findSetup(reply, asked.reply.n, marked);
    if (setup) {
      const hookText = reply.pieces[asked.reply.n - 1].words;
      const heard = await studioThenSpare(hookSetupMessages(setup.text, hookText), {
        temperature: 0.1,
        maxTokens: 20,
        parse: (content) => ({ yes: parseHookSetup(content) }),
        tag: "hooksetup",
      });
      if (heard.ok && heard.reply.yes) {
        final = extendHook(reply, asked.reply.n, setup);
        console.error("[bestpart] hook starts on its setup line");
        a.notes?.push("hook starts on its setup line");
      }
    }
    return { ...result, reply: final };
  } catch (e) {
    a.notes?.push(`hook step failed: ${e instanceof Error ? e.message : String(e)}`);
    return result;
  }
}

/**
 * Makes sure the pick has How it works (Why), Proof and Ending whenever the video has a line for them: the keyword finder first, then ONE question to the model for the sections still missing. Any failure leaves the pick as it was.
 * @param {{ ok: boolean, reply?: { pieces: any[] } }} result
 * @param {any} a
 * @param {any[]} marked
 */
async function completeStory(result, a, marked) {
  try {
    if (!result.ok) return result;
    const clauses = marked?.length ? marked : markedClauses(a.lines, a.noOpen, a.extraBanned);
    let reply = result.reply;
    // A promise ("you should notice...") is never Proof, also when the model labelled it so: the piece stays, unlabelled,
    // and Proof is then looked for like any other missing part.
    if (reply.pieces.some((p) => p.label === "Proof" && isPromise(p.words))) {
      reply = { ...reply, pieces: reply.pieces.map((p) => (p.label === "Proof" && isPromise(p.words) ? { ...p, label: undefined } : p)) };
      a.notes?.push("proof: a promise lost its Proof label");
    }
    const first = reply.pieces.find((p) => p.label === "Hook") || reply.pieces[0];
    // The model's opening is left alone when it has either thing the pick card's rule asks for (it names the
    // product, or it says it works). Only an opening with neither is replaced, by the best the video's lines give:
    // lines that name the product AND say it works (one line, or two said one after the other), else a line that
    // says it works, and only then a line that just names the product. Before 2026-12-20 a hook that said
    // "it works" was thrown away for a product description, because this step used a narrower product test.
    const opens = first?.words || "";
    if (first && !worksLine(clauses) && needsNameLine(opens) && !(a.rulesOff || []).includes("opening")) {
      const better = resultOpening(clauses);
      const line = better ? better.line : nameLine(clauses);
      const note = !better
        ? "opening: a line that names the product"
        : better.kind === "result"
          ? "opening: a line that says it works"
          : better.kind === "pair"
            ? "opening: two lines that name the product and say it works"
            : "opening: a line that names the product and says it works";
      if (line) {
        reply = openOnWorksLine(reply, clauses, a.max, line);
        console.error(`[bestpart] ${note}`);
        a.notes?.push(note);
      }
    }
    const pieces = reply.pieces;
    const opening = pieces.find((p) => p.label === "Hook") || pieces[0];
    const found = findStory(clauses, opening);
    const have = new Set(pieces.map((p) => p.label));
    const missing = ["Why", "Proof", "Ending"].filter((name) => !found[name] && !have.has(name));
    let fill = {};
    let askFailed = false;
    let closest = {};
    const q = missing.length ? storyAskMessages(clauses, pieces, missing) : null;
    if (q) {
      const asked = await studioThenSpare(q.messages, {
        temperature: 0.1,
        maxTokens: 250,
        parse: (content) => {
          closest = parseClosest(content, q.candidates, missing);
          return parseStoryReply(content, q.candidates, missing);
        },
        tag: "story",
      });
      if (asked.ok) fill = asked.reply;
      else askFailed = true;
      console.error("[bestpart] story: missing", missing.join(", "), "->", Object.keys(fill).join(", ") || "nothing");
      a.notes?.push(`story: missing ${missing.join(", ")} -> ${Object.keys(fill).join(", ") || "nothing"}`);
    }
    const full = ensureStory(reply, clauses, a.max, fill);
    const missingList = storyMissing({ pieces: full.pieces, found, fill, askFailed });
    const withClosest = missingList.map((entry) => {
      const c = closest[entry.name];
      return c ? { ...entry, closest: c } : entry;
    });
    const finalReply = { ...full, missing: withClosest };
    try {
      const asked = await judgeParts(a.lines, a.rulesOff || []);
      if (asked.ok) {
        finalReply.partLines = asked.reply;
        const o = asked.reply.Opening?.length ?? "-";
        const w = asked.reply["How it works"]?.length ?? "-";
        const p = asked.reply.Proof?.length ?? "-";
        const e = asked.reply.Ending?.length ?? "-";
        a.notes?.push(`part lines: opening ${o}, works ${w}, proof ${p}, ending ${e}`);
      } else {
        a.notes?.push("part lines: no answer");
      }
    } catch {
      a.notes?.push("part lines: no answer");
    }
    return { ...result, reply: finalReply };
  } catch (e) {
    a.notes?.push(`section step failed: ${e instanceof Error ? e.message : String(e)}`);
    return result;
  }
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
  const maxTags = isTikTokFacts(ask.facts) ? TIKTOK_MAX_HASHTAGS : 8;
  try {
    const content = await studioChat({ messages: packageMessages(ask), temperature: 0.6, max_tokens: 700 }, 90_000);
    const reply = parsePackageReply(content, maxTags);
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
  const parsed = parsePackageReply(/** @type {any} */ (reply)?.candidates?.[0]?.content?.parts?.[0]?.text, maxTags);
  if (!parsed) return { ok: false, why: "Neither the Mac Studio nor DeepSeek gave an answer." };
  return { ok: true, reply: parsed, by: "DeepSeek" };
}

/**
 * Checks a post package: the Mac Studio first, DeepSeek when it does not answer or the check fails.
 * @param {{ facts: string, voice?: { speaker: "me" | "review", brand?: string }, seen?: string }} ask
 * @param {unknown} reply
 * @returns {Promise<{ reply: unknown, changes: {field: string, was: string, why: string}[], warnings: string[] } | null>}
 */
async function checkPost(ask, reply) {
  const oneLook = async (r) => {
    try {
      const messages = checkMessages(ask, r);
      try {
        const content = await studioChat({ messages, temperature: 0.1, max_tokens: 1600 }, 90_000);
        const checked = applyCheck(content, ask, r);
        if (checked) return checked;
        console.error("[check] the Mac Studio's answer could not be used");
      } catch (e) {
        console.error("[check]", e instanceof Error ? e.message : e);
      }
      const spare = await loadSpare();
      if (!spare) return null;
      const [system, user] = messages;
      const dsReply = await askDeepseek(spare, {
        systemInstruction: { parts: [{ text: system.content }] },
        contents: [{ parts: [{ text: user.content }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.1, maxOutputTokens: 1600 },
      }).catch((e) => {
        console.error("[check]", e instanceof Error ? e.message : e);
        return null;
      });
      const text = /** @type {any} */ (dsReply)?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) return null;
      return applyCheck(text, ask, r);
    } catch {
      return null;
    }
  };

  const first = await oneLook(reply);
  if (!first) return null;
  if (ownWordsProblems(first.reply, ask.voice).length > 0) {
    const second = await oneLook(first.reply);
    if (second) {
      return {
        reply: second.reply,
        // One note per field, holding the words as the writer first had them.
        changes: [...first.changes, ...second.changes.filter((c) => !first.changes.some((f) => f.field === c.field))],
        warnings: second.warnings
      };
    }
  }
  return first;
}

/**
 * A free-form chat about the short highlight video. Since 2026-12-21 (the owner's choice) DeepSeek answers
 * first and the Mac Studio is the backup. A pasted picture goes only to the Mac Studio (the user's own
 * computer), never to DeepSeek, so a message with a picture still asks the Mac Studio first.
 * @param {{ facts: string, turns: { role: "you" | "ai", text: string }[], spare?: boolean, hint?: string, picture?: string }} ask
 * @param {(textSoFar: string) => void} [onText]
 * @returns {Promise<{ reply: string, by: "Mac Studio" | "DeepSeek" }>}
 */
async function reelChat(ask, onText) {
  const soFar = onText ? (/** @type {string} */ text) => onText(shownSoFar(text)) : null;
  const tiktok = isTikTokFacts(ask.facts);
  /** @returns {Promise<{ reply: string, by: "Mac Studio" | "DeepSeek" }>} */
  const fromStudio = async () => {
    const content = soFar
      ? await studioChatStream({ messages: chatMessages(ask), temperature: 0.7, max_tokens: CHAT_MAX_TOKENS }, 90_000, soFar)
      : await studioChat({ messages: chatMessages(ask), temperature: 0.7, max_tokens: CHAT_MAX_TOKENS }, 90_000);
    const reply = chatReply(content, tiktok);
    if (!reply) throw new Error("The Mac Studio's answer could not be used.");
    return { reply, by: "Mac Studio" };
  };
  /** @returns {Promise<{ reply: string, by: "Mac Studio" | "DeepSeek" }>} */
  const fromDeepseek = async () => {
    const spare = await loadSpare();
    if (!spare) throw new Error("DeepSeek is not set up on this Mac.");
    const request = spareRequest(chatMessages(askWithoutPicture(ask)));
    const written = soFar
      ? await askDeepseekStream(spare, request, soFar)
      : (await askDeepseek(spare, request))?.candidates?.[0]?.content?.parts?.[0]?.text;
    const text = chatReply(/** @type {any} */ (written), tiktok);
    if (!text) throw new Error("DeepSeek's answer could not be used.");
    const unseen = ask.picture ? "(DeepSeek answered this one. Your picture is never sent to it, so it was not looked at.)\n\n" : "";
    return { reply: `${unseen}${text}`, by: "DeepSeek" };
  };
  const studioFirst = (ask.engine === "studio" || Boolean(ask.picture)) && ask.spare !== true;
  const [first, second] = studioFirst ? [fromStudio, fromDeepseek] : [fromDeepseek, fromStudio];
  try {
    return await first();
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    console.error("[chat]", why);
    return await second().catch((e2) => {
      throw new Error(`${why} ${e2 instanceof Error ? e2.message : e2}`);
    });
  }
}

/**
 * What did the plan leave out: DeepSeek first, Mac Studio when it cannot.
 * @param {{ message: string, steps: string[], refused?: string[] }} ask
 * @returns {Promise<{ items: { asked: string, why: string }[], by: "Mac Studio" | "DeepSeek" }>}
 */
async function missedAsks(ask) {
  const messages = missedMessages(ask.message, ask.steps, ask.refused);
  const fromDeepseek = async () => {
    const spare = await loadSpare();
    if (!spare) throw new Error("DeepSeek is not set up on this Mac.");
    const request = { ...spareRequest(messages), generationConfig: { temperature: 0.2, maxOutputTokens: MISSED_MAX_TOKENS } };
    const written = (await askDeepseek(spare, request))?.candidates?.[0]?.content?.parts?.[0]?.text;
    const items = parseMissed(written);
    if (!items) throw new Error("DeepSeek's list could not be read.");
    return { items, by: "DeepSeek" };
  };
  const fromStudio = async () => {
    const content = await studioChat({ messages, temperature: 0.2, max_tokens: MISSED_MAX_TOKENS }, 60_000);
    const items = parseMissed(content);
    if (!items) throw new Error("The list could not be read.");
    return { items, by: "Mac Studio" };
  };
  const [first, second] = ask.engine === "studio" ? [fromStudio, fromDeepseek] : [fromDeepseek, fromStudio];
  try {
    return await first();
  } catch {
    return await second();
  }
}

/**
 * Which sentences hold each part: DeepSeek first, Mac Studio when it cannot.
 * @param {any} ask
 * @returns {Promise<{ picks: any[], none: number[], by: "Mac Studio" | "DeepSeek" }>}
 */
async function partsPick(ask) {
  const messages = ask.again ? trimMessages(ask) : partsMessages(ask);
  const fromDeepseek = async () => {
    const spare = await loadSpare();
    if (!spare) throw new Error("DeepSeek is not set up on this Mac.");
    const request = { ...spareRequest(messages), generationConfig: { temperature: 0.2, maxOutputTokens: PARTS_MAX_TOKENS } };
    const written = (await askDeepseek(spare, request))?.candidates?.[0]?.content?.parts?.[0]?.text;
    const found = parsePartsReply(written, ask.parts.length, ask.sentences.length);
    if (!found) throw new Error("DeepSeek's answer could not be read.");
    return { picks: found.picks, none: found.none, by: "DeepSeek" };
  };
  const fromStudio = async () => {
    const content = await studioChat({ messages, temperature: 0.2, max_tokens: PARTS_MAX_TOKENS }, 60_000);
    const found = parsePartsReply(content, ask.parts.length, ask.sentences.length);
    if (!found) throw new Error("The parts could not be read.");
    return { picks: found.picks, none: found.none, by: "Mac Studio" };
  };
  const [first, second] = ask.engine === "studio" ? [fromStudio, fromDeepseek] : [fromDeepseek, fromStudio];
  try {
    return await first();
  } catch {
    return await second();
  }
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

/** A TikTok ask with the user's playbook added to its facts (the page: ~/.config/nocap-edit/playbook.json); any other ask is returned as it came. */
async function withPlaybook(ask) {
  if (!isTikTokFacts(ask?.facts)) return ask;
  const note = playbookNote(await readPlaybook());
  return note ? { ...ask, facts: ask.facts + note } : ask;
}

/** The same playbook text added to the system message of an opening-pick style prompt (TikTok reel flows only). */
function withPlaybookMessages(messages, pb) {
  const note = playbookNote(pb);
  if (!note || !messages.length || messages[0].role !== "system") return messages;
  return [{ ...messages[0], content: messages[0].content + note }, ...messages.slice(1)];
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
    const spare = await loadSpare();
    if (!spare) return { available: false, style: false };
    return { available: true, model: spare.model, spare: true, style: true };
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
  handle("caption:keywords", (texts) => {
    if (!Array.isArray(texts) || texts.length < 1 || texts.length > 300 || !texts.every((t) => typeof t === "string")) {
      throw new Error("The captions could not be used.");
    }
    return keyWords(/** @type {string[]} */ (texts));
  });
  // The reply is also sent to the page while it is written, under the id the page gave this ask.
  ipcMain.handle("caption:chat", async (event, ask, progressId) => {
    if (!event.senderFrame || !isAppUrl(event.senderFrame.url)) throw new Error("not allowed");
    if (!validChatAsk(ask)) throw new Error("That message could not be sent.");
    const page = event.sender;
    const onText =
      typeof progressId === "string" && progressId.length > 0 && progressId.length <= 60
        ? (/** @type {string} */ text) => {
            if (!page.isDestroyed()) page.send("caption:chatProgress", { id: progressId, text });
          }
        : undefined;
    return reelChat(await withPlaybook(/** @type {{ facts: string, turns: { role: "you" | "ai", text: string }[], spare?: boolean, hint?: string }} */ (ask)), onText);
  });
  ipcMain.handle("caption:missed", async (event, ask) => {
    if (!event.senderFrame || !isAppUrl(event.senderFrame.url)) throw new Error("not allowed");
    if (!validMissedAsk(ask)) throw new Error("That list could not be made.");
    return missedAsks(ask);
  });
  ipcMain.handle("caption:parts", async (event, ask) => {
    if (!event.senderFrame || !isAppUrl(event.senderFrame.url)) throw new Error("not allowed");
    if (!validPartsAsk(ask)) throw new Error("Those parts could not be looked for.");
    return partsPick(ask);
  });
  handle("caption:coach", async (ask) => {
    if (!validCoachAsk(ask)) throw new Error("That could not be sent.");
    return coachHook(await withPlaybook(/** @type {{ facts: string, measures: string, frames: { time: number, jpeg: string }[] }} */ (ask)));
  });
  handle("caption:watch", (ask) => {
    if (!validWatchAsk(ask)) throw new Error("That could not be sent.");
    return studioThenSpare(watchMessages(/** @type {any} */ (ask)), {
      temperature: 0.3,
      maxTokens: 1500,
      parse: (content) => parseWatchReply(content, /** @type {any} */ (ask).frames.map((/** @type {any} */ f) => f.time)),
      tag: "watch",
    });
  });
  handle("caption:shotlook", async (arg) => {
    const jpeg = /** @type {any} */ (arg)?.jpeg;
    if (typeof jpeg !== "string" || jpeg.length > 2000000) {
      return { ok: false, why: "That could not be sent." };
    }
    let content;
    try {
      content = await studioChat({ messages: suggestShotMessages(jpeg), temperature: 0, max_tokens: 120 }, 120_000);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      console.error("[shotlook]", msg);
      return { ok: false, why: msg.includes("not set up") ? "The Mac Studio is not set up." : "The Mac Studio did not answer." };
    }
    const reply = parseShot(content);
    return reply ? { ok: true, reply } : { ok: false, why: "The Mac Studio could not read that picture." };
  });
  handle("caption:suggest", async (arg) => {
    const reel = /** @type {any} */ (arg)?.reel;
    const shots = /** @type {any} */ (arg)?.shots;
    if (!Array.isArray(reel) || !Array.isArray(shots) || reel.length > 20 || shots.length > 60) {
      return { ok: false, why: "That could not be sent." };
    }
    const cleanReel = reel.map((item) => ({ ...item, text: String(item?.text ?? "").slice(0, 400) }));
    const cleanShots = shots.map((item) => ({ ...item, text: String(item?.text ?? "").slice(0, 400), what: String(item?.what ?? "").slice(0, 400) }));
    return studioThenSpare(withPlaybookMessages(suggestMessages({ reel: cleanReel, shots: cleanShots }), await readPlaybook()), {
      temperature: 0.3,
      maxTokens: 900,
      parse: (content) => parseSuggestions(content, cleanShots.length, cleanReel.length),
      tag: "suggest",
    });
  });
  handle("caption:product", (ask) => {
    const frame = /** @type {any} */ (ask)?.frame;
    const look = /** @type {any} */ (ask)?.look;
    if (!frame || typeof frame.time !== "number" || typeof frame.jpeg !== "string" || !frame.jpeg.startsWith("data:image/")) {
      throw new Error("That could not be sent.");
    }
    if (look !== undefined && (typeof look !== "string" || look.length > 300)) throw new Error("That could not be sent.");
    return studioThenSpare(productMessages(frame, look), { temperature: 0, maxTokens: 150, parse: parseProductBox, tag: "product" });
  });
  const pickBestPart = async (ask, seen) => {
    if (!validBestPartAsk(ask)) throw new Error("That could not be sent.");
    const pb = await readPlaybook();
    const off = offIds(ask.rulesOff);
    // noOpen and extraBanned are filled here, never taken from the page.
    const a = /** @type {any} */ ({ ...ask, noOpen: pb.values.neverOpenOn, extraBanned: pb.values.extraBanned });
    a.rulesOff = off;
    a.notes = []; seen.a = a;
    if (off.length > 0) {
      a.notes.push(`rules off: ${off.join(", ")}`);
    }
    const messages = withRulesOff(withPlaybookMessages(piecesMessages(a), pb), off);
    const how = { temperature: 0.3, maxTokens: 300, parse: (/** @type {string} */ content) => parsePiecesReply(content, a), tag: "bestpart" };
    const first = await studioThenSpare(messages, how);
    if (!first.ok) return first;
    seen.first = first.reply;
    const marked = markedClauses(a.lines, a.noOpen, a.extraBanned);
    if (!a.scenes?.length) {
      a.notes.push(a.max <= 15 ? "cat clip: no sections" : "no picture notes: sections from the words only");
      // No picture notes. The sections come from the words alone; a cat clip (15 s or less) has none.
      if (a.max <= 15) return first;
      return completeStory(worksLine(marked) ? await withHook(first, a, marked) : first, a, marked);
    }
    // The pictures: when the pick opens on a still product or leaves the filter out, ask once more.
    const gaps = storyGaps(first.reply.pieces, marked, a.scenes);
    if (gaps.length === 0) return completeStory(await withHook(first, a, marked), a, marked);
    console.error("[bestpart] asking again:", gaps.map((g) => g.id).join(", "));
    a.notes.push(`asked again: ${gaps.map((g) => g.id).join(", ")}`);
    for (let i = 0; i < 2; i++) {
      const again = await studioThenSpare(againMessages(messages, gaps, first.reply.pieces, marked), how);
      if (again.ok && betterPick(first.reply, again.reply, marked, a.scenes)) return completeStory(await withHook(again, a, marked), a, marked);
    }
    return completeStory(await withHook(first, a, marked), a, marked);
  };
  handle("caption:bestpart", async (ask) => {
    const seen = { notes: [], a: undefined, first: undefined };
    const result = await pickBestPart(ask, seen);
    const a = /** @type {any} */ (seen.a);
    await appendCoachLog(path.join(app.getPath("userData"), "coach.log"), coachEntry({ at: Date.now(), pictures: a.scenes?.length ?? 0, min: a.min, max: a.max, lines: a.lines.length, notes: a.notes, first: seen.first, result: result.ok ? result.reply : { why: result.why } }));
    // The steps taken go back with the pick, so the chat can say why a piece was chosen.
    if (result.ok && Array.isArray(a?.notes)) return { ...result, reply: { ...result.reply, notes: a.notes.slice(0, 20).map((n) => String(n).slice(0, 200)) } };
    return result;
  });
  handle("caption:partlines", async (ask) => {
    const lines = /** @type {any} */ (ask)?.lines;
    if (!Array.isArray(lines) || lines.length === 0 || lines.length > 2000) {
      return { ok: false, why: "That could not be sent." };
    }
    const offArg = /** @type {any} */ (ask)?.off;
    const off = Array.isArray(offArg) ? offArg : [];
    const result = await judgeParts(lines, off);
    if (result.ok) return { ok: true, reply: result.reply };
    return { ok: false, why: "noModel" };
  });
  handle("caption:coverpick", async (ask) => {
    if (!validCoverAsk(ask)) throw new Error("That could not be sent.");
    return coverPick(await withPlaybook(/** @type {{ facts: string, frames: { time: number, jpeg: string }[] }} */ (ask)));
  });
  handle("caption:insights", (ask) => {
    if (!validShotAsk(ask)) throw new Error("That could not be sent.");
    return readInsights(/** @type {{ jpegs: string[] }} */ (ask));
  });
  handle("caption:package", async (ask) => {
    if (!validPackageAsk(ask)) throw new Error("That could not be sent.");
    const result = await packagePost(await withPlaybook(/** @type {{ facts: string }} */ (ask)));
    if (!result.ok || !ask.voice) return result;
    const checked = await checkPost(/** @type {any} */ (ask), result.reply);
    if (checked) {
      return { ok: true, by: result.by, reply: checked.reply, check: { ran: true, changes: checked.changes, warnings: checked.warnings } };
    }
    return { ...result, check: { ran: false, changes: [], warnings: [] } };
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
