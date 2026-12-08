import type { PictureResult } from "./readPicture";
import type { SoundReport } from "./types";
import { assignJobs } from "./pictureReport";
import { volumeText } from "./words";

export interface PlanInput {
  report: SoundReport;
  pictures: PictureResult[];
  names: Record<string, string>;
}

export interface PlanRow {
  label: string;
  value: string;
  note: string;
}

function recNames(report: SoundReport, names: Record<string, string>, index: number): string {
  const rec = report.recordings[index];
  if (!rec) return "";
  return rec.clipIds.map((id) => names[id] ?? id).join(", ");
}

function angleNames(
  report: SoundReport,
  names: Record<string, string>,
  pictures: PictureResult[],
  jobs: string[],
): string[] {
  const angles = assignJobs(pictures.map((p) => p.picture));
  const result: string[] = [];
  for (const job of jobs) {
    for (const angle of angles.filter((a) => a.job === job)) {
      const name = names[angle.id] ?? angle.id;
      if (!result.includes(name)) result.push(name);
    }
  }
  return result;
}

export function planRows(input: PlanInput): PlanRow[] {
  const { report, pictures, names } = input;
  const rows: PlanRow[] = [];

  rows.push({ label: "Length", value: "Your whole set", note: "nothing is cut" });

  const wordsName = recNames(report, names, report.words);
  rows.push({ label: "Words", value: wordsName, note: "cleanest voice" });

  if (report.laughs !== report.words) {
    const laughsName = recNames(report, names, report.laughs);
    rows.push({ label: "Laughs", value: laughsName, note: "fullest crowd, mixed under" });
  } else {
    rows.push({ label: "Laughs", value: "Same sound", note: "it has the fullest crowd too" });
  }

  const angles = assignJobs(pictures.map((p) => p.picture));
  const mainAngle = angles.find((a) => a.job === "main");
  if (mainAngle) {
    const mainName = names[mainAngle.id] ?? mainAngle.id;
    rows.push({ label: "Main shot", value: mainName, note: "most of your tape" });
  }

  const closeCropNames = angleNames(report, names, pictures, ["close", "crop"]);
  if (closeCropNames.length > 0) {
    rows.push({ label: "Close-up", value: closeCropNames.join(" or "), note: "for your best lines" });
  }

  const cutawayNames = angleNames(report, names, pictures, ["wide", "backup", "room"]);
  if (cutawayNames.length > 0) {
    rows.push({ label: "Cutaways", value: cutawayNames.join(", "), note: "now and then" });
  }

  return rows;
}

export function fixList(input: PlanInput): string[] {
  const { report, pictures, names } = input;
  const fixes: string[] = [];

  const wordsRec = report.recordings[report.words];
  const laughsRec = report.recordings[report.laughs];
  const wordsName = recNames(report, names, report.words);
  const laughsName = recNames(report, names, report.laughs);

  // 1. words recording is low
  if (wordsRec && volumeText(wordsRec).includes("low")) {
    fixes.push(`Turn the ${wordsName} sound up to normal online volume.`);
  }

  // 2. laughs !== words
  if (report.laughs !== report.words) {
    fixes.push(`Mix the ${laughsName} sound under your words, so the crowd is heard.`);
  }

  // 3. the words or laughs recording is hot
  const hotNames: string[] = [];
  if (wordsRec && volumeText(wordsRec).includes("hot")) hotNames.push(wordsName);
  if (laughsRec && volumeText(laughsRec).includes("hot") && !hotNames.includes(laughsName)) hotNames.push(laughsName);
  if (hotNames.length > 0) {
    fixes.push(`${hotNames.join(", ")} peaks too hot: turn it down a little.`);
  }

  // 4. clips with hdr true
  const hdrClips = pictures.filter((p) => p.hdr);
  if (hdrClips.length > 0) {
    const clipNames = hdrClips.map((p) => names[p.picture.id] ?? p.picture.id).join(", ");
    if (hdrClips.length > 1) {
      fixes.push(`${clipNames} were filmed in HDR: convert them so the colours match.`);
    } else {
      fixes.push(`${clipNames} was filmed in HDR: convert it so the colours match.`);
    }
  }

  // 5. main angle and other pictures have light < 0.75 * main picture's light
  const angles = assignJobs(pictures.map((p) => p.picture));
  const mainAngle = angles.find((a) => a.job === "main");
  if (mainAngle) {
    const mainPic = pictures.find((p) => p.picture.id === mainAngle.id);
    if (mainPic) {
      const mainName = names[mainAngle.id] ?? mainAngle.id;
      const threshold = 0.75 * mainPic.picture.light;
      const dimClips = pictures.filter(
        (p) => p.picture.id !== mainAngle.id && p.picture.light < threshold,
      );
      if (dimClips.length > 0) {
        const clipNames = dimClips.map((p) => names[p.picture.id] ?? p.picture.id).join(", ");
        fixes.push(`Brighten ${clipNames} to match ${mainName}.`);
      }
    }
  }

  // 6. non-zero fps values differ by more than 1
  const fpsValues = [...new Set(pictures.map((p) => p.fps).filter((f) => f !== 0))].sort((a, b) => a - b);
  if (fpsValues.length > 1) {
    const maxFps = fpsValues[fpsValues.length - 1];
    const minFps = fpsValues[0];
    if (maxFps - minFps > 1) {
      const list = fpsValues.join(" and ");
      fixes.push(`Your cameras run at different speeds (${list} frames a second): make the tape at one of them.`);
    }
  }

  return fixes;
}

export function nextShowTips(input: PlanInput): string[] {
  const { report, pictures, names } = input;
  const tips: string[] = [];

  // 1. laughs !== words
  if (report.laughs !== report.words) {
    tips.push("Record both again: a clean feed for your voice and one recorder near the crowd.");
  } else {
    tips.push("Add a second recorder: one close to your voice and one near the crowd.");
  }

  // 2. some recording is hot
  const hotRecs = report.recordings.filter((r) => volumeText(r).includes("hot"));
  if (hotRecs.length > 0) {
    const hotNames = hotRecs.map((r) => r.clipIds.map((id) => names[id] ?? id).join(", ")).join(", ");
    tips.push(`${hotNames} was too loud for its microphone: move it back from the speakers.`);
  }

  // 3. some angle is "backup"
  const angles = assignJobs(pictures.map((p) => p.picture));
  const backupAngle = angles.find((a) => a.job === "backup");
  if (backupAngle) {
    const clipName = names[backupAngle.id] ?? backupAngle.id;
    tips.push(`Raise ${clipName} above the heads in front of it.`);
  }

  // 4. pictures.length > 0 and no picture has min(width,height) >= 2160
  if (pictures.length > 0) {
    const has4K = pictures.some((p) => Math.min(p.picture.width, p.picture.height) >= 2160);
    if (!has4K) {
      tips.push("Film one wide shot in 4K, so you can crop in later.");
    }
  }

  // 5. some clip hdr
  if (pictures.some((p) => p.hdr)) {
    tips.push("Turn HDR video off on your phone.");
  }

  // 6. fps differ (same rule as fix 6)
  const fpsValues = [...new Set(pictures.map((p) => p.fps).filter((f) => f !== 0))].sort((a, b) => a - b);
  if (fpsValues.length > 1) {
    const maxFps = fpsValues[fpsValues.length - 1];
    const minFps = fpsValues[0];
    if (maxFps - minFps > 1) {
      tips.push("Set every camera to the same frame rate.");
    }
  }

  return tips.slice(0, 4);
}
