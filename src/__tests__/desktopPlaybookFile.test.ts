import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readPlaybook } from "../../desktop/lib/playbookFile.mjs";

const PAGE = `## 1. Rules
Never open with "Instead of".

<!-- app-values:start -->
| key | value |
|---|---|
| hook_words_max | 9 |
| playbook_date | 2026-12-17 |
| ai_sections | 1 |
<!-- app-values:end -->
`;

let dir: string;
let savedEnv: string | undefined;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "playbook-"));
  savedEnv = process.env.NOCAP_PLAYBOOK_CONFIG;
});

afterEach(() => {
  if (savedEnv === undefined) delete process.env.NOCAP_PLAYBOOK_CONFIG;
  else process.env.NOCAP_PLAYBOOK_CONFIG = savedEnv;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("readPlaybook", () => {
  it("returns off when the pointer file does not exist", async () => {
    process.env.NOCAP_PLAYBOOK_CONFIG = path.join(dir, "missing.json");
    const r = await readPlaybook();
    expect(r.status).toBe("off");
    expect(r.source).toBe("built-in");
    expect(r.problems).toEqual([]);
  });

  it("returns missing when the pointer JSON is bad", async () => {
    const pointer = path.join(dir, "pointer.json");
    fs.writeFileSync(pointer, "not json");
    process.env.NOCAP_PLAYBOOK_CONFIG = pointer;
    const r = await readPlaybook();
    expect(r.status).toBe("missing");
    expect(r.problems).toEqual(["Playbook not found, using built-in rules."]);
  });

  it("returns missing when the page does not exist", async () => {
    const pointer = path.join(dir, "pointer.json");
    fs.writeFileSync(pointer, JSON.stringify({ file: path.join(dir, "nope.md") }));
    process.env.NOCAP_PLAYBOOK_CONFIG = pointer;
    const r = await readPlaybook();
    expect(r.status).toBe("missing");
    expect(r.problems).toEqual(["Playbook not found, using built-in rules."]);
  });

  it("loads a good page", async () => {
    const page = path.join(dir, "page.md");
    fs.writeFileSync(page, PAGE);
    const pointer = path.join(dir, "pointer.json");
    fs.writeFileSync(pointer, JSON.stringify({ file: page }));
    process.env.NOCAP_PLAYBOOK_CONFIG = pointer;
    const r = await readPlaybook();
    expect(r.status).toBe("loaded");
    expect(r.source).toBe("playbook");
    expect(r.values.hookWordsMax).toBe(9);
    expect(r.stamp).toBe("Dec 17");
    expect(r.prose).toContain("## 1.");
  });

  it("returns missing with a too-big problem for a huge page", async () => {
    const page = path.join(dir, "big.md");
    fs.writeFileSync(page, "x".repeat(250000));
    const pointer = path.join(dir, "pointer.json");
    fs.writeFileSync(pointer, JSON.stringify({ file: page }));
    process.env.NOCAP_PLAYBOOK_CONFIG = pointer;
    const r = await readPlaybook();
    expect(r.status).toBe("missing");
    expect(r.problems.some((p: string) => p.includes("too big"))).toBe(true);
  });

  it("returns empty with built-in source for a blank page", async () => {
    const page = path.join(dir, "blank.md");
    fs.writeFileSync(page, "   \n  ");
    const pointer = path.join(dir, "pointer.json");
    fs.writeFileSync(pointer, JSON.stringify({ file: page }));
    process.env.NOCAP_PLAYBOOK_CONFIG = pointer;
    const r = await readPlaybook();
    expect(r.status).toBe("empty");
    expect(r.source).toBe("built-in");
  });

  it("does not share the values object between calls", async () => {
    process.env.NOCAP_PLAYBOOK_CONFIG = path.join(dir, "missing.json");
    const first = await readPlaybook();
    (first.values.extraBanned as string[]).push("x");
    const second = await readPlaybook();
    expect(second.values.extraBanned).toEqual([]);
  });
});
