import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_PROBLEMS,
  clearProblems,
  hideSecrets,
  problemCount,
  problemReport,
  readProblems,
  recordProblem,
  subscribeProblems,
} from "@/lib/errors/problemLog";

function makeLocalStorage(): Map<string, string> {
  const store = new Map<string, string>();
  return store;
}

function stubLocalStorage(store: Map<string, string>, setItemThrows = false): void {
  const fake = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (setItemThrows) {
        throw new Error("storage full");
      }
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
  vi.stubGlobal("localStorage", fake);
}

describe("problemLog", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = makeLocalStorage();
    stubLocalStorage(store);
    clearProblems();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("records and reads problems", () => {
    recordProblem("test", "something happened", { code: 42 });
    const problems = readProblems();
    expect(problems).toHaveLength(1);
    expect(problems[0].what).toBe("test");
    expect(problems[0].message).toBe("something happened");
    expect(problems[0].details.code).toBe("42");
    expect(typeof problems[0].at).toBe("number");
  });

  it("caps at MAX_PROBLEMS entries, dropping oldest", () => {
    for (let i = 0; i < MAX_PROBLEMS + 5; i++) {
      recordProblem(`event-${i}`, `message ${i}`);
    }
    const problems = readProblems();
    expect(problems).toHaveLength(MAX_PROBLEMS);
    // oldest dropped, so first should be event-5
    expect(problems[0].what).toBe(`event-${5}`);
    expect(problems[problems.length - 1].what).toBe(`event-${MAX_PROBLEMS + 4}`);
  });

  it("hides Google keys", () => {
    const key = "AIza" + "x".repeat(30);
    const text = `Error with key ${key} failed`;
    const result = hideSecrets(text);
    expect(result).toContain("[hidden]");
    expect(result).not.toContain(key);
  });

  it("hides sk- keys", () => {
    const key = "sk-" + "y".repeat(20);
    const text = `Auth failed with ${key}`;
    const result = hideSecrets(text);
    expect(result).toContain("[hidden]");
    expect(result).not.toContain(key);
  });

  it("hides Bearer tokens", () => {
    const text = "Authorization: Bearer abc123def456";
    const result = hideSecrets(text);
    expect(result).toContain("Bearer [hidden]");
    expect(result).not.toContain("abc123def456");
  });

  it("hides URL query secrets", () => {
    const text = "https://example.com?api_key=secret123&other=ok";
    const result = hideSecrets(text);
    expect(result).toContain("api_key=[hidden]");
    expect(result).not.toContain("secret123");
    expect(result).toContain("other=ok");
  });

  it("leaves plain sentences unchanged", () => {
    const text = "Google Gemini answered with an error (503).";
    expect(hideSecrets(text)).toBe(text);
  });

  it("problemReport returns newest first and empty report", () => {
    const nowSpy = vi.spyOn(Date, "now");
    nowSpy.mockReturnValueOnce(1000);
    recordProblem("first", "first message");
    nowSpy.mockReturnValueOnce(2000);
    recordProblem("second", "second message");
    const problems = readProblems();
    const report = problemReport(problems, "About this issue");
    const lines = report.split("\n");
    expect(lines[0]).toBe("NoCap Edit error log");
    expect(lines[1]).toBe("About this issue");
    expect(lines[2]).toBe("");
    // newest first: second should appear before first
    const secondIdx = lines.findIndex((l) => l.includes("second"));
    const firstIdx = lines.findIndex((l) => l.includes("first"));
    expect(secondIdx).toBeLessThan(firstIdx);

    const emptyReport = problemReport([], "Nothing");
    expect(emptyReport).toContain("No problems recorded.");
    nowSpy.mockRestore();
  });

  it("subscribe and unsubscribe", () => {
    let calls = 0;
    const unsub = subscribeProblems(() => {
      calls++;
    });
    recordProblem("a", "b");
    expect(calls).toBe(1);
    clearProblems();
    expect(calls).toBe(2);
    unsub();
    recordProblem("c", "d");
    expect(calls).toBe(2);
  });

  it("setItem throwing does not throw and record is still readable", () => {
    // Replace stub with one that throws on setItem
    const throwingStore = makeLocalStorage();
    stubLocalStorage(throwingStore, true);
    clearProblems();
    expect(() => recordProblem("test", "message")).not.toThrow();
    const problems = readProblems();
    expect(problems).toHaveLength(1);
    expect(problems[0].what).toBe("test");
  });

  it("problemCount reflects current count", () => {
    expect(problemCount()).toBe(0);
    recordProblem("x", "y");
    expect(problemCount()).toBe(1);
    clearProblems();
    expect(problemCount()).toBe(0);
  });
});
