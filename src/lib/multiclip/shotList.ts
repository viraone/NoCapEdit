import type { Range, Shot } from "./shotRules";
import { coverage, covers, cropAround, soundClip, absorbShort } from "./shotRules";
import { baseSchedule, overlayLaughs } from "./shotSchedule";
import type { Candidate } from "./shotFill";
import { fillRange } from "./shotFill";
import { assignJobs } from "./pictureReport";
import type { PictureJob } from "./pictureReport";
import type { PictureResult } from "./readPicture";
import type { SoundReport, LineUp } from "./types";

export const MAIN_SECONDS = 30;
export const VARIETY_SECONDS = 7;
export const MIN_SHOT_SECONDS = 5;
export const BIG_LAUGH_SECONDS = 6;

export interface ShotInput {
  report: SoundReport;
  pictures: PictureResult[];
  lineUp: LineUp;
  durations: Record<string, number>;
  span?: Range;
}

export interface ShotList {
  start: number;
  end: number;
  shots: Shot[];
  words: string | null;
  laughs: string | null;
  mixLaughs: boolean;
}

export function buildShotList(input: ShotInput): ShotList {
  const { report, pictures, lineUp, durations } = input;
  const span = input.span ?? { start: report.start, end: report.end };
  const offsets = lineUp.offsets;

  const usable = pictures.filter((r) => {
    const id = r.picture.id;
    if (lineUp.unmatched.includes(id)) return false;
    return coverage(id, offsets, durations) !== null;
  });

  const angles = assignJobs(usable.map((r) => r.picture));

  const candidates: Candidate[] = [];
  for (const angle of angles) {
    const pic = usable.find((r) => r.picture.id === angle.id)?.picture;
    const crop =
      angle.job === "crop" && pic && pic.performer !== null
        ? cropAround(pic.performer)
        : null;
    const cover = coverage(angle.id, offsets, durations);
    candidates.push({
      clipId: angle.id,
      job: angle.job,
      crop,
      cover,
    });
  }

  if (candidates.length === 0) {
    const firstId = Object.keys(offsets).find(
      (id) => !lineUp.unmatched.includes(id) && coverage(id, offsets, durations) !== null
    );
    if (firstId) {
      candidates.push({
        clipId: firstId,
        job: "backup",
        crop: null,
        cover: coverage(firstId, offsets, durations),
      });
    }
  }

  const words = soundClip(report.recordings[report.words]?.clipIds ?? [], offsets, durations);
  const laughs = soundClip(report.recordings[report.laughs]?.clipIds ?? [], offsets, durations);
  const mixLaughs = report.laughs !== report.words && words !== null && laughs !== null;

  if (candidates.length === 0) {
    return {
      start: span.start,
      end: span.end,
      shots: [],
      words,
      laughs,
      mixLaughs,
    };
  }

  const byJob = (...jobs: PictureJob[]): Candidate[] => {
    const result: Candidate[] = [];
    for (const job of jobs) {
      for (const c of candidates) {
        if (c.job === job) result.push(c);
      }
    }
    return result;
  };

  const allOrdered = byJob("main", "close", "crop", "wide", "backup", "room");
  const main = allOrdered[0];
  const cutaways = byJob("close", "crop", "wide").filter((c) => c !== main);

  const slots = overlayLaughs(
    baseSchedule(span, MAIN_SECONDS, VARIETY_SECONDS, cutaways.length),
    report.moments,
    BIG_LAUGH_SECONDS
  );

  const allShots: Shot[] = [];
  for (const slot of slots) {
    let order: Candidate[];
    if (slot.slot === -1) {
      order = [main];
    } else if (slot.slot >= 0) {
      order = [cutaways[slot.slot]];
    } else {
      order = byJob("wide", "room", "backup");
    }
    const rest = allOrdered.filter((c) => !order.includes(c));
    order = [...order, ...rest];
    const shots = fillRange({ start: slot.start, end: slot.end }, order);
    allShots.push(...shots);
  }

  const shots = absorbShort(
    allShots,
    MIN_SHOT_SECONDS,
    (clipId, a, b) => covers(coverage(clipId, offsets, durations), a, b)
  );

  return {
    start: span.start,
    end: span.end,
    shots,
    words,
    laughs,
    mixLaughs,
  };
}

export interface ShotSummary {
  switches: number;
  seconds: Partial<Record<PictureJob, number>>;
  percent: Partial<Record<PictureJob, number>>;
  uncoveredSeconds: number;
}

export function summarizeShotList(list: ShotList): ShotSummary {
  const switches = Math.max(0, list.shots.length - 1);
  const seconds: Partial<Record<PictureJob, number>> = {};
  let uncoveredSeconds = 0;
  for (const shot of list.shots) {
    const dur = shot.end - shot.start;
    if (shot.uncovered) {
      uncoveredSeconds += dur;
    } else {
      seconds[shot.job] = (seconds[shot.job] ?? 0) + dur;
    }
  }
  const total = list.end - list.start;
  const percent: Partial<Record<PictureJob, number>> = {};
  if (total > 0) {
    for (const job of Object.keys(seconds) as PictureJob[]) {
      percent[job] = Math.round((seconds[job]! / total) * 100);
    }
  }
  return { switches, seconds, percent, uncoveredSeconds };
}
