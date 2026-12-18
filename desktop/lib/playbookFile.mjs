// Reads the user's TikTok playbook page for the app. Where it is comes from ~/.config/nocap-edit/playbook.json
// ({ "file": "/path/to/page.md" }), outside the repo: the repo is public and the page holds business details.
// Anything wrong (no pointer, no file, a bad line) falls back to the built-in rules and is named in `problems`.
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DEFAULT_VALUES, parsePlaybook, pointerFrom } from "./playbook.mjs";
import { parseViewerAsks } from "./viewerAsks.mjs";

const pointerFile = () => process.env.NOCAP_PLAYBOOK_CONFIG || path.join(os.homedir(), ".config", "nocap-edit", "playbook.json");
const MAX_BYTES = 200_000;
const builtIn = (status, problems = []) => ({
  status,
  source: "built-in",
  values: { ...DEFAULT_VALUES, extraBanned: [], wrongSpellings: [], neverOpenOn: [] },
  prose: "",
  stamp: "",
  problems,
  privateNames: [],
  viewerAsks: [],
});

/** status: "off" (no pointer file), "missing" (pointer set, page unreadable), else the parser's "loaded" | "partial" | "empty". */
export async function readPlaybook() {
  let pointer;
  try {
    pointer = pointerFrom(await fsp.readFile(pointerFile(), "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return builtIn("off");
    pointer = null;
  }
  if (!pointer) return builtIn("missing", ["Playbook not found, using built-in rules."]);
  try {
    const file = path.resolve(pointer);
    if ((await fsp.stat(file)).size > MAX_BYTES) return builtIn("missing", ["The playbook is too big to read, using built-in rules."]);
    const parsed = parsePlaybook(await fsp.readFile(file, "utf8"));
    const viewerAsks = await readViewerAsks(file);
    return { ...parsed, source: parsed.status === "empty" ? "built-in" : "playbook", viewerAsks };
  } catch {
    return builtIn("missing", ["Playbook not found, using built-in rules."]);
  }
}

async function readViewerAsks(playbookFile) {
  const viewerFile = path.join(path.dirname(playbookFile), "viewer-questions.md");
  try {
    if ((await fsp.stat(viewerFile)).size > MAX_BYTES) return [];
    const text = await fsp.readFile(viewerFile, "utf8");
    return parseViewerAsks(text).asks;
  } catch {
    return [];
  }
}
