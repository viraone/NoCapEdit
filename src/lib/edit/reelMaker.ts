/**
 * Turns the local AI's highlights into finished reels: each pick becomes its
 * own small project (source clip re-encoded to that range plus REEL_HANDLE
 * seconds of slack on each side, captions carried over and shifted, the
 * source's frame format and caption style, and the picture following the
 * face, as the Reframe tool does) tagged with the source project's id so the Subtitles panel can
 * list them under "Reels". The slack lets the reel's clip be dragged out on
 * the timeline; reelStretch cuts more from the source past it.
 */
import { createClip, createProject, type CaptionCue, type Clip, type ReelInfo, type VideoProject } from "@/lib/models/project";
import { getFormat } from "@/lib/models/formats";
import { layoutClips, locateFrame, reelOnSource, reelOrigin, toSourceTime } from "@/lib/models/timeline";
import { fitZoom } from "@/lib/models/clipOps";
import { deleteProject, getAsset, listProjects, saveProject } from "@/lib/storage/db";
import { importVideo, updateProjectThumbnail } from "@/lib/media/import";
import { FFmpegHungError, ffmpegEngine } from "@/lib/ffmpegEngine";
import { withDeadline } from "@/lib/ffmpeg/deadline";
import { autoReframeWaistUp, createDetectorSession, type DetectorSession } from "@/lib/tracking/autoReframe";
import type { ReelFraming } from "@/lib/tracking/framing";
import { activeModel, findAiHighlights, type AiSettings } from "./aiHighlights";
import type { Highlight } from "./highlights";
import { uid } from "@/lib/utils/id";
import { cutCueToWindow } from "@/lib/captions/clipText";
import { reelCaptionSettings } from "@/lib/edit/reelSubtitles";
import { quickCut, type CutMethod } from "@/lib/edit/quickCut";
import type { RunTimer, ReelTimer, ReelPart } from "@/lib/edit/runTimes";
import { planPunchIns, tightZoom, splitForPunchIns } from "@/lib/edit/punchIns";
import { findLaughs } from "@/lib/recap/findLaughs";
import { reelFormatId, reelsFor, type ReelPlatform } from "@/lib/edit/reelPlatform";
import { isTikTok } from "@/lib/coach/audience";
import { moveTextIntoBox } from "@/lib/coach/safeBox";

function timed<T>(timer: ReelTimer | undefined, name: ReelPart, work: () => Promise<T>): Promise<T> {
  return timer ? timer.part(name, work) : work();
}

function timedStep<T>(timer: RunTimer | undefined, name: string, work: () => Promise<T>): Promise<T> {
  return timer ? timer.step(name, work) : work();
}

/** Count and length the user last chose, shared by the Reels and Subtitles panels. */
export interface ReelSettings {
  count: 3 | 5 | 8 | 12 | 15 | 20;
  targetSeconds: 15 | 30 | 60;
}
export const REEL_COUNTS: ReelSettings["count"][] = [3, 5, 8, 12, 15, 20];
const REEL_SETTINGS_KEY = "reelflow.reels";
/** Bumped when the default count changes, so a count saved under the old default is reset once. */
const REEL_SETTINGS_VERSION = 4;
export const DEFAULT_REEL_SETTINGS: ReelSettings = { count: 20, targetSeconds: 30 };

export function loadReelSettings(): ReelSettings {
  try {
    const raw = localStorage.getItem(REEL_SETTINGS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<ReelSettings> & { v?: number }) : {};
    const current = parsed.v === REEL_SETTINGS_VERSION;
    return {
      count: current && REEL_COUNTS.includes(parsed.count as ReelSettings["count"]) ? (parsed.count as ReelSettings["count"]) : DEFAULT_REEL_SETTINGS.count,
      targetSeconds: [15, 30, 60].includes(parsed.targetSeconds as number) ? (parsed.targetSeconds as ReelSettings["targetSeconds"]) : DEFAULT_REEL_SETTINGS.targetSeconds,
    };
  } catch {
    return { ...DEFAULT_REEL_SETTINGS };
  }
}

export function saveReelSettings(settings: ReelSettings): void {
  try {
    localStorage.setItem(REEL_SETTINGS_KEY, JSON.stringify({ ...settings, v: REEL_SETTINGS_VERSION }));
  } catch {
    /* storage unavailable */
  }
}

/** Air kept before the first word and after the last, seconds. */
export const REEL_PADDING = 0.4;

/** Widens a range by the padding, inside [0, total]. */
export function padRange(start: number, end: number, total: number, padding = REEL_PADDING): { start: number; end: number } {
  return { start: Math.max(0, start - padding), end: Math.min(total, end + padding) };
}

/**
 * Slack cut on each side of a reel, seconds: the media file holds this much
 * of the source before and after what the reel shows, so its clip can be
 * dragged out on the timeline without going back to the source. Past it the
 * reel is cut again (see reelStretch).
 */
export const REEL_HANDLE = 10;

/** The media window for a shown range: the range plus the slack on each side, inside the source clip's bounds. */
export function mediaWindow(range: { start: number; end: number }, bounds: { start: number; end: number }, handle = REEL_HANDLE): { start: number; end: number } {
  return { start: Math.max(bounds.start, range.start - handle), end: Math.min(bounds.end, range.end + handle) };
}

/** Cues that fall inside the range, shifted so the range starts at 0 and clipped to it. */
export function cuesForRange(cues: CaptionCue[], start: number, end: number): CaptionCue[] {
  const out: CaptionCue[] = [];
  for (const c of cues) {
    if (c.end <= start || c.start >= end) continue;
    const cut = cutCueToWindow(c, start, 0, end - start);
    if (!cut) continue;
    const copy = structuredClone(c);
    copy.id = uid("cue");
    copy.start = Math.max(0, c.start - start);
    copy.end = Math.min(end - start, c.end - start);
    copy.text = cut.text;
    copy.words = cut.words;
    if (cut.text !== c.text) delete copy.translatedText;
    if (copy.end - copy.start >= 0.15) out.push(copy);
  }
  return out;
}

/** True when the range overlaps a reel that already exists for the source. */
export function overlapsExisting(start: number, end: number, existing: Pick<ReelInfo, "start" | "end">[]): boolean {
  const len = end - start;
  return existing.some((r) => Math.min(end, r.end) - Math.max(start, r.start) > len * 0.5);
}

/** A moment is usable only when at least this many seconds of it lie inside the video. */
export const MIN_MOMENT_SECONDS = 1;

/** True when enough of the moment (start, end on the project's timeline) lies inside the video, which runs from 0 to `total`. */
export function momentFitsVideo(start: number, end: number, total: number): boolean {
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(total)) return false;
  const inside = Math.min(end, total) - Math.max(start, 0);
  return inside >= MIN_MOMENT_SECONDS;
}

export function reelName(sourceName: string, index: number, title: string): string {
  const t = title.trim().replace(/\s+/g, " ").slice(0, 60);
  return `${sourceName} · Reel ${index} · ${t || "Untitled"}`;
}

/** A reel project whose cut never finished: it was created, but no clip landed in it. */
export function isEmptyReel(p: Pick<VideoProject, "reel" | "clips">): boolean {
  return !!p.reel && p.clips.length === 0;
}

/** True only when the reel is empty AND was marked as never filled (abandoned). */
export function isAbandonedReel(p: VideoProject): boolean {
  return isEmptyReel(p) && p.reel?.unfilled === true;
}

/** Reels already cut from `sourceId`, in order. */
export async function listReels(sourceId: string): Promise<VideoProject[]> {
  const all = await listProjects();
  const source = all.find((p) => p.id === sourceId);
  return all
    .filter((p) => p.sourceProjectId === sourceId && p.reel)
    .map((p) => (source ? { ...p, reel: reelOnSource(p.reel!, source.clips) } : p))
    .sort((a, b) => (a.reel!.index ?? 0) - (b.reel!.index ?? 0));
}

/** What the reel maker is doing right now, for the Reels panel's progress card. */
export interface ReelProgress {
  /** The step in plain words ("Cutting the video", "Following the face"). */
  stage: string;
  /** More about the step ("Scanning 25 s of 29 s · face seen in 12 frames"), when there is any. */
  detail?: string;
  /** How far the step has got, 0..1, or null when unknown. */
  progress: number | null;
  /** The reel being cut, when one is: its place in this run and its title. */
  reel?: { n: number; of: number; title: string };
}
export type ReelProgressFn = (p: ReelProgress) => void;

export interface MakeReelsOptions {
  project: VideoProject;
  count: number;
  targetSeconds: number;
  settings: AiSettings;
  onProgress?: ReelProgressFn;
  signal?: AbortSignal;
  timer?: RunTimer;
  punchIns?: boolean;
  framing?: ReelFraming;
  platform?: ReelPlatform;
}

export interface MakeReelsResult {
  made: VideoProject[];
  skipped: number;
  found: number;
  /** Reels made without face following because the person detector would not load. */
  unfollowed: number;
  /** Reels whose waist-up framing was capped because the source was too small to reach the target sharply. */
  tightLimited: number;
  /** Reels that got punch-ins on the laughs. */
  punchedIn: number;
  /** Reels where the punch-ins option was on but the laugh step failed. */
  punchInsFailed: number;
  /** Moments the model named that lie past the end of the video (or have no usable length); no reel is made for them. */
  pastEnd?: number;
}

const abortError = () => new DOMException("Cancelled", "AbortError");

export interface TrimMediaOptions {
  signal?: AbortSignal;
  /** Share of the cut done so far, 0..1, from ffmpeg's time reports. */
  onProgress?: (fraction: number) => void;
  /** The engine stalled and the cut is starting over on a fresh one. */
  onRetry?: () => void;
  /** Engine start-up messages ("Loading video engine", and a fallback to the standard engine). */
  onStatus?: (message: string) => void;
  /** Called with the method that produced the result. */
  onMethod?: (m: CutMethod) => void;
}

/** Longest the worker may take to hand back a finished cut, and to answer each housekeeping call after it. */
const READ_CUT_SECONDS = 90;
const HOUSEKEEPING_SECONDS = 20;

/**
 * Re-encodes one range of a clip's source file into a small MP4 at the source resolution. Cancelling stops ffmpeg at once.
 * A stalled engine (it never starts, goes silent, or stops answering) is recycled and the cut tried once more on a fresh one,
 * single-threaded when the threaded engine was the one that stalled; a second stall is an error, never an endless wait.
 */
export async function trimMedia(blob: Blob, sourceStart: number, seconds: number, o: TrimMediaOptions = {}): Promise<Blob> {
  const isDesktop = typeof window !== "undefined" && !!(window as { nocapDesktop?: { ffmpeg?: unknown } }).nocapDesktop?.ffmpeg;
  if (!isDesktop) {
    const result = await quickCut(blob, sourceStart, seconds, {
      signal: o.signal,
      onProgress: o.onProgress,
    });
    if (result) {
      o.onMethod?.(result.method);
      return result.blob;
    }
  }
  try {
    const blobOut = await trimMediaOnce(blob, sourceStart, seconds, o);
    o.onMethod?.("ffmpeg");
    return blobOut;
  } catch (e) {
    if (!(e instanceof FFmpegHungError) || o.signal?.aborted) throw e;
    o.onRetry?.();
    const blobOut = await trimMediaOnce(blob, sourceStart, seconds, o);
    o.onMethod?.("ffmpeg");
    return blobOut;
  }
}

async function trimMediaOnce(blob: Blob, sourceStart: number, seconds: number, o: TrimMediaOptions): Promise<Blob> {
  const { signal, onProgress } = o;
  await ffmpegEngine.load(o.onStatus);
  const mounted = await withDeadline(ffmpegEngine.mountInputs([{ name: "reel_src.bin", blob }]), HOUSEKEEPING_SECONDS * 1000, () => ffmpegEngine.stalled("opening the video"));
  const out = `/reel_${Date.now().toString(36)}.mp4`;
  const onAbort = () => ffmpegEngine.cancel();
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    if (signal?.aborted) throw abortError();
    const code = await ffmpegEngine.exec(
      [
        "-hide_banner", "-y",
        "-ss", sourceStart.toFixed(3), "-t", seconds.toFixed(3), "-i", mounted.inputPath("reel_src.bin"),
        "-map", "0:v:0", "-map", "0:a:0?",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "160k", "-ar", "48000",
        "-movflags", "+faststart", out,
      ],
      onProgress && ((t) => onProgress(Math.min(1, t / Math.max(0.001, seconds)))),
    );
    if (signal?.aborted) throw abortError();
    if (code !== 0) throw new Error(`Could not cut the reel.\n${ffmpegEngine.recentLogs()}`);
    const data = (await withDeadline(ffmpegEngine.instance.readFile(out), READ_CUT_SECONDS * 1000, () => ffmpegEngine.stalled("reading the finished cut"))) as Uint8Array;
    return new Blob([new Uint8Array(data)], { type: "video/mp4" });
  } catch (e) {
    // A cancel terminates the worker, which surfaces as its own error; report the cancel instead.
    if (signal?.aborted) throw abortError();
    throw e;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    // Housekeeping must neither mask the real error nor wait on a worker that has gone quiet: past the limit, recycle it.
    const tidy = async () => {
      try {
        await ffmpegEngine.instance.deleteFile(out).catch(() => undefined);
      } catch {
        /* engine already recycled */
      }
      await mounted.release().catch(() => undefined);
    };
    await withDeadline(tidy(), HOUSEKEEPING_SECONDS * 1000, () => {
      ffmpegEngine.cancel();
      return new Error("cleanup stalled");
    }).catch(() => undefined);
  }
}

/** Cuts the reel's stored range out of the source into the reel project: media, framing, captions and thumbnail. */
async function fillReel(source: VideoProject, reel: VideoProject, o: Pick<MakeReelsOptions, "onProgress" | "signal" | "punchIns" | "framing"> & { detector?: DetectorSession; timer?: ReelTimer }): Promise<VideoProject> {
  const info = reel.reel!;
  const layouts = layoutClips(source.clips);
  // Reels are cut from a single clip: the one under the range's start.
  const loc = locateFrame(layouts, info.start + 0.01);
  if (!loc) throw new Error("The highlight is outside the timeline.");
  const layout = loc.primary;
  // What the reel shows, and the wider window the media file covers (slack on
  // each side, so the reel can be stretched on the timeline later).
  const shown = { start: info.start, end: Math.min(info.end, layout.end) };
  const covered = mediaWindow(shown, { start: layout.start, end: layout.end });
  const sourceStart = toSourceTime(layout, covered.start);
  const sourceEnd = toSourceTime(layout, covered.end);
  const seconds = Math.max(1, sourceEnd - sourceStart);
  const asset = await getAsset(layout.clip.assetId);
  if (!asset) throw new Error("The source video is missing from local storage.");

  const cutting = { stage: "Cutting the video", detail: `${Math.round(shown.end - shown.start)} s, plus room to stretch either end` };
  o.onProgress?.({ ...cutting, progress: null });
  // When the fast engine would not start the standard one does the cut, about ten times slower: say so.
  let engineNote = "";
  const media = await timed(o.timer, "cut", () => trimMedia(asset.blob, sourceStart, seconds, {
    signal: o.signal,
    onProgress: (f) => o.onProgress?.({ ...cutting, detail: cutting.detail + engineNote, progress: f }),
    onStatus: (m) => {
      if (/did not start/.test(m)) engineNote = " · the standard video engine is slower";
    },
    onRetry: () => o.onProgress?.({ stage: "The video engine stalled", detail: "Starting it again and retrying this cut", progress: null }),
    onMethod: (m) => o.timer?.method(m),
  }));
  if (o.signal?.aborted) throw abortError();

  const file = new File([media], `${reel.name.replace(/[\\/:*?"<>|]+/g, " ")}.mp4`, { type: "video/mp4" });
  const { clip, blob } = await timed(o.timer, "import", () => importVideo(file, reel.id, (m) => o.onProgress?.({ stage: m, progress: null })));
  const source0 = layout.clip;
  // The clip is trimmed to the shown range inside the media; the slack sits outside its in/out points.
  const inPoint = Math.min(shown.start - covered.start, Math.max(0, clip.duration - 0.1));
  const outPoint = Math.max(inPoint + 0.1, Math.min(clip.duration, shown.end - covered.start));
  const finished: Clip = { ...clip, inPoint, outPoint, ...(source0.look ? { look: structuredClone(source0.look) } : {}), background: source0.background };
  const frame = getFormat(reel.formatId);
  // Every reel follows the face, the same as the Reframe tool, so a reel never needs a second visit there.
  // A phone recording is already upright, but the comedian still moves; the tracker keeps them centred.
  const landscape = clip.width > clip.height && frame.height > frame.width;
  o.onProgress?.({ stage: "Following the face", progress: null });
  let unfollowed = false;
  let capped = false;
  try {
    const url = URL.createObjectURL(blob);
    try {
      const r = await timed(o.timer, "follow", () => autoReframeWaistUp({ videoUrl: url, clip: finished, frame: { width: frame.width, height: frame.height }, signal: o.signal, detector: o.detector, framing: o.framing, onProgress: (m, p) => o.onProgress?.({ stage: "Following the face", detail: m, progress: p }) }));
      finished.zoom = r.zoom;
      finished.reframe = { keyframes: r.keyframes, label: "Face tracking", zoom: r.zoom };
      capped = r.capped;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    if (e instanceof Error && e.name === "LoadFailedError") unfollowed = true;
    // No face found. A wide picture in a tall frame falls back to fitting the whole picture; any other stays as cut.
    if (landscape) finished.zoom = fitZoom({ width: clip.width, height: clip.height }, { width: frame.width, height: frame.height });
  }

  let pieces: Clip[] = [finished];
  let punched = false;
  let punchFailed = false;

  if (o.punchIns && finished.reframe) {
    const tight = tightZoom(finished.zoom, { width: finished.width, height: finished.height }, { width: frame.width, height: frame.height });
    if (tight !== null) {
      o.onProgress?.({ stage: "Finding the laughs", progress: null });
      try {
        const laughs = await findLaughs({ clips: [finished], signal: o.signal });
        const ranges = planPunchIns(laughs, (finished.outPoint - finished.inPoint) / finished.speed);
        if (ranges.length) {
          pieces = splitForPunchIns(finished, ranges, tight, () => uid("clip"));
          punched = true;
        }
      } catch (e) {
        if (o.signal?.aborted) throw e;
        punchFailed = true;
      }
    }
  }

  reel.clips = pieces;
  reel.cues = cuesForRange(source.cues, shown.start, shown.end);
  reel.reel = { ...info, ...reelOrigin(layout), end: shown.end, media: covered, framing: finished.reframe ? (o.framing ?? "waist") : undefined };
  if (reel.reel) delete reel.reel.unfilled;
  if (isTikTok(reel)) moveTextIntoBox(reel);
  await timed(o.timer, "finish", async () => {
    await saveProject(reel);
    await updateProjectThumbnail(reel.id, blob, inPoint + Math.min(1, (outPoint - inPoint) / 2));
  });
  return Object.assign(reel, { _unfollowed: unfollowed, _tightLimited: capped, _punched: punched, _punchFailed: punchFailed });
}

/** Builds one reel project from a highlight of the source project. A failed or cancelled cut leaves nothing behind. */
async function makeReel(source: VideoProject, h: Highlight, index: number, o: MakeReelsOptions, run: { n: number; of: number }, detector?: DetectorSession): Promise<VideoProject> {
  const layouts = layoutClips(source.clips);
  const total = layouts[layouts.length - 1].end;
  const { start, end } = padRange(h.start, h.end, total);
  const title = h.title ?? h.text.slice(0, 40);
  const reel = createProject({ name: reelName(source.name, index, title), formatId: reelFormatId(source.formatId, o.platform) });
  reel.safeZone = o.platform === "tiktok" && source.safeZone !== "none" ? "tiktok" : source.safeZone;
  reel.subtitleStyle = structuredClone(source.subtitleStyle);
  reel.captions = reelCaptionSettings(source);
  reel.sourceProjectId = source.id;
  const at = locateFrame(layouts, start + 0.01);
  reel.reel = { index, title, score: h.score, hook: h.hook, start, end, unfilled: true, ...(at ? reelOrigin(at.primary) : {}), ...(o.platform === "tiktok" ? { platform: "tiktok" as const } : {}) };
  await saveProject(reel);
  // Every step reports with this reel's place in the run, so the panel can say "Cutting reel 4 of 12".
  const onProgress: ReelProgressFn = (p) => o.onProgress?.({ ...p, reel: { n: run.n, of: run.of, title } });
  const reelTimer = o.timer?.reel(title);
  try {
    const result = await fillReel(source, reel, { signal: o.signal, onProgress, detector, timer: reelTimer, punchIns: o.punchIns, framing: o.framing });
    reelTimer?.done();
    return result;
  } catch (e) {
    await deleteProject(reel.id).catch(() => undefined);
    throw e;
  }
}

export interface RecutOptions {
  source: VideoProject;
  reel: VideoProject;
  onProgress?: ReelProgressFn;
  signal?: AbortSignal;
  punchIns?: boolean;
  framing?: ReelFraming;
}

/** Cuts an empty reel again from the range it remembers, without asking the model. */
export async function recutReel(o: RecutOptions): Promise<VideoProject> {
  if (!o.reel.reel || o.reel.sourceProjectId !== o.source.id) throw new Error("This project isn't a reel of that video.");
  if (!o.source.clips.length) throw new Error("The source video has no clips to cut from.");
  const reel = structuredClone(o.reel);
  reel.reel = reelOnSource(reel.reel!, o.source.clips);
  return fillReel(o.source, reel, { signal: o.signal, onProgress: o.onProgress, punchIns: o.punchIns, framing: o.framing });
}

/** Finds the best moments with the chosen model (Ollama by default) and cuts each into its own reel project. */
export async function makeReels(o: MakeReelsOptions): Promise<MakeReelsResult> {
  const { project } = o;
  if (!project.clips.length) throw new Error("Add a video first.");
  if (!project.cues.length) throw new Error("Generate captions first; the model reads the transcript.");
  o.onProgress?.({ stage: `Asking ${activeModel(o.settings)} for the ${o.count} best moments`, progress: null });
  const highlights = await timedStep(o.timer, "Picking moments", () => findAiHighlights(project.cues, {
    settings: o.settings,
    count: o.count,
    minSeconds: Math.max(8, Math.round(o.targetSeconds * 0.8)),
    maxSeconds: Math.round(o.targetSeconds * 1.2),
    signal: o.signal,
    onProgress: (m) => o.onProgress?.({ stage: m, progress: null }),
    ...(o.platform === "tiktok" ? { platform: "tiktok" as const } : {}),
  }));
  const listed = await listReels(project.id);
  const existing: VideoProject[] = [];
  for (const r of listed) {
    if (isAbandonedReel(r)) {
      await deleteProject(r.id).catch(() => undefined);
    } else {
      existing.push(r);
    }
  }
  let index = existing.reduce((m, r) => Math.max(m, r.reel?.index ?? 0), 0);
  const nonEmptyExisting = reelsFor(existing.filter((r) => !isEmptyReel(r)), o.platform);
  const made: VideoProject[] = [];
  let skipped = 0;
  let unfollowed = 0;
  let tightLimited = 0;
  let punchedIn = 0;
  let punchInsFailed = 0;
  let pastEnd = 0;
  const layouts = layoutClips(project.clips);
  const total = layouts[layouts.length - 1].end;
  const detector = createDetectorSession();
  const loop = async () => {
    for (const [i, h] of highlights.entries()) {
      if (o.signal?.aborted) throw abortError();
      if (!momentFitsVideo(h.start, h.end, total)) {
        pastEnd++;
        continue;
      }
      if (overlapsExisting(h.start, h.end, [...nonEmptyExisting, ...made].map((r) => r.reel!))) {
        skipped++;
        continue;
      }
      index++;
      const reel = await makeReel(project, h, index, o, { n: i + 1, of: highlights.length }, detector);
      if ((reel as { _unfollowed?: boolean })._unfollowed) unfollowed++;
      if ((reel as { _tightLimited?: boolean })._tightLimited) tightLimited++;
      if ((reel as { _punched?: boolean })._punched) punchedIn++;
      if ((reel as { _punchFailed?: boolean })._punchFailed) punchInsFailed++;
      made.push(reel);
    }
  };
  try {
    await timedStep(o.timer, "Cutting reels", loop);
  } finally {
    detector.close();
  }
  return { made, skipped, found: highlights.length, unfollowed, tightLimited, punchedIn, punchInsFailed, pastEnd };
}

/** Keeps helper types close to the module for callers. */
export type { Highlight };
export { createClip };
