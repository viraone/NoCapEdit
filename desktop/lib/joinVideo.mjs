// Any export over 30 seconds is saved in pieces (a fragmented MP4) and its header says it is 0 seconds
// long. Instagram trusts that, trims the video to nothing and the upload fails ("Illegal trim time",
// seen 2026-12-11). Such a file is joined into one piece, without re-encoding, before it goes to the phone.
import { execFile } from "node:child_process";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { isFragmentedMp4 } from "./fragmentedMp4.mjs";

const run = promisify(execFile);

/** @param {string} file */
async function headOf(file) {
  const handle = await fsp.open(file);
  try {
    const buffer = Buffer.alloc(1 << 20);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/**
 * The file to send: the same one, or a joined copy. `done` removes the copy.
 * @param {string} file
 * @param {() => Promise<{ path: string } | null>} findFfmpeg
 * @returns {Promise<{ file: string, done: () => Promise<void> }>}
 */
export async function inOnePiece(file, findFfmpeg) {
  if (!isFragmentedMp4(await headOf(file))) return { file, done: async () => {} };
  const ffmpeg = await findFfmpeg();
  if (!ffmpeg) throw new Error("Instagram cannot take this video as it is, and the ffmpeg program that fixes it was not found. Nothing was sent.");
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), "nocap-join-"));
  const done = () => fsp.rm(dir, { recursive: true, force: true });
  const joined = path.join(dir, "joined.mp4");
  try {
    await run(ffmpeg.path, ["-v", "error", "-nostdin", "-i", file, "-map", "0", "-c", "copy", "-movflags", "+faststart", joined], { timeout: 5 * 60_000 });
  } catch {
    await done();
    throw new Error("The video could not be got ready for Instagram. Nothing was sent.");
  }
  return { file: joined, done };
}
