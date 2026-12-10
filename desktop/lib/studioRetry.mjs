/**
 * @typedef {unknown} Content
 * @typedef {unknown} Reply
 * @typedef {{ reply: Reply } | { reply: null, why: string }} Result
 */

/**
 * Calls `ask` up to twice.
 *
 * @param {() => Promise<Content>} ask
 * @param {(content: Content) => Reply | null | undefined} parse
 * @param {(message: string, detail: string) => void} onError
 * @returns {Promise<Result>}
 */
export async function askStudioTwice(ask, parse, onError) {
  let lastWhy = "";

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const content = await ask();
      const reply = parse(content);
      if (reply !== null && reply !== undefined) {
        return { reply };
      }
      lastWhy = "The Mac Studio's answer could not be read.";
      onError(lastWhy, "");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const name = err instanceof Error ? err.name : "";

      if (message.includes("not set up")) {
        lastWhy = "The Mac Studio is not set up.";
        onError(lastWhy, message);
        return { reply: null, why: lastWhy };
      }

      if (name === "TimeoutError" || name === "AbortError") {
        lastWhy = "The Mac Studio did not answer.";
        onError(lastWhy, message);
        return { reply: null, why: lastWhy };
      }

      lastWhy = "The Mac Studio did not answer.";
      onError(lastWhy, message);
    }
  }

  return { reply: null, why: lastWhy };
}
