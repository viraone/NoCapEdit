// The Post window's "Sign up list announcement": reads the sign-up sheet's CSV by its link and builds
// the caption. Which sheet comes from ~/.config/nocap-edit/lineup.json ({ "sheetId": "..." }), outside
// the repo: the repo is public and the sheet holds the comics' email addresses, which stay in here.
import { ipcMain, net } from "electron";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { isAppUrl } from "./lib/appUrl.mjs";
import { lineupCaption, lineupHandles, parseCsv } from "./lib/lineupList.mjs";

const configFile = () => process.env.NOCAP_LINEUP_CONFIG || path.join(os.homedir(), ".config", "nocap-edit", "lineup.json");
const no = (reason) => ({ ok: false, reason });

async function read(build = lineupCaption) {
  const sheetId = await fs.readFile(configFile(), "utf8").then((text) => String(JSON.parse(text).sheetId ?? "")).catch(() => "");
  if (!/^[A-Za-z0-9_-]{20,}$/.test(sheetId)) return no("No sign-up sheet is set up on this Mac.");
  try {
    const url = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=0`;
    const res = await net.fetch(url, { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(20_000) });
    if (!res.ok || !res.headers.get("content-type")?.includes("text/csv")) return no("The sheet could not be read. Check that anyone with the link can view it.");
    return build(parseCsv(await res.text()));
  } catch {
    return no("The sheet could not be reached. Check the internet and try again.");
  }
}

export function registerLineup() {
  const guarded = (build) => (event) => {
    const ours = !!event.senderFrame && event.senderFrame === event.sender.mainFrame && isAppUrl(event.senderFrame.url);
    if (!ours) throw new Error("Not allowed.");
    return read(build);
  };
  ipcMain.handle("lineup:caption", guarded(lineupCaption));
  // The Story window's Mentions box: only the Instagram names leave this file, never the emails.
  ipcMain.handle("lineup:handles", guarded(lineupHandles));
}
