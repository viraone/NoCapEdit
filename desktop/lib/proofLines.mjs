/**
 * @typedef {{ start: number, end: number, text: string }} Line
 * @typedef {{ start: number, end: number, words: string }} ProofEntry
 */

/**
 * Builds the system and user messages for asking the model to pick proof lines.
 * @param {Line[]} lines
 * @returns {{ role: string, content: string }[]}
 */
export function proofMessages(lines) {
  const system =
    "You judge which lines of an interview about a litter box air purifier are Proof: the customer tells of something that ALREADY HAPPENED that shows it works (a smell gone, something they or someone noticed, a change they lived through, how long it has worked). Judge the meaning, not particular words. Not proof: a promise, an instruction, a description of the product or the home, a chore, a worry or a complaint even if it happens now, an interviewer's words or questions. A sentence may span several lines: give its first and last line number. Reply with JSON only: {\"proof\": [[first, last], ...]} with at most 3 entries, best first; {\"proof\": []} when none.";
  const user = lines.map((l, i) => `${i + 1}. ${l.text}`).join("\n");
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
 * Parses the model reply into proof entries.
 * @param {string | undefined} content
 * @param {Line[]} lines
 * @returns {ProofEntry[] | null}
 */
export function parseProofReply(content, lines) {
  const json = extractJson(content);
  if (!json) return null;
  let obj;
  try {
    obj = JSON.parse(json);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object") return null;
  const proof = obj.proof;
  if (!Array.isArray(proof)) return null;
  const result = [];
  for (const entry of proof) {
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
    if (first < 1 || last > lines.length) continue;
    if (last < first) continue;
    if (last - first + 1 > 8) continue;
    const texts = [];
    for (let i = first - 1; i <= last - 1; i++) {
      texts.push(lines[i].text);
    }
    result.push({
      start: lines[first - 1].start,
      end: lines[last - 1].end,
      words: texts.join(" ").trim(),
    });
    if (result.length >= 3) break;
  }
  return result;
}
