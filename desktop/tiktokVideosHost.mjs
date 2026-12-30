// Public TikTok account videos mirror for the desktop app (`tiktok/` in userData).
// Reads ~/.config/nocap-edit/tiktok.json, uses /opt/homebrew/bin/yt-dlp cleanly with argument
// arrays (no shell, no cookies, no login), saves covers and H.264 MP4s locally, and serves
// them back under app://nocap/tiktok-media/ with cross-origin isolation headers.
import { app, BrowserWindow, ipcMain } from "electron";
import { execFile } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { promisify } from "node:util";
import { isAppUrl, isolationHeaders } from "./lib/appUrl.mjs";
import {
  DEFAULT_FFMPEG_BIN_DIR,
  DEFAULT_YTDLP_BIN,
  TIKTOK_MEDIA_PREFIX,
  applyPublicList,
  downloadArgs,
  isVideoId,
  itemsForAccount,
  parseAccountConfig,
  parseByteRange,
  parsePlaylistResult,
  parseTiktokMediaPath,
  playlistArgs,
  toVisibleItems,
  ytDlpMissingMessage,
  draftFileName,
} from "./lib/tiktokVideos.mjs";

const execFileAsync = promisify(execFile);

const configFile = () => process.env.NOCAP_TIKTOK_CONFIG ?? path.join(os.homedir(), ".config", "nocap-edit", "tiktok.json");
const ytdlpBin = () => process.env.NOCAP_YTDLP_BIN ?? DEFAULT_YTDLP_BIN;
const ffmpegDir = () => process.env.NOCAP_FFMPEG_BIN_DIR ?? DEFAULT_FFMPEG_BIN_DIR;

const tiktokDir = () => path.join(app.getPath("userData"), "tiktok");
const videosDir = () => path.join(tiktokDir(), "videos");
const coversDir = () => path.join(tiktokDir(), "covers");
const indexFile = () => path.join(tiktokDir(), "index.json");
const draftDir = () => process.env.NOCAP_TIKTOK_DRAFT_DIR ?? path.join(app.getPath("desktop"), "TIK-TOK", "Gemini_Draft");

/** @param {Electron.IpcMainInvokeEvent} event */
function assertOurs(event) {
  const ours = !!event.senderFrame && event.senderFrame === event.sender.mainFrame && isAppUrl(event.senderFrame.url);
  if (!ours) throw new Error("Not allowed.");
}

async function readConfig() {
  try {
    return parseAccountConfig(await fsp.readFile(configFile(), "utf8"));
  } catch {
    return null;
  }
}

async function hasExecutable(file) {
  try {
    await fsp.access(file, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** @returns {Promise<{ account: string | null, updatedAt: number | null, items: Array<Record<string, unknown>> }>} */
async function readStoredIndex() {
  try {
    const parsed = JSON.parse(await fsp.readFile(indexFile(), "utf8"));
    return {
      account: typeof parsed?.account === "string" ? parsed.account : null,
      updatedAt: typeof parsed?.updatedAt === "number" ? parsed.updatedAt : null,
      items: Array.isArray(parsed?.items) ? parsed.items : [],
    };
  } catch {
    return { account: null, updatedAt: null, items: [] };
  }
}

/** @param {string} dir @param {string} ext */
async function existingIds(dir, ext) {
  const ids = new Set();
  try {
    const names = await fsp.readdir(dir);
    for (const name of names) {
      if (!name.endsWith(ext) || name.startsWith("tmp-")) continue;
      const stem = name.slice(0, -ext.length);
      if (!isVideoId(stem)) continue;
      try {
        const st = await fsp.stat(path.join(dir, name));
        if (st.isFile() && st.size > 0) ids.add(stem);
      } catch {
        // ignore unreadable entries
      }
    }
  } catch {
    // directory may not exist yet
  }
  return ids;
}

/** @param {{ account: string, updatedAt: number, items: Array<Record<string, unknown>> }} payload */
async function writeStoredIndex(payload) {
  await fsp.mkdir(tiktokDir(), { recursive: true });
  const tmp = path.join(tiktokDir(), `.index.${process.pid}.${Date.now()}.tmp`);
  await fsp.writeFile(tmp, JSON.stringify(payload, null, 2), "utf8");
  await fsp.rename(tmp, indexFile());
}

async function cleanTempFiles(dir, prefix) {
  try {
    for (const name of await fsp.readdir(dir)) {
      if (name.startsWith(prefix)) await fsp.unlink(path.join(dir, name)).catch(() => {});
    }
  } catch {
    // ignore
  }
}

/** @param {string} bin @param {string} id @param {string} videoUrl */
async function downloadVideo(bin, id, videoUrl) {
  await fsp.mkdir(videosDir(), { recursive: true });
  const dest = path.join(videosDir(), `${id}.mp4`);
  const tmpPrefix = `tmp-${id}.`;
  await cleanTempFiles(videosDir(), tmpPrefix);

  const args = downloadArgs(path.join(videosDir(), `tmp-${id}.%(ext)s`), videoUrl, ffmpegDir());

  try {
    await execFileAsync(bin, args, { maxBuffer: 4 * 1024 * 1024, timeout: 120_000 });
    const tmpMp4 = path.join(videosDir(), `tmp-${id}.mp4`);
    const st = await fsp.stat(tmpMp4).catch(() => null);
    if (!st || !st.isFile() || st.size <= 0) {
      throw new Error("Downloaded video file is empty.");
    }
    await fsp.rename(tmpMp4, dest);
  } finally {
    await cleanTempFiles(videosDir(), tmpPrefix);
  }
}

/** @param {string} id @param {string | null} coverUrl */
async function saveCoverImage(id, coverUrl) {
  await fsp.mkdir(coversDir(), { recursive: true });
  const dest = path.join(coversDir(), `${id}.jpg`);
  const tmpPath = path.join(coversDir(), `tmp-${id}.img`);
  const ffmpeg = path.join(ffmpegDir(), "ffmpeg");

  try {
    if (coverUrl) {
      const res = await fetch(coverUrl, { signal: AbortSignal.timeout(15_000) });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 16) {
          // JPEG files start with FF D8 FF; rename directly without spawning ffmpeg.
          if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
            await fsp.writeFile(tmpPath, buf);
            await fsp.rename(tmpPath, dest);
            return true;
          }
          if (await hasExecutable(ffmpeg)) {
            await fsp.writeFile(tmpPath, buf);
            await execFileAsync(ffmpeg, ["-y", "-i", tmpPath, "-frames:v", "1", "-q:v", "3", dest], { timeout: 20_000 });
            const st = await fsp.stat(dest).catch(() => null);
            if (st && st.size > 0) return true;
          }
        }
      }
    }
  } catch {
    // fallback below
  } finally {
    await fsp.unlink(tmpPath).catch(() => {});
  }

  // Fallback: extract a still frame from the downloaded video if present.
  const videoFile = path.join(videosDir(), `${id}.mp4`);
  if ((await hasExecutable(ffmpeg)) && fs.existsSync(videoFile)) {
    for (const seek of ["0.5", "0"]) {
      try {
        await execFileAsync(ffmpeg, ["-y", "-ss", seek, "-i", videoFile, "-frames:v", "1", "-q:v", "3", dest], { timeout: 20_000 });
        const st = await fsp.stat(dest).catch(() => null);
        if (st && st.size > 0) return true;
      } catch {
        // try next seek point
      }
    }
  }
  return false;
}

/** @param {string} id @returns {Promise<{ ok: boolean, error: string | null, file: string | null }>} */
async function saveToDrafts(id) {
  try {
    if (!isVideoId(id)) return { ok: false, error: "Unknown video.", file: null };
    const cfg = await readConfig();
    const stored = await readStoredIndex();
    const item = cfg && itemsForAccount(stored, cfg.account).find((it) => it.id === id);
    if (!item) return { ok: false, error: "Unknown video.", file: null };
    const source = path.join(videosDir(), `${id}.mp4`);
    const st = await fsp.stat(source).catch(() => null);
    if (!st || !st.isFile() || st.size <= 0) {
      if (refreshInFlight) return { ok: false, error: "Videos are still saving. Try again in a moment.", file: null };
      const bin = ytdlpBin();
      if (!(await hasExecutable(bin))) return { ok: false, error: ytDlpMissingMessage(bin), file: null };
      await downloadVideo(bin, id, item.url);
    }
    const name = draftFileName(item);
    await fsp.mkdir(draftDir(), { recursive: true });
    await fsp.copyFile(source, path.join(draftDir(), name));
    return { ok: true, error: null, file: name };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return { ok: false, error: detail.split("\n")[0], file: null };
  }
}

/** @type {Promise<Record<string, unknown>> | null} */
let refreshInFlight = null;
/** @type {{ stage: string, current?: number, total?: number, id?: string } | null} */
let refreshProgress = null;

/** @param {{ stage: string, current?: number, total?: number, id?: string }} progress */
function emitProgress(progress) {
  refreshProgress = progress;
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && isAppUrl(win.webContents.getURL())) {
      win.webContents.send("tiktokVideos:progress", progress);
    }
  }
}

async function runRefresh() {
  const cfg = await readConfig();
  if (!cfg) {
    return { ok: false, error: "TikTok account config was not found on this Mac.", account: null, updatedAt: null, items: [] };
  }

  const stored = await readStoredIndex();
  const scopedItems = itemsForAccount(stored, cfg.account);
  const scopedUpdatedAt = stored.account?.toLowerCase() === cfg.account.toLowerCase() ? stored.updatedAt : null;
  const savedBefore = await existingIds(videosDir(), ".mp4");
  const coversBefore = await existingIds(coversDir(), ".jpg");

  const bin = ytdlpBin();
  if (!(await hasExecutable(bin))) {
    return {
      ok: false,
      error: ytDlpMissingMessage(bin),
      account: cfg.account,
      updatedAt: scopedUpdatedAt,
      items: toVisibleItems(scopedItems, savedBefore, coversBefore),
    };
  }

  emitProgress({ stage: "listing" });

  let parsed;
  try {
    const { stdout, stderr } = await execFileAsync(
      bin,
      playlistArgs(cfg.account),
      { maxBuffer: 24 * 1024 * 1024, timeout: 90_000 },
    );
    parsed = parsePlaylistResult(stdout, cfg.account, stderr);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: `Could not read public TikTok videos right now. ${detail.split("\n")[0]}`,
      account: cfg.account,
      updatedAt: scopedUpdatedAt,
      items: toVisibleItems(scopedItems, savedBefore, coversBefore),
    };
  }

  const applied = applyPublicList(stored, cfg.account, parsed.items, savedBefore, {
    complete: parsed.complete,
    error: parsed.error,
  });
  if (!applied.ok) {
    return {
      ok: false,
      error: applied.error,
      account: cfg.account,
      updatedAt: scopedUpdatedAt,
      items: toVisibleItems(applied.items, savedBefore, coversBefore),
    };
  }

  const merged = applied.items;
  const now = Date.now();
  await writeStoredIndex({
    account: cfg.account,
    updatedAt: now,
    items: merged.map((it) => ({
      id: it.id,
      url: it.url,
      caption: it.caption,
      viewCount: it.viewCount,
      timestamp: it.timestamp,
      removed: it.removed,
    })),
  });

  const missing = merged.filter((it) => !it.removed && (!savedBefore.has(it.id) || !coversBefore.has(it.id)));
  const total = missing.length;
  let failed = 0;
  let firstError = "";

  for (let i = 0; i < total; i++) {
    const item = missing[i];
    emitProgress({ stage: "saving", current: i + 1, total, id: item.id });
    if (!savedBefore.has(item.id)) {
      try {
        await downloadVideo(bin, item.id, item.url);
        savedBefore.add(item.id);
      } catch (err) {
        failed++;
        if (!firstError) firstError = err instanceof Error ? err.message.split("\n")[0] : String(err);
      }
    }
    if (!coversBefore.has(item.id)) {
      const ok = await saveCoverImage(item.id, item.coverUrl);
      if (ok) coversBefore.add(item.id);
    }
  }

  const savedAfter = await existingIds(videosDir(), ".mp4");
  const coversAfter = await existingIds(coversDir(), ".jpg");
  const pageItems = toVisibleItems(merged, savedAfter, coversAfter);

  return {
    ok: failed === 0,
    error: failed > 0 ? `Could not save ${failed} video${failed === 1 ? "" : "s"}: ${firstError || "download failed"}. Already saved videos are still shown.` : null,
    account: cfg.account,
    updatedAt: now,
    items: pageItems,
  };
}

/** @param {string} pathname */
export function isTiktokMediaRequest(pathname) {
  return pathname.startsWith(TIKTOK_MEDIA_PREFIX);
}

/**
 * Serves locally stored TikTok cover JPGs and MP4 videos under app://nocap/tiktok-media/
 * with Range support so HTML5 video streams cleanly inside Electron.
 * @param {Request} request
 * @returns {Promise<Response>}
 */
export async function handleTiktokMediaRequest(request) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("method not allowed", { status: 405, headers: { "Content-Type": "text/plain", ...isolationHeaders() } });
  }
  let pathname = "";
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    return new Response("bad request", { status: 400, headers: { "Content-Type": "text/plain", ...isolationHeaders() } });
  }
  const parsed = parseTiktokMediaPath(pathname);
  if (!parsed) {
    return new Response("not found", { status: 404, headers: { "Content-Type": "text/plain", ...isolationHeaders() } });
  }
  const dir = parsed.kind === "cover" ? coversDir() : videosDir();
  const filePath = path.join(dir, `${parsed.id}.${parsed.ext}`);
  const st = await fsp.stat(filePath).catch(() => null);
  if (!st || !st.isFile() || st.size <= 0) {
    return new Response("not found", { status: 404, headers: { "Content-Type": "text/plain", ...isolationHeaders() } });
  }

  const contentType = parsed.ext === "jpg" ? "image/jpeg" : "video/mp4";
  const rangeHeader = request.headers.get("range");

  if (rangeHeader) {
    const range = parseByteRange(rangeHeader, st.size);
    if (!range) {
      return new Response("range not satisfiable", {
        status: 416,
        headers: { "Content-Range": `bytes */${st.size}`, ...isolationHeaders() },
      });
    }
    const len = range.end - range.start + 1;
    const body = request.method === "HEAD" ? null : /** @type {ReadableStream} */ (Readable.toWeb(fs.createReadStream(filePath, { start: range.start, end: range.end })));
    return new Response(body, {
      status: 206,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(len),
        "Content-Range": `bytes ${range.start}-${range.end}/${st.size}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store",
        ...isolationHeaders(),
      },
    });
  }

  const body = request.method === "HEAD" ? null : /** @type {ReadableStream} */ (Readable.toWeb(fs.createReadStream(filePath)));
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(st.size),
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store",
      ...isolationHeaders(),
    },
  });
}

export function registerTiktokVideos() {
  ipcMain.handle("tiktokVideos:info", async (event) => {
    assertOurs(event);
    const cfg = await readConfig();
    if (!cfg) return { available: false, account: null };
    return { available: true, account: cfg.account };
  });

  ipcMain.handle("tiktokVideos:list", async (event) => {
    assertOurs(event);
    const cfg = await readConfig();
    if (!cfg) {
      return {
        available: false,
        account: null,
        updatedAt: null,
        items: [],
        ytdlpAvailable: false,
        refreshing: false,
        progress: null,
      };
    }
    const stored = await readStoredIndex();
    const scopedItems = itemsForAccount(stored, cfg.account);
    const scopedUpdatedAt = stored.account?.toLowerCase() === cfg.account.toLowerCase() ? stored.updatedAt : null;
    const savedIds = await existingIds(videosDir(), ".mp4");
    const coverIds = await existingIds(coversDir(), ".jpg");
    const ytdlpAvailable = await hasExecutable(ytdlpBin());
    return {
      available: true,
      account: cfg.account,
      updatedAt: scopedUpdatedAt,
      items: toVisibleItems(scopedItems, savedIds, coverIds),
      ytdlpAvailable,
      refreshing: Boolean(refreshInFlight),
      progress: refreshProgress,
    };
  });

  ipcMain.handle("tiktokVideos:refresh", async (event) => {
    assertOurs(event);
    if (!refreshInFlight) {
      refreshProgress = { stage: "listing" };
      refreshInFlight = runRefresh().finally(() => {
        refreshInFlight = null;
        refreshProgress = null;
      });
    }
    return refreshInFlight;
  });

  ipcMain.handle("tiktokVideos:download", async (event, id) => {
    assertOurs(event);
    return saveToDrafts(id);
  });
}
