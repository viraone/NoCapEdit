"use client";
import { useEditor } from "@/store/editorStore";
import { importVideo, updateProjectThumbnail } from "@/lib/media/import";
import { isImageFile, toClipFile } from "@/lib/media/stillVideo";
import { shouldLinkFile, type HandleLike } from "@/lib/storage/assetHandle";
import { uid } from "@/lib/utils/id";
import { importErrorText } from "@/lib/media/importFeedback";
import { pictureFit } from "@/lib/models/pictureFit";
import { getFormat } from "@/lib/models/formats";
import { useStillLength } from "./useStillLength";

/**
 * Shared "add video files" flow used by the Clips panel and the top bar. The
 * busy/progress state lives in the store, so every entry point sees an import
 * started from any other one.
 */
export function useImportClips() {
  const status = useEditor((s) => s.importStatus);
  // In the store, so a failure from the top bar shows in the Clips panel too.
  const error = useEditor((s) => s.importError);
  const saving = useEditor((s) => s.importSaving);
  const stillLength = useStillLength();

  const onFiles = async (files: File[], handles?: (HandleLike | undefined)[]) => {
    const state = useEditor.getState();
    const project = state.project;
    if (!project || state.importStatus) return;
    // Writes stop once the user has moved on to another project.
    const current = () => useEditor.getState().project?.id === project.id;
    state.setImportError(null);
    const failures: { name: string; reason: string }[] = [];
    let added = 0;
    state.setImportStatus(`Reading ${files[0]?.name ?? ""} (1/${files.length})`);
    // A Story fills the whole 9:16 screen, so a picture of another shape is rebuilt to fit rather than cropped.
    const frame = project.formatId === "ig-story" ? getFormat(project.formatId) : undefined;
    try {
      for (const [i, raw] of files.entries()) {
        // Protect the asset from "Clean up unused media" from the moment it is
        // written until its clip is in the project.
        const assetId = uid("asset");
        state.markAssetPending(assetId);
        try {
          let copied = false;
          const status = (s: string) => {
            if (!current()) return;
            state.setImportStatus(`${s} (${i + 1}/${files.length})`);
            const prev = useEditor.getState().importSaving;
            if (prev) state.setImportSaving({ ...prev, stage: "reading", note: s });
          };
          const onCopy = (copying: boolean) => {
            if (!current()) return;
            if (copying) {
              copied = true;
              state.setImportSaving({ name: raw.name, size: raw.size, stage: "saving", note: null });
            } else {
              state.setImportSaving(null);
            }
          };
          // Images (flyers, posters) become STILL_SECONDS-long still clips.
          const file = await toClipFile(raw, status, frame);
          const handle = handles?.[i];
          const link = handle && !isImageFile(raw) && shouldLinkFile(raw.size, true) ? handle : undefined;
          const { clip, blob } = await importVideo(file, project.id, status, assetId, isImageFile(raw), link, onCopy);
          if (!current()) continue;
          if (copied) {
            const prev = useEditor.getState().importSaving;
            if (prev) state.setImportSaving({ ...prev, stage: "ready", note: null });
            await new Promise((r) => setTimeout(r, 900));
            if (!current()) continue;
          }
          state.registerAsset(assetId, blob);
          const isFirst = useEditor.getState().project?.clips.length === 0;
          // A picture becomes a still clip whose length can be changed later.
          state.update((p) => void p.clips.push(isImageFile(raw) ? { ...clip, still: true } : clip));
          if (isFirst) updateProjectThumbnail(project.id, blob, Math.min(1, clip.duration / 2));
          added++;
        } catch (e) {
          failures.push({ name: raw.name, reason: e instanceof Error ? e.message : String(e) });
        } finally {
          state.unmarkAssetPending(assetId);
          state.setImportSaving(null);
        }
      }
    } finally {
      if (current()) state.setImportStatus(null);
    }
    if (!current()) return;
    state.setImportError(importErrorText(failures));
    if (added) state.setNotice(`Added ${added} clip${added === 1 ? "" : "s"}.`);
    // A picture added after the song holds on screen for the whole song, as when a song is added after the picture.
    const now = useEditor.getState().project;
    const fit = added && now ? pictureFit(now.clips, now.music) : null;
    if (fit?.known) void stillLength.run(fit.clip.id, fit.seconds);
  };

  return { onFiles, status, error, saving, busy: !!status };
}
