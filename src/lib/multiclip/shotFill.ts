import type { Crop, Range, Shot } from "./shotRules";
import type { PictureJob } from "./pictureReport";

export interface Candidate {
  clipId: string;
  job: PictureJob;
  crop: Crop | null;
  cover: Range | null;
}

export function fillRange(range: Range, candidates: Candidate[]): Shot[] {
  if (candidates.length === 0 || range.end <= range.start) return [];

  const shots: Shot[] = [];
  let t = range.start;

  while (t < range.end - 0.001) {
    let foundIndex = -1;
    for (let i = 0; i < candidates.length; i++) {
      const cover = candidates[i].cover;
      if (cover !== null && cover.start <= t + 0.001 && cover.end > t + 0.001) {
        foundIndex = i;
        break;
      }
    }

    if (foundIndex !== -1) {
      const candidate = candidates[foundIndex];
      const cover = candidate.cover!;
      let end = Math.min(cover.end, range.end);

      for (let j = 0; j < foundIndex; j++) {
        const otherCover = candidates[j].cover;
        if (otherCover !== null && otherCover.start > t + 0.001) {
          if (otherCover.start < end) {
            end = otherCover.start;
          }
        }
      }

      shots.push({
        start: t,
        end,
        clipId: candidate.clipId,
        job: candidate.job,
        crop: candidate.crop,
      });
      t = end;
    } else {
      let next = Infinity;
      for (const c of candidates) {
        if (c.cover !== null && c.cover.start > t + 0.001) {
          if (c.cover.start < next) {
            next = c.cover.start;
          }
        }
      }

      const end = Math.min(next, range.end);
      const candidate = candidates[0];
      shots.push({
        start: t,
        end,
        clipId: candidate.clipId,
        job: candidate.job,
        crop: candidate.crop,
        uncovered: true,
      });
      t = end;
    }
  }

  return shots;
}
