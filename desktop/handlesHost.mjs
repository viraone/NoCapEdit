// Instagram handles for "Tag people" (the `handles` list in desktop/preload.cjs). The open mic app is asked
// for names and handles with the secret from ~/.config/nocap-edit/handles.json, which is outside the repo
// and never reaches the page. Everyone seen is remembered in the data folder, outside the repo too.
import { app, ipcMain } from "electron";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { isAppUrl } from "./lib/appUrl.mjs";
import { handlesSettings, peopleFrom, remembering } from "./lib/handles.mjs";

const settingsFile = () => process.env.NOCAP_HANDLES_CONFIG ?? path.join(os.homedir(), ".config", "nocap-edit", "handles.json");
const rememberFile = () => path.join(app.getPath("userData"), "instagram-handles.json");
const FRESH_FOR = 5 * 60_000;

/** @type {{ at: number, answer: object } | null} */
let last = null;

async function remembered() {
  try {
    return peopleFrom(JSON.parse(await fsp.readFile(rememberFile(), "utf8")));
  } catch {
    return [];
  }
}

async function list() {
  const settings = handlesSettings(await fsp.readFile(settingsFile(), "utf8").catch(() => ""));
  if (!settings) return { setUp: false, people: [], problem: "" };
  if (last && Date.now() - last.at < FRESH_FOR) return last.answer;
  const before = await remembered();
  try {
    // No redirects: the secret goes to the address in the settings file and nowhere else.
    const response = await fetch(settings.url, { headers: { "x-handles-key": settings.key }, redirect: "error", signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`answered ${response.status}`);
    const text = await response.text();
    if (text.length > 1_000_000) throw new Error("answer too large");
    const people = remembering(peopleFrom(JSON.parse(text).people), before);
    await fsp.writeFile(rememberFile(), JSON.stringify(people), { mode: 0o600 });
    last = { at: Date.now(), answer: { setUp: true, people, problem: "" } };
    return last.answer;
  } catch (error) {
    console.error("[handles]", error instanceof Error ? error.message : error);
    return { setUp: true, people: before, problem: "The open mic list could not be reached. Showing handles seen before." };
  }
}

export function registerHandles() {
  ipcMain.handle("handles:list", (event) => {
    const ours = !!event.senderFrame && event.senderFrame === event.sender.mainFrame && isAppUrl(event.senderFrame.url);
    if (!ours) throw new Error("Not allowed.");
    return list();
  });
}
