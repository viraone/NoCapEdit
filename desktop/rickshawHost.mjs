// The rickshaw-ig-post button. The page hands over the flyer's JPEG bytes, and later the handles the user
// checked. Those are kept outside the repo; the page never names a file.
import { ipcMain } from "electron";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { isAppUrl } from "./lib/appUrl.mjs";
import { comicsFrom, handleFor, withConfirmed } from "./lib/comicBook.mjs";
import { askRickshaw } from "./rickshawAi.mjs";

const bookFile = () => process.env.NOCAP_COMICS_FILE ?? path.join(os.homedir(), ".config", "nocap-edit", "comics.json");

/** The saved list; [] before the first one, null when the file cannot be read. */
async function readBook() {
  try {
    return comicsFrom(await fsp.readFile(bookFile(), "utf8"));
  } catch (error) {
    return error?.code === "ENOENT" ? [] : null;
  }
}

async function read(data) {
  const jpeg = data instanceof Uint8Array && data.length <= 8_000_000 && data[0] === 0xff && data[1] === 0xd8;
  if (!jpeg) return { ok: false, reason: "That picture could not be sent." };
  const answer = await askRickshaw(Buffer.from(data).toString("base64"));
  if (!answer.ok) return answer;
  const book = (await readBook()) ?? [];
  return { ...answer, comics: answer.comics.map((c) => ({ ...c, handle: handleFor(book, c.name) })) };
}

async function save(comics) {
  const book = await readBook();
  if (!book) return { ok: false };
  const next = withConfirmed(book, comics, new Date().toLocaleDateString("en-CA"));
  await fsp.mkdir(path.dirname(bookFile()), { recursive: true });
  await fsp.writeFile(`${bookFile()}.tmp`, `${JSON.stringify({ comics: next }, null, 2)}\n`, { mode: 0o600 });
  await fsp.rename(`${bookFile()}.tmp`, bookFile());
  return { ok: true };
}

export function registerRickshaw() {
  const check = (event) => {
    const ours = !!event.senderFrame && event.senderFrame === event.sender.mainFrame && isAppUrl(event.senderFrame.url);
    if (!ours) throw new Error("Not allowed.");
  };
  ipcMain.handle("rickshaw:read", (event, data) => (check(event), read(data)));
  ipcMain.handle("rickshaw:save", (event, comics) => (check(event), save(comics)));
}
