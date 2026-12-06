import { getAsset, putAsset, type AssetRecord } from "./db";
import { reconnectHandle, sameFileAs, type HandleLike } from "./assetHandle";

export type ReconnectResult =
  | { ok: true; file: File }
  | { ok: false; reason: "permission" | "missing" | "different" | "cancelled" | "not-linked" };

export type RelinkDeps = {
  get(id: string): Promise<AssetRecord | undefined>;
  put(record: AssetRecord): Promise<void>;
  pickFile(): Promise<{ handle: HandleLike; file: File } | null>;
};

type FilePickerWindow = {
  showOpenFilePicker?: (opts: {
    multiple?: boolean;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<{ getFile(): Promise<File> }[]>;
};

export function browserDeps(): RelinkDeps {
  return {
    get: getAsset,
    put: putAsset,
    pickFile: async () => {
      const w = window as unknown as FilePickerWindow;
      if (typeof w.showOpenFilePicker !== "function") return null;
      try {
        const handles = await w.showOpenFilePicker({
          multiple: false,
          types: [{ description: "Video", accept: { "video/*": [] } }],
        });
        const file = await handles[0].getFile();
        return { handle: handles[0] as unknown as HandleLike, file };
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return null;
        throw err;
      }
    },
  };
}

export async function reconnectAsset(
  assetId: string,
  deps: RelinkDeps = browserDeps(),
): Promise<ReconnectResult> {
  const record = await deps.get(assetId);
  if (!record || !record.handle) return { ok: false, reason: "not-linked" };
  const result = await reconnectHandle(record.handle);
  if ("file" in result) return { ok: true, file: result.file };
  return { ok: false, reason: result.offline };
}

export async function relinkAsset(
  assetId: string,
  deps: RelinkDeps = browserDeps(),
): Promise<ReconnectResult> {
  const record = await deps.get(assetId);
  if (!record || !record.handle) return { ok: false, reason: "not-linked" };
  const picked = await deps.pickFile();
  if (!picked) return { ok: false, reason: "cancelled" };
  if (!sameFileAs(picked.file, record)) return { ok: false, reason: "different" };
  await deps.put({ ...record, offline: undefined, handle: picked.handle, blob: new Blob([]) });
  return { ok: true, file: picked.file };
}
