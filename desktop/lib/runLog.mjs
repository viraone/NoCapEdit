export const LOG_MAX = 200_000;

/**
 * @typedef {object} RunStep
 * @property {number} at
 * @property {string} label
 */

/**
 * @typedef {object} Run
 * @property {"story" | "post" | "rehearsal"} kind
 * @property {string} id
 * @property {string} name
 * @property {number} startedAt
 * @property {number} endedAt
 * @property {RunStep[]} steps
 * @property {boolean} ok
 * @property {string} why
 * @property {string[]} details
 */

/**
 * Collapse any run of whitespace (including newlines) into a single space so a value can never
 * start a new line.
 * @param {string} s
 * @returns {string}
 */
const oneLine = (s) => String(s).replace(/\s+/g, " ");

/**
 * Format a local-time timestamp as YYYY-MM-DD HH:MM:SS (whole seconds, rounded down).
 * @param {number} ms
 * @returns {string}
 */
const stamp = (ms) => {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

/**
 * Write the text of one scheduled phone run as a log entry. Times are local; whole seconds,
 * rounded down. The result always ends in one newline.
 * @param {Run} run
 * @returns {string}
 */
export function runText(run) {
  const lines = [];
  const status = run.ok ? "done" : "NOT done";
  lines.push(`=== ${stamp(run.startedAt)} ${run.kind} "${oneLine(run.name)}" (${run.id}): ${status}`);
  for (const step of run.steps) {
    const offset = Math.floor((step.at - run.startedAt) / 1000);
    lines.push(`  +${offset}s ${oneLine(step.label)}`);
  }
  const duration = Math.floor((run.endedAt - run.startedAt) / 1000);
  lines.push(`  ended after ${duration}s`);
  if (run.why) lines.push(`  why: ${oneLine(run.why)}`);
  for (const detail of run.details) {
    lines.push(`  - ${oneLine(detail)}`);
  }
  return lines.join("\n") + "\n";
}

/**
 * Append an entry to a log. If the result is longer than max characters, whole oldest entries are
 * dropped from the front until it fits. An entry starts at a line beginning with "=== ". The newest
 * entry (the one just added) is always kept whole, even when it alone is longer than max.
 * @param {string} log
 * @param {string} entry
 * @param {number} [max]
 * @returns {string}
 */
export function addToLog(log, entry, max = LOG_MAX) {
  const combined = log + entry;
  if (combined.length <= max) return combined;
  const marker = "\n=== ";
  let cut = 0;
  while (true) {
    const idx = combined.indexOf(marker, cut);
    if (idx === -1) break;
    const candidate = combined.slice(idx + 1);
    if (candidate.length <= max) return candidate;
    cut = idx + 1;
  }
  return entry;
}
