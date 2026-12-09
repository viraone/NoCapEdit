// Pure helpers for the AI fix checker that double-checks the coach's suggested fixes against facts.
// No imports; the desktop shell wires these into the Studio chat call.

/**
 * @typedef {{ needed: boolean, why: string }} FixCheckEntry
 * @typedef {{ kept: string[], dropped: { fix: string, why: string }[] }} FixCheckResult
 */

const SYSTEM_CONTENT =
  "You double-check a video coach's suggested fixes against the facts about the video. " +
  "For each numbered fix decide whether applying it would really change the video. " +
  "A fix is NOT needed when the facts already show it is true, for example the words on screen at that time already say the same or nearly the same thing, the captions already exist, the sound is already fine, the cut was already made. " +
  "When the facts do not clearly show it, the fix IS needed. " +
  "Answer with JSON only: {\"checks\":[{\"n\":1,\"needed\":true,\"why\":\"<one short sentence quoting the fact>\"}, ...]} with one entry per fix in order.";

/**
 * Builds the chat messages for the fix check: a system message and a user message with the facts
 * and the numbered fixes. No picture is sent.
 * @param {string} facts
 * @param {string[]} fixes
 * @returns {{ role: string, content: string | unknown[] }[]}
 */
export function fixCheckMessages(facts, fixes) {
  const system = { role: "system", content: SYSTEM_CONTENT };
  const numbered = fixes.map((f, i) => `${i + 1}. ${f}`).join("\n");
  const userText = "Facts about the video:\n" + facts + "\n\nFixes to check:\n" + numbered;
  const content = [{ type: "text", text: userText }];
  return [system, { role: "user", content }];
}

/**
 * Cleans the model's reply text into an array of `count` check objects, or null when the reply
 * cannot be trusted. Accepts JSON with or without a ```json fence or surrounding text.
 * @param {unknown} content
 * @param {number} count
 * @returns {FixCheckEntry[] | null}
 */
export function parseFixCheck(content, count) {
  if (typeof content !== "string") return null;
  const first = content.indexOf("{");
  const last = content.lastIndexOf("}");
  if (first === -1 || last === -1 || last < first) return null;
  const slice = content.slice(first, last + 1);
  let obj;
  try {
    obj = JSON.parse(slice);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const o = /** @type {Record<string, unknown>} */ (obj);
  if (!Array.isArray(o.checks)) return null;

  const entries = new Map();
  for (const entry of o.checks) {
    if (!entry || typeof entry !== "object") continue;
    const e = /** @type {{ n?: unknown, needed?: unknown, why?: unknown }} */ (entry);
    if (typeof e.n !== "number" || !Number.isFinite(e.n)) continue;
    const n = Math.floor(e.n);
    if (n < 1 || n > count) continue;
    if (typeof e.needed !== "boolean") continue;
    let why = "";
    if (typeof e.why === "string") {
      why = e.why.trim().slice(0, 160);
    }
    entries.set(n, { needed: e.needed, why });
  }

  const result = [];
  for (let i = 1; i <= count; i++) {
    const entry = entries.get(i);
    if (!entry) return null;
    result.push(entry);
  }
  return result;
}

/**
 * Applies the check results to the fixes. Drops a fix only when its check has `needed === false`
 * AND a non-empty `why`. Returns null checks or length mismatch keeps everything.
 * @param {string[]} fixes
 * @param {FixCheckEntry[] | null} checks
 * @returns {FixCheckResult}
 */
export function applyFixCheck(fixes, checks) {
  if (checks === null || checks.length !== fixes.length) {
    return { kept: [...fixes], dropped: [] };
  }
  const kept = [];
  const dropped = [];
  for (let i = 0; i < fixes.length; i++) {
    const fix = fixes[i];
    const check = checks[i];
    if (check.needed === false && check.why.trim() !== "") {
      dropped.push({ fix, why: check.why });
    } else {
      kept.push(fix);
    }
  }
  return { kept, dropped };
}
