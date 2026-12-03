import type { VideoProject } from "@/lib/models/project";
import { timelinePieces, pieceAtTime, musicSpans } from "@/lib/chat/timelineModel";
import { layoutClips } from "@/lib/models/timeline";

export type PeakData = { peaks: Uint8Array; perSecond: number };

export function soundAssetIds(project: VideoProject): string[] {
  const ids = new Set<string>();
  for (const clip of project.clips) {
    if (clip.audioAssetId) {
      ids.add(clip.audioAssetId);
    } else if (clip.hasAudio) {
      ids.add(clip.assetId);
    }
  }
  if (project.music) {
    ids.add(project.music.assetId);
  }
  return Array.from(ids);
}

export function timelineLoudness(
  project: VideoProject,
  peaks: Record<string, PeakData>,
  step: number = 0.5
): number[] | null {
  const layouts = layoutClips(project.clips);
  const length = layouts.length > 0 ? layouts[layouts.length - 1].end : 0;
  
  if (length <= 0) return null;

  const requiredIds = soundAssetIds(project);
  for (const id of requiredIds) {
    if (!peaks[id]) return null;
  }

  const numBins = Math.ceil(length / step);
  const result: number[] = [];
  const samplesPerBin = 5;

  const pieces = timelinePieces(project);
  const musicInfo = musicSpans(project, length);

  for (let i = 0; i < numBins; i++) {
    const binStart = i * step;
    let sum = 0;

    for (let s = 0; s < samplesPerBin; s++) {
      const t = binStart + (s + 0.5) * (step / samplesPerBin);
      if (t >= length) break;

      let val = 0;

      // Clip contribution
      const piece = pieceAtTime(pieces, t);
      if (piece) {
        const hasAudioAsset = !!piece.clip.audioAssetId;
        const contributes = hasAudioAsset || (piece.clip.hasAudio && !piece.still);
        
        if (contributes) {
          const assetId = piece.clip.audioAssetId ?? piece.clip.assetId;
          const peakData = peaks[assetId];
          if (peakData) {
            // Source time: inPoint + (timelineTime - clipStart) * speed
            const sourceTime = piece.clip.inPoint + (t - piece.start) * piece.clip.speed;
            const peakIndex = Math.floor(sourceTime * peakData.perSecond);
            if (peakIndex >= 0 && peakIndex < peakData.peaks.length) {
              const peakVal = peakData.peaks[peakIndex] / 255;
              val += peakVal * piece.clip.volume;
            }
          }
        }
      }

      // Music contribution
      if (musicInfo) {
        for (const span of musicInfo.spans) {
          if (t >= span.start && t < span.end) {
            const peakData = peaks[musicInfo.assetId];
            if (peakData) {
              // Music source time: from + (timelineTime - spanStart)
              // Note: musicLayout handles the mapping. span.from is the start in source file.
              const sourceTime = span.from + (t - span.start);
              const peakIndex = Math.floor(sourceTime * peakData.perSecond);
              if (peakIndex >= 0 && peakIndex < peakData.peaks.length) {
                const peakVal = peakData.peaks[peakIndex] / 255;
                val += peakVal * musicInfo.volume;
              }
            }
            break; // Only one music span should cover a time point
          }
        }
      }

      sum += Math.min(1, val);
    }

    result.push(sum / samplesPerBin);
  }

  return result;
}
