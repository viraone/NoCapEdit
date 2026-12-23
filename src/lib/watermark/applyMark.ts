import { useEditor } from "@/store/editorStore";
import type { VideoProject } from "@/lib/models/project";
import { getAsset } from "@/lib/storage/db";
import { whileBusy } from "@/lib/utils/busy";
import { removeMark } from "@/lib/watermark/removeMark";
import { boxFromFractions } from "@/lib/watermark/markSteps";
import type { MarkBox } from "@/lib/watermark/findMark";

/** A box as fractions (0..1) of the picture. */
export interface FracBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * PURE. The project change after the job: every piece of the same video plays
 * the cleaned copy and remembers where it came from. Mutates the draft.
 * Returns false when the clip is gone or no longer plays `sourceAssetId`.
 */
export function swapToCleaned(
  draft: VideoProject,
  clipId: string,
  sourceAssetId: string,
  cleanedAssetId: string,
  box: MarkBox
): boolean {
  const clip = draft.clips.find((c) => c.id === clipId);
  if (!clip || clip.assetId !== sourceAssetId) {
    return false;
  }
  for (const c of draft.clips) {
    if (c.assetId === sourceAssetId) {
      c.markFix = {
        from: c.markFix?.from ?? sourceAssetId,
        box,
      };
      c.assetId = cleanedAssetId;
    }
  }
  return true;
}

/**
 * PURE. Puts the original video back on every piece of the same video. Mutates
 * the draft. Returns the original asset id, or null when the clip is gone or
 * has no markFix.
 */
export function swapToOriginal(
  draft: VideoProject,
  clipId: string
): string | null {
  const clip = draft.clips.find((c) => c.id === clipId);
  if (!clip || !clip.markFix) {
    return null;
  }
  const from = clip.markFix.from;
  const cleaned = clip.assetId;
  for (const c of draft.clips) {
    if (c.assetId === cleaned && c.markFix?.from === from) {
      c.assetId = from;
      c.markFix = null;
    }
  }
  return from;
}

/**
 * Runs the job for a clip of the open project and swaps the clip over. Throws
 * an Error with a plain message when it cannot.
 */
export async function removeClipMark(
  clipId: string,
  frac: FracBox,
  onProgress: (message: string, progress: number | null) => void,
  signal?: AbortSignal
): Promise<{ found: boolean }> {
  const state = useEditor.getState();
  const project = state.project;
  if (!project) {
    throw new Error("Open a project first.");
  }
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) {
    throw new Error("Pick a clip on the main track first.");
  }
  const box = boxFromFractions(frac, clip.width, clip.height);
  const startAssetId = clip.assetId;
  const result = await whileBusy(() =>
    removeMark(clip, project.id, box, onProgress, signal)
  );

  const after = useEditor.getState();
  const afterProject = after.project;
  const afterClip = afterProject?.clips.find((c) => c.id === clipId);
  if (
    !afterProject ||
    afterProject.id !== project.id ||
    !afterClip ||
    afterClip.assetId !== startAssetId
  ) {
    throw new Error(
      "The clip changed while the watermark was being removed. Try again."
    );
  }

  after.registerAsset(result.assetId, result.blob);
  after.update((draft) => {
    swapToCleaned(draft, clipId, startAssetId, result.assetId, box);
  });
  return { found: result.found };
}

/**
 * Puts the original video back (one undo step). Returns false when there was
 * nothing to put back.
 */
export async function restoreClipMark(clipId: string): Promise<boolean> {
  const state = useEditor.getState();
  const project = state.project;
  const clip = project?.clips.find((c) => c.id === clipId);
  if (!clip || !clip.markFix) {
    return false;
  }
  const from = clip.markFix.from;
  if (!state.assetUrls[from]) {
    const asset = await getAsset(from);
    if (!asset || asset.offline || asset.blob.size === 0) {
      throw new Error("The original video file is missing.");
    }
    state.registerAsset(from, asset.blob);
  }
  state.update((draft) => {
    swapToOriginal(draft, clipId);
  });
  return true;
}
