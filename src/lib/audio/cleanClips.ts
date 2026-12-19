import type { Clip } from "@/lib/models/project";
import { getAsset, putAsset } from "@/lib/storage/db";
import { enhanceAudio, ENHANCE_MODES } from "@/lib/audio/enhance";
import type { AudioFxPreset } from "@/lib/audio/fx";
import { uid } from "@/lib/utils/id";
import { nowMs } from "@/lib/utils/time";
import { useEditor } from "@/store/editorStore";
import { whileBusy } from "@/lib/utils/busy";

export interface CleanPlan {
  /** clips to clean, grouped by source file: one cleaning pass per source file, every clip of that file gets the same cleaned track */
  groups: { assetId: string; clipIds: string[] }[];
  /** clips left alone and why */
  skipped: { clipId: string; reason: "missing" | "no-audio" | "already-clean" }[];
}

/** Pure. ids may repeat or be unknown. Order of groups = order of first appearance in `ids`. */
export function planCleanup(clips: Clip[], ids: string[]): CleanPlan {
  const clipMap = new Map(clips.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const groups: { assetId: string; clipIds: string[] }[] = [];
  const groupMap = new Map<string, { assetId: string; clipIds: string[] }>();
  const skipped: { clipId: string; reason: "missing" | "no-audio" | "already-clean" }[] = [];

  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const clip = clipMap.get(id);
    if (!clip) {
      skipped.push({ clipId: id, reason: "missing" });
      continue;
    }
    if (!clip.hasAudio) {
      skipped.push({ clipId: id, reason: "no-audio" });
      continue;
    }
    if (clip.audioAssetId) {
      skipped.push({ clipId: id, reason: "already-clean" });
      continue;
    }
    let group = groupMap.get(clip.assetId);
    if (!group) {
      group = { assetId: clip.assetId, clipIds: [] };
      groups.push(group);
      groupMap.set(clip.assetId, group);
    }
    group.clipIds.push(id);
  }

  return { groups, skipped };
}

export interface CleanResult {
  cleaned: number;
  levelled: number;
  skipped: CleanPlan["skipped"];
}

/**
 * Cleans the clips with RNNoise ("rnnoise" mode of enhanceAudio). One pass per source file (groups from planCleanup).
 * Progress messages are enhanceAudio's own, prefixed with "Part 1 of 2: " when there are several passes.
 * Everything is applied in ONE undo step at the end (a single useEditor.getState().update(..., { history: true, ripple: false })) that sets, for each cleaned clip, c.audioAssetId = new asset id, c.audioLabel = the label of the "rnnoise" entry of ENHANCE_MODES (fallback "Enhanced"), c.hasAudio = true. If the signal aborts or enhanceAudio throws, nothing is applied and the error is rethrown (an AbortError stays an AbortError).
 * The whole job runs inside whileBusy (src/lib/utils/busy.ts).
 */
export async function cleanClipsAudio(
  project: { id: string; clips: Clip[] },
  ids: string[],
  opts?: { onProgress?: (message: string, progress: number | null) => void; signal?: AbortSignal; level?: AudioFxPreset },
): Promise<CleanResult> {
  return whileBusy(async () => {
    const plan = planCleanup(project.clips, ids);
    const cleaned: { clipId: string; assetId: string }[] = [];
    const rnnoiseLabel = ENHANCE_MODES.find((m) => m.id === "rnnoise")?.label ?? "Enhanced";
    const totalPasses = plan.groups.length;

    for (let i = 0; i < totalPasses; i++) {
      const group = plan.groups[i];
      const clipIds = group.clipIds;
      const firstClip = project.clips.find((c) => c.id === clipIds[0]);
      if (!firstClip) continue;

      const asset = await getAsset(group.assetId);
      if (!asset) throw new Error("Source file is missing.");

      const prefix = totalPasses > 1 ? `Part ${i + 1} of ${totalPasses}: ` : "";
      opts?.onProgress?.(`${prefix}Starting`, null);

      const { blob } = await enhanceAudio(asset.blob, {
        mode: "rnnoise",
        signal: opts?.signal,
        onProgress: (m, p) => opts?.onProgress?.(`${prefix}${m}`, p),
      });

      const newAssetId = uid("asset");
      const clipName = firstClip.name;
      await putAsset({
        id: newAssetId,
        projectId: project.id,
        name: `${clipName} (clean).wav`,
        type: "audio/wav",
        size: blob.size,
        blob,
        createdAt: nowMs(),
      });
      useEditor.getState().registerAsset(newAssetId, blob);

      for (const clipId of clipIds) {
        cleaned.push({ clipId, assetId: newAssetId });
      }
    }

    const level = opts?.level;
    const levelledIds = new Set<string>();
    if (level) {
      const clipMap = new Map(project.clips.map((c) => [c.id, c]));
      const seen = new Set<string>();
      for (const id of ids) {
        if (seen.has(id)) continue;
        seen.add(id);
        const clip = clipMap.get(id);
        if (!clip || !clip.hasAudio) continue;
        if (clip.audioFx !== level) levelledIds.add(id);
      }
    }

    if (cleaned.length > 0 || levelledIds.size > 0) {
      useEditor.getState().update(
        (p) => {
          for (const { clipId, assetId } of cleaned) {
            const c = p.clips.find((cl) => cl.id === clipId);
            if (c) {
              c.audioAssetId = assetId;
              c.audioLabel = rnnoiseLabel;
              c.hasAudio = true;
            }
          }
          for (const id of levelledIds) {
            const c = p.clips.find((cl) => cl.id === id);
            if (c) {
              c.audioFx = level;
            }
          }
        },
        { history: true, ripple: false },
      );
      return { cleaned: cleaned.length, levelled: levelledIds.size, skipped: plan.skipped };
    }

    return { cleaned: cleaned.length, levelled: 0, skipped: plan.skipped };
  });
}

/** One undo step: for every id whose clip has audioAssetId, set audioAssetId = null and audioLabel = null. Returns how many were changed. Unknown ids ignored. */
export function restoreOriginalAudio(ids: string[]): number {
  let count = 0;
  useEditor.getState().update(
    (p) => {
      for (const id of ids) {
        const c = p.clips.find((cl) => cl.id === id);
        if (c && c.audioAssetId) {
          c.audioAssetId = null;
          c.audioLabel = null;
          count++;
        }
      }
    },
    { history: true, ripple: false },
  );
  return count;
}
