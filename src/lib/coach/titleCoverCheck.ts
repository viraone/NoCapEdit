import type { VideoProject, TextOverlay } from "@/lib/models/project";
import { grabFrames } from "@/lib/coach/grabFrames";
import { loadFaceBoxFinder } from "@/lib/tracking/autoReframe";
import { textOverlayRect, type Frame } from "@/lib/captions/renderer";
import { titleCover, type Box, type TitleCover, faceSize, type FaceSize } from "@/lib/coach/hookRules";
import { getFormat } from "@/lib/models/formats";
import { videoLength } from "@/lib/coach/projectInput";

function isTextOverlay(ov: VideoProject["overlays"][number]): ov is TextOverlay {
  return ov.kind === "text" && ov.text.trim().length > 0;
}

export function titleBox(project: VideoProject, overlay: TextOverlay, time: number): Box {
  const format = getFormat(project.formatId);
  const frame: Frame = { width: format.width, height: format.height };
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return { x: 0, y: 0, w: 0, h: 0 };
  const rect = textOverlayRect(ctx, overlay, frame, time);
  return {
    x: rect.x / frame.width,
    y: rect.y / frame.height,
    w: rect.w / frame.width,
    h: rect.h / frame.height,
  };
}

export async function checkTitleCover(project: VideoProject, urls: Record<string, string>): Promise<TitleCover | null> {
  const titles = project.overlays.filter(isTextOverlay);
  if (!titles.length) return null;

  const duration = videoLength(project);
  const candidateTimes = [0, 0.5, 1, 1.5, 2, 2.5, 3];
  const times = candidateTimes.filter((t) => {
    if (t >= duration) return false;
    return titles.some((ov) => t >= ov.start && t < ov.end);
  });

  if (!times.length) return null;

  const stills = await grabFrames(project, urls, times, undefined, 640, true);
  if (!stills.length) return null;

  const finder = await loadFaceBoxFinder();
  try {
    await document.fonts.ready;
    const samples: { time: number; face: Box | null; titles: Box[] }[] = [];
    for (const still of stills) {
      const img = new Image();
      img.src = still.jpeg;
      await img.decode();
      const face = finder.find(img);

      const activeTitles = titles.filter((ov) => still.time >= ov.start && still.time < ov.end);
      const boxes = activeTitles.map((title) => titleBox(project, title, still.time));
      if (boxes.length) {
        samples.push({ time: still.time, face, titles: boxes });
      }
    }
    return titleCover(samples);
  } finally {
    finder.close();
  }
}

export async function checkFaceSize(project: VideoProject, urls: Record<string, string>): Promise<FaceSize | null> {
  const duration = videoLength(project);
  const times = [0, 0.5, 1].filter((t) => t < duration);
  if (!times.length) return null;

  const stills = await grabFrames(project, urls, times, undefined, 640, true);
  if (!stills.length) return null;

  const finder = await loadFaceBoxFinder();
  try {
    const samples: { time: number; face: Box | null }[] = [];
    for (const still of stills) {
      const img = new Image();
      img.src = still.jpeg;
      await img.decode();
      const face = finder.find(img, true);
      samples.push({ time: still.time, face });
    }
    return faceSize(samples);
  } finally {
    finder.close();
  }
}
