/**
 * Pure decision logic for linking very large video files instead of copying
 * them into IndexedDB. No DOM, no IndexedDB — testable in node.
 */
export type HandleLike = {
  name: string;
  getFile(): Promise<File>;
  queryPermission?(opts: { mode: "read" }): Promise<"granted" | "denied" | "prompt">;
  requestPermission?(opts: { mode: "read" }): Promise<"granted" | "denied" | "prompt">;
};

export type AssetOffline = "permission" | "missing";

export type HandleRead = { file: File } | { offline: AssetOffline };

/** Files at least this big are linked, smaller ones are copied as before. */
export const LINK_MIN_BYTES = 500 * 1024 * 1024;

export function canLinkFiles(win: { showOpenFilePicker?: unknown } | undefined): boolean {
  return !!win && typeof win.showOpenFilePicker === "function";
}

export function shouldLinkFile(size: number, linkSupported: boolean): boolean {
  return linkSupported && size >= LINK_MIN_BYTES;
}

function mapGetFileError(err: unknown): HandleRead {
  const name = (err as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError") {
    return { offline: "permission" };
  }
  return { offline: "missing" };
}

async function getFileStep(handle: HandleLike): Promise<HandleRead> {
  try {
    const file = await handle.getFile();
    return { file };
  } catch (err) {
    return mapGetFileError(err);
  }
}

export async function readHandle(handle: HandleLike): Promise<HandleRead> {
  if (handle.queryPermission) {
    let perm: "granted" | "denied" | "prompt";
    try {
      perm = await handle.queryPermission({ mode: "read" });
    } catch {
      return { offline: "permission" };
    }
    if (perm !== "granted") {
      return { offline: "permission" };
    }
  }
  return getFileStep(handle);
}

export async function reconnectHandle(handle: HandleLike): Promise<HandleRead> {
  if (handle.queryPermission) {
    let perm: "granted" | "denied" | "prompt";
    try {
      perm = await handle.queryPermission({ mode: "read" });
    } catch {
      return { offline: "permission" };
    }
    if (perm !== "granted") {
      if (handle.requestPermission) {
        let req: "granted" | "denied" | "prompt";
        try {
          req = await handle.requestPermission({ mode: "read" });
        } catch {
          return { offline: "permission" };
        }
        if (req !== "granted") {
          return { offline: "permission" };
        }
      } else {
        return { offline: "permission" };
      }
    }
  }
  return getFileStep(handle);
}

export function sameFileAs(
  file: { name: string; size: number },
  record: { name: string; size: number },
): boolean {
  return file.name === record.name && file.size === record.size;
}
