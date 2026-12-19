import { sentenceLines } from "./bestPart.mjs";

/**
 * @typedef {{ start: number, end: number, text: string }} Line
 * @typedef {{ start: number, end: number, words: string }} PartEntry
 */

export const PARTS = ["Opening", "How it works", "Proof", "Ending"];

const JOB = {
  "Opening": "It must name the product (purifier, filter or Purified Air) and say it works or is good (in an unboxing video, naming the product is enough). If no sentence does that, then you must give the customer's own sentence saying the smell was a problem (or that it does not smell now). Never a greeting, an introduction of people, or a sentence announcing what the video is about such as 'today I'm doing an update on' or 'my next recommendation is' (an unboxing video is the only exception).",
  "How it works": "It must tell the viewer what the purifier itself is, has or does (a fan, a filter, carbon, what it removes), or how to set it up or where to put it. Not: how many cats or litter boxes there are, who uses it, merely that it is used, the smell problem, or that it works.",
  "Proof": "It must tell of something that already happened that shows the purifier works: a smell gone, something someone noticed, a change they lived through, time in use. Not: a promise, an instruction, what the product is, a chore or worry, pets not minding the noise, life before the product, or another product such as the litter.",
  "Ending": "It must be the speaker's verdict on the purifier or a recommendation of it (in an unboxing video, what to expect once it is plugged in). Not a downside, an introduction, a goodbye or an offer of a link.",
};

const REPLY = 'Reply with JSON only: {"lines": [[first,last]]} — the first and last sentence number, usually the same; never more than 3 sentences in one pick; at most 5, best first; {"lines": []} when none.';

/**
 * Builds the system and user messages for asking the model to sort lines into ad parts.
 * @param {Line[]} lines
 * @param {string} part
 * @param {string[]} off
 * @returns {{ role: string, content: string }[]}
 */
export function partMessages(lines, part, off = []) {
  const sentences = sentenceLines(lines);
  const forbidInterviewer = !off.includes("interviewer");
  const base = `You judge the sentences of a video about a litter box air purifier. Which numbered sentences can serve as the ${part} of a short ad? Judge the meaning, not particular words.`;
  const interviewerRule = " Never pick an interviewer's sentences: someone introducing the people or asking what they think.";
  const rest = " Most sentences do not qualify, and an empty list is a correct answer.";
  const system =
    base +
    (forbidInterviewer ? interviewerRule : "") +
    rest +
    " " +
    JOB[part] +
    " " +
    REPLY;
  const user = sentences.map((l, i) => `${i + 1}. ${l.text}`).join("\n");
  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

function extractJson(content) {
  if (!content || typeof content !== "string") return null;
  const first = content.indexOf("{");
  const last = content.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) return null;
  return content.slice(first, last + 1);
}

/**
 * Parses the model reply into part entries.
 * @param {string | undefined} content
 * @param {Line[]} lines
 * @returns {PartEntry[] | null}
 */
export function parsePartReply(content, lines) {
  const sentences = sentenceLines(lines);
  const json = extractJson(content);
  if (!json) return null;
  let obj;
  try {
    obj = JSON.parse(json);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object") return null;

  const arr = obj.lines;
  if (!Array.isArray(arr)) return null;

  const result = [];
  for (const entry of arr) {
    let first;
    let last;
    if (Array.isArray(entry)) {
      first = entry[0];
      last = entry[1];
    } else {
      first = entry;
      last = entry;
    }
    if (typeof first !== "number" || !Number.isInteger(first)) continue;
    if (typeof last !== "number" || !Number.isInteger(last)) continue;
    if (first < 1 || last > sentences.length) continue;
    if (last < first) continue;
    if (last - first + 1 > 8) continue;
    const texts = [];
    for (let i = first - 1; i <= last - 1; i++) {
      texts.push(sentences[i].text);
    }
    result.push({
      start: sentences[first - 1].start,
      end: sentences[last - 1].end,
      words: texts.join(" ").trim(),
    });
    if (result.length >= 5) break;
  }

  return result;
}
