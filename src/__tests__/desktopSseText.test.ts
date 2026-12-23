import { describe, expect, it } from "vitest";
import { sseStep, readChatStream, shownSoFar } from "../../desktop/lib/sseText.mjs";

describe("sseStep", () => {
  it("handles two events in one chunk", () => {
    const chunk = 'data: {"choices":[{"delta":{"content":"Hello"}}]}\ndata: {"choices":[{"delta":{"content":" World"}}]}\n';
    const result = sseStep("", chunk);
    expect(result.added).toBe("Hello World");
    expect(result.carry).toBe("");
    expect(result.done).toBe(false);
  });

  it("handles an event split across two chunks through carry", () => {
    const chunk1 = 'data: {"choices":[{"delta":{"content":"Hel';
    const chunk2 = 'lo"}}]}\n';
    const step1 = sseStep("", chunk1);
    expect(step1.added).toBe("");
    expect(step1.carry).toBe(chunk1);
    const step2 = sseStep(step1.carry, chunk2);
    expect(step2.added).toBe("Hello");
    expect(step2.carry).toBe("");
  });

  it("handles [DONE]", () => {
    const result = sseStep("", "data: [DONE]\n");
    expect(result.done).toBe(true);
    expect(result.added).toBe("");
  });

  it("ignores reasoning_content", () => {
    const chunk = 'data: {"choices":[{"delta":{"reasoning_content":"think","content":"Hi"}}]}\n';
    const result = sseStep("", chunk);
    expect(result.added).toBe("Hi");
  });

  it("skips bad JSON and comment lines", () => {
    const chunk = ': comment\ndata: not json\ndata: {"choices":[{"delta":{"content":"ok"}}]}\n';
    const result = sseStep("", chunk);
    expect(result.added).toBe("ok");
  });

  it("handles \\r\\n line ends", () => {
    const chunk = 'data: {"choices":[{"delta":{"content":"Hi"}}]}\r\n';
    const result = sseStep("", chunk);
    expect(result.added).toBe("Hi");
  });
});

describe("readChatStream", () => {
  it("reads a stream with split bytes", async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"H"}}]}\n'));
        const eBytes = encoder.encode('data: {"choices":[{"delta":{"content":"é"}}]}\n');
        controller.enqueue(eBytes.slice(0, 40));
        controller.enqueue(eBytes.slice(40));
        controller.enqueue(encoder.encode("data: [DONE]\n"));
        controller.close();
      }
    });
    const res = { body: stream };
    const calls: string[] = [];
    const text = await readChatStream(res, (t) => calls.push(t));
    expect(text).toBe("Hé");
    expect(calls).toEqual(["H", "Hé"]);
  });

  it("returns empty string when body is null", async () => {
    const res = { body: null };
    const text = await readChatStream(res);
    expect(text).toBe("");
  });

  it("ignores onText that throws", async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Hi"}}]}\ndata: [DONE]\n'));
        controller.close();
      }
    });
    const res = { body: stream };
    const text = await readChatStream(res, () => {
      throw new Error("fail");
    });
    expect(text).toBe("Hi");
  });
});

describe("shownSoFar", () => {
  it("cuts at first ```", () => {
    expect(shownSoFar("I will cut it.\n```changes\n[{")).toBe("I will cut it.");
  });

  it("drops trailing backticks", () => {
    expect(shownSoFar("Sure.\n``")).toBe("Sure.");
  });

  it("leaves plain text unchanged", () => {
    expect(shownSoFar("plain text")).toBe("plain text");
  });

  it("returns empty for non-string", () => {
    expect(shownSoFar(undefined as unknown as string)).toBe("");
  });
});
