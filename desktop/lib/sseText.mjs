/**
 * @typedef {{ carry: string, added: string, done: boolean }} SseStepResult
 */

/**
 * One step of reading a stream. `carry` is the unfinished text left from the step before ("" at the start), `chunk` the new text.
 * @param {string} carry @param {string} chunk
 * @returns {SseStepResult}
 */
export function sseStep(carry, chunk) {
  const combined = carry + chunk;
  const lastNewline = combined.lastIndexOf("\n");
  let carryOut = "";
  let linesText = combined;
  if (lastNewline !== -1) {
    carryOut = combined.slice(lastNewline + 1);
    linesText = combined.slice(0, lastNewline);
  } else {
    carryOut = combined;
    linesText = "";
  }

  const lines = linesText.split("\n");
  let added = "";
  let done = false;

  for (const rawLine of lines) {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (line === "") {
      continue;
    }
    if (line.startsWith(":")) {
      continue;
    }
    if (line.startsWith("event:")) {
      continue;
    }
    if (line.startsWith("data:")) {
      const data = line.slice(5).trim();
      if (data === "[DONE]") {
        done = true;
        continue;
      }
      try {
        const json = JSON.parse(data);
        const content = json?.choices?.[0]?.delta?.content;
        if (typeof content === "string") {
          added += content;
        }
      } catch {
        // ignore bad JSON
      }
    }
  }

  return { carry: carryOut, added, done };
}

/**
 * Reads a whole streamed chat reply. `res.body` is a web ReadableStream of bytes (what fetch gives in Node 20).
 * Calls onText(textSoFar) each time more text has arrived, and returns the full text.
 * @param {{ body: ReadableStream<Uint8Array> | null }} res @param {(textSoFar: string) => void} [onText]
 * @returns {Promise<string>}
 */
export async function readChatStream(res, onText) {
  if (!res.body) {
    return "";
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let carry = "";
  let full = "";
  let done = false;

  while (!done) {
    const { value, done: streamDone } = await reader.read();
    if (streamDone) {
      break;
    }
    const chunk = decoder.decode(value, { stream: true });
    const step = sseStep(carry, chunk);
    carry = step.carry;
    if (step.added) {
      full += step.added;
      if (typeof onText === "function") {
        try {
          onText(full);
        } catch {
          // ignore
        }
      }
    }
    if (step.done) {
      done = true;
    }
  }

  return full;
}

/**
 * What may be shown to the user of a reply that is still being written.
 * @param {string} text @returns {string}
 */
export function shownSoFar(text) {
  if (typeof text !== "string") {
    return "";
  }
  const fenceIndex = text.indexOf("```");
  let result = fenceIndex !== -1 ? text.slice(0, fenceIndex) : text;
  result = result.replace(/`{1,2}$/, "");
  return result.trimEnd();
}
