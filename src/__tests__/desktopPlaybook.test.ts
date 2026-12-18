import { describe, expect, it } from "vitest";
import { DEFAULT_VALUES, MAX_PROSE, parsePlaybook, playbookNote, pointerFrom } from "../../desktop/lib/playbook.mjs";
import { viewerAsksNote } from "../../desktop/lib/viewerAsks.mjs";

const FULL_PAGE = `## 1. Rules that do not bend
Never open with "Instead of".

## 2. The shape of a reel
Hook, proof, payoff.

## 3b. Joins and sound (added Dec 17, tip, not proven)
Cut on the beat.

## 4. Extra
Not included.

<!-- app-values:start -->
| key | value |
|---|---|
| playbook_date | 2026-12-17 |
| hook_words_max | 8 |
| extra_banned_words | antimicrobial; germ-free |
| brand_spelling | Purrified Air |
| wrong_spellings | purified air |
| never_open_on | Instead of; My next recommendation; So this Purifier |
| ai_sections | 1; 2; 3b |
<!-- app-values:end -->
`;

describe("parsePlaybook", () => {
  it("loads the full example with sections 1, 2, 3b and not 4", () => {
    const r = parsePlaybook(FULL_PAGE);
    expect(r.status).toBe("loaded");
    expect(r.values.hookWordsMax).toBe(8);
    expect(r.values.extraBanned).toEqual(["antimicrobial", "germ-free"]);
    expect(r.values.brandSpelling).toBe("Purrified Air");
    expect(r.values.wrongSpellings).toEqual(["purified air"]);
    expect(r.values.neverOpenOn).toEqual(["instead of", "my next recommendation", "so this purifier"]);
    expect(r.stamp).toBe("Dec 17");
    expect(r.problems).toEqual([]);
    expect(r.prose).toContain("## 1.");
    expect(r.prose).toContain("## 2.");
    expect(r.prose).toContain("## 3b.");
    expect(r.prose).not.toContain("## 4.");
    expect(r.prose.indexOf("## 1.")).toBeLessThan(r.prose.indexOf("## 2."));
    expect(r.prose.indexOf("## 2.")).toBeLessThan(r.prose.indexOf("## 3b."));
  });

  it("returns partial with defaults when there is no values block", () => {
    const r = parsePlaybook("## 1. Rules\nSome text.\n");
    expect(r.status).toBe("partial");
    expect(r.values).toEqual(DEFAULT_VALUES);
    expect(r.problems).toContain("The playbook has no values block, so the built-in values are used.");
  });

  it("keeps the default for hook_words_max when the value is out of range or not a number", () => {
    const page20 = `## 1. Rules\nText.\n\n<!-- app-values:start -->\n| key | value |\n|---|---|\n| hook_words_max | 20 |\n<!-- app-values:end -->\n`;
    const r20 = parsePlaybook(page20);
    expect(r20.values.hookWordsMax).toBe(8);
    expect(r20.problems.some((p: string) => p.includes("hook_words_max must be a whole number from 3 to 12"))).toBe(true);

    const pageAbc = `## 1. Rules\nText.\n\n<!-- app-values:start -->\n| key | value |\n|---|---|\n| hook_words_max | abc |\n<!-- app-values:end -->\n`;
    const rAbc = parsePlaybook(pageAbc);
    expect(rAbc.values.hookWordsMax).toBe(8);
    expect(rAbc.problems.some((p: string) => p.includes("hook_words_max must be a whole number from 3 to 12"))).toBe(true);
  });

  it("ignores an unknown key with a problem", () => {
    const page = `## 1. Rules\nText.\n\n<!-- app-values:start -->\n| key | value |\n|---|---|\n| mystery_key | something |\n<!-- app-values:end -->\n`;
    const r = parsePlaybook(page);
    expect(r.problems.some((p: string) => p.includes("Ignored unknown key: mystery_key"))).toBe(true);
  });

  it("lower-cases and splits lists on semicolons, dropping empties", () => {
    const page = `## 1. Rules\nText.\n\n<!-- app-values:start -->\n| key | value |\n|---|---|\n| extra_banned_words |  ;  FOO ; bar ;  ; BAZ  |\n<!-- app-values:end -->\n`;
    const r = parsePlaybook(page);
    expect(r.values.extraBanned).toEqual(["foo", "bar", "baz"]);
  });

  it("returns an empty stamp with a problem for a bad date", () => {
    const page = `## 1. Rules\nText.\n\n<!-- app-values:start -->\n| key | value |\n|---|---|\n| playbook_date | not-a-date |\n<!-- app-values:end -->\n`;
    const r = parsePlaybook(page);
    expect(r.stamp).toBe("");
    expect(r.problems.some((p: string) => p.includes("playbook_date should look like 2026-12-17"))).toBe(true);
  });

  it("reports a missing section but keeps the others", () => {
    const page = `## 1. Rules\nText.\n\n## 2. Shape\nMore text.\n\n<!-- app-values:start -->\n| key | value |\n|---|---|\n| ai_sections | 1; 99; 2 |\n<!-- app-values:end -->\n`;
    const r = parsePlaybook(page);
    expect(r.problems.some((p: string) => p.includes("No section 99 in the playbook."))).toBe(true);
    expect(r.prose).toContain("## 1.");
    expect(r.prose).toContain("## 2.");
  });

  it("stops at the first section that would exceed MAX_PROSE", () => {
    const body1 = "x".repeat(5900);
    const body2 = "y".repeat(300);
    const page = `## 1. Rules\n${body1}\n\n## 2. Shape\n${body2}\n\n<!-- app-values:start -->\n| key | value |\n|---|---|\n| ai_sections | 1; 2 |\n<!-- app-values:end -->\n`;
    const r = parsePlaybook(page);
    expect(r.prose).toContain("## 1.");
    expect(r.prose).not.toContain("## 2.");
    expect(r.problems.some((p: string) => p.startsWith("Left out for length:"))).toBe(true);
    expect(r.prose.length).toBeLessThanOrEqual(MAX_PROSE);
  });

  it("returns empty status for an empty string and a non-string", () => {
    const rEmpty = parsePlaybook("");
    expect(rEmpty.status).toBe("empty");
    expect(rEmpty.problems).toEqual(["The playbook is empty."]);

    const rNull = parsePlaybook(null as unknown as string);
    expect(rNull.status).toBe("empty");
    expect(rNull.problems).toEqual(["The playbook is empty."]);
  });
});

describe("pointerFrom", () => {
  it("returns the path from good JSON", () => {
    expect(pointerFrom('{"file": "/path/to/page.md"}')).toBe("/path/to/page.md");
  });

  it("returns null for bad JSON", () => {
    expect(pointerFrom("not json")).toBeNull();
  });

  it("returns null when the file key is missing", () => {
    expect(pointerFrom('{"other": "value"}')).toBeNull();
  });

  it("returns null for a blank path", () => {
    expect(pointerFrom('{"file": "   "}')).toBeNull();
  });
});

describe("playbookNote", () => {
  it("builds a note from a playbook page with sections 1 and 3b", () => {
    const page = `## 1. Rules that do not bend
Never open with "Instead of".

## 3b. Joins and sound (added Dec 17, tip, not proven)
Cut on the beat.

<!-- app-values:start -->
| key | value |
|---|---|
| playbook_date | 2026-12-17 |
| hook_words_max | 9 |
| never_open_on | Instead of; Next |
| brand_spelling | Purrified Air |
| ai_sections | 1; 3b |
<!-- app-values:end -->
`;
    const state = { ...parsePlaybook(page), source: "playbook" };
    const note = playbookNote(state);
    expect(note.startsWith("\n\nTHE STORE'S PLAYBOOK of Dec 17.")).toBe(true);
    expect(note).toContain("## 1.");
    expect(note).toContain("## 3b.");
    expect(note).toContain("at most 9 words per line");
    expect(note.toLowerCase()).toContain("instead of; next");
    expect(note).toContain('"Purrified Air"');
  });

  it("returns empty string when source is built-in", () => {
    const state = { ...parsePlaybook("## 1. Rules\nText.\n"), source: "built-in" };
    expect(playbookNote(state)).toBe("");
  });

  it("returns empty string when source is playbook but prose is empty and values are default", () => {
    const state = { source: "playbook", prose: "", stamp: "", values: { ...DEFAULT_VALUES } };
    expect(playbookNote(state)).toBe("");
  });

  it("builds a note without a prose line when prose is empty but hookWordsMax differs", () => {
    const state = {
      source: "playbook",
      prose: "",
      stamp: "",
      values: { ...DEFAULT_VALUES, hookWordsMax: 10 },
    };
    const note = playbookNote(state);
    expect(note).not.toContain("\n\n\n");
    expect(note).toContain("at most 10 words");
  });

  it("returns empty string for null and {}", () => {
    expect(playbookNote(null)).toBe("");
    expect(playbookNote({})).toBe("");
  });

  it("parses private_names into privateNames, not values", () => {
    const page = `## 1. Rules\nText.\n\n<!-- app-values:start -->\n| key | value |\n|---|---|\n| private_names | Viradeth; Bob |\n<!-- app-values:end -->\n`;
    const r = parsePlaybook(page);
    expect(r.privateNames).toEqual(["viradeth", "bob"]);
    expect(r.problems).toEqual([]);
    expect(r.values).not.toHaveProperty("privateNames");
  });

  it("replaces private names in the prose with 'the owner'", () => {
    const page = `## 1. Rules\nAsk Viradeth first. bob owns it.\n\n<!-- app-values:start -->\n| key | value |\n|---|---|\n| private_names | Viradeth; Bob |\n| ai_sections | 1 |\n<!-- app-values:end -->\n`;
    const state = { ...parsePlaybook(page), source: "playbook" };
    const note = playbookNote(state);
    expect(note).toContain("Ask the owner first. the owner owns it.");
    expect(note.toLowerCase()).not.toContain("viradeth");
    expect(note.toLowerCase()).not.toContain("bob");
  });

  it("appends viewer asks note when viewerAsks are present", () => {
    const page = `## 1. Rules that do not bend
Never open with "Instead of".

## 3b. Joins and sound (added Dec 17, tip, not proven)
Cut on the beat.

<!-- app-values:start -->
| key | value |
|---|---|
| playbook_date | 2026-12-17 |
| hook_words_max | 9 |
| never_open_on | Instead of; Next |
| brand_spelling | Purrified Air |
| ai_sections | 1; 3b |
<!-- app-values:end -->
`;
    const state = { ...parsePlaybook(page), source: "playbook" };
    const base = playbookNote(state);
    expect(base).not.toBe("");

    const viewerAsks = [{ ask: "Is it loud?", words: ["loud"] }];
    expect(playbookNote({ ...state, viewerAsks })).toBe(base + viewerAsksNote(viewerAsks));
    expect(playbookNote({ ...state, viewerAsks: [] })).toBe(base);
  });
});
