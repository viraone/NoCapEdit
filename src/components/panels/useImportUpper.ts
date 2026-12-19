"use client";
import { useEditor } from "@/store/editorStore";
import { importVideo } from "@/lib/media/import";
import { isImageFile, toClipFile } from "@/lib/media/stillVideo";
import { uid } from "@/lib/utils/id";
import { importErrorText } from "@/lib/media/importFeedback";
import { addUpperPiece } from "@/lib/models/upper";
import { layoutClips } from "@/lib/models/timeline";

/**
 * Import ONE video file as the project's second video layer (VIDEO 02 / AUDIO 02).
 * A new piece is added to the upper layer instead of replacing what is there.
 * The busy/progress state lives in the store, so every entry point sees an
 * import started from any other one.
 */
export function useImportUpper() {
  const status = useEditor((s) => s.importStatus);
  // In the store, so a failure from the top bar shows in the Clips panel too.
  const error = useEditor((s) => s.importError);
  const saving = useEditor((s) => s.importSaving);

  const onFile = async (raw: File) => {
    const state = useEditor.getState();
    const project = state.project;
    if (!project || state.importStatus) return;
    // Writes stop once the user has moved on to another project.
    const current = () => useEditor.getState().project?.id === project.id;
    state.setImportError(null);
    if (isImageFile(raw)) {
      state.setImportError("VIDEO 02 needs a video file, not a picture.");
      return;
    }
    const failures: { name: string; reason: string }[] = [];
    let added = 0;
    state.setImportStatus(`Reading ${raw.name}`);
    try {
      // Protect the asset from "Clean up unused media" from the moment it is
      // written until its clip is in the project.
      const assetId = uid("asset");
      state.markAssetPending(assetId);
      try {
        let copied = false;
        const status = (s: string) => {
          if (!current()) return;
          state.setImportStatus(s);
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
        const file = await toClipFile(raw, status);
        const { clip, blob } = await importVideo(file, project.id, status, assetId, false, undefined, onCopy);
        if (!current()) return;
        if (copied) {
          const prev = useEditor.getState().importSaving;
          if (prev) state.setImportSaving({ ...prev, stage: "ready", note: null });
          await new Promise((r) => setTimeout(r, 900));
          if (!current()) return;
        }
        state.registerAsset(assetId, blob);
        // Add a new piece to the upper layer instead of replacing what is there.
        const layouts = layoutClips(project.clips);
        const mainEnd = layouts.length ? layouts[layouts.length - 1].end : 0;
        const playhead = useEditor.getState().currentTime;
        const at = mainEnd > 0 && playhead >= mainEnd - 0.5 ? 0 : playhead;
        let newPieceStart = 0;
        state.update((p) => {
          const { uppers, piece } = addUpperPiece(p.uppers, clip, at);
          p.uppers = uppers;
          newPieceStart = piece.start;
        });
        added++;
        if (added) state.setNotice(`Added VIDEO 02: ${clip.name}.`);
        state.setTime(newPieceStart);
      } catch (e) {
        failures.push({ name: raw.name, reason: e instanceof Error ? e.message : String(e) });
      } finally {
        state.unmarkAssetPending(assetId);
        state.setImportSaving(null);
      }
    } finally {
      if (current()) state.setImportStatus(null);
    }
    if (!current()) return;
    state.setImportError(importErrorText(failures));
  };

  return { onFile, status, error, saving, busy: !!status };
}
