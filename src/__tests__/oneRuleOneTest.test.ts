import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";

const repoRoot = path.resolve(__dirname, "../..");

function walk(dir: string, files: string[]) {
  if (!fs.existsSync(dir)) {
    return;
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (entry.name === "node_modules") {
        continue;
      }
      walk(path.join(dir, entry.name), files);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name);
      if (ext === ".ts" || ext === ".tsx" || ext === ".mjs") {
        files.push(path.join(dir, entry.name));
      }
    }
  }
}

function collectFiles(): { rel: string; text: string }[] {
  const srcDir = path.join(repoRoot, "src");
  const desktopDir = path.join(repoRoot, "desktop");
  const all: string[] = [];
  walk(srcDir, all);
  walk(desktopDir, all);
  const result: { rel: string; text: string }[] = [];
  for (const abs of all) {
    const rel = path.relative(repoRoot, abs).split(path.sep).join("/");
    if (rel.startsWith("src/__tests__/")) {
      continue;
    }
    const text = fs.readFileSync(abs, "utf8");
    result.push({ rel, text });
  }
  return result;
}

const files = collectFiles();

function hasA(text: string): boolean {
  return text.includes("purrified|purifier") || text.includes("purifier|purified air");
}

function hasB(text: string): boolean {
  return text.includes("should (?:notice");
}

function hasC(text: string): boolean {
  const lines = text.split("\n");
  for (const line of lines) {
    if (line.includes("gets rid of") && line.includes("eliminate")) {
      return true;
    }
  }
  return false;
}

const allowedA = ["src/lib/coach/openingTests.ts", "desktop/lib/openingLine.mjs"];
const allowedB = ["src/lib/coach/promiseRule.ts", "desktop/lib/storyFind.mjs"];
const allowedC = ["src/lib/coach/openingTests.ts", "desktop/lib/openingLine.mjs"];

const filesWithA = files.filter((f) => hasA(f.text)).map((f) => f.rel);
const filesWithB = files.filter((f) => hasB(f.text)).map((f) => f.rel);
const filesWithC = files.filter((f) => hasC(f.text)).map((f) => f.rel);

describe("one rule one test", () => {
  it("the walk found files", () => {
    expect(files.length).toBeGreaterThan(50);
    for (const allowed of allowedA) {
      expect(filesWithA).toContain(allowed);
    }
    for (const allowed of allowedB) {
      expect(filesWithB).toContain(allowed);
    }
    for (const allowed of allowedC) {
      expect(filesWithC).toContain(allowed);
    }
  });

  it("Opening product test lives only in openingTests.ts and openingLine.mjs", () => {
    const offenders = filesWithA.filter((rel) => !allowedA.includes(rel));
    expect(offenders).toEqual([]);
  });

  it("promise test lives only in promiseRule.ts and storyFind.mjs", () => {
    const offenders = filesWithB.filter((rel) => !allowedB.includes(rel));
    expect(offenders).toEqual([]);
  });

  it("Opening works verbs live only in openingTests.ts and openingLine.mjs", () => {
    const offenders = filesWithC.filter((rel) => !allowedC.includes(rel));
    expect(offenders).toEqual([]);
  });
});
