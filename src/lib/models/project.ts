import { uid } from "@/lib/utils/id";
import { DEFAULT_FORMAT_ID, type SafeZoneKind } from "./formats";
import type { MusicPiece } from "./musicTrim";
import type { DocScript } from "@/lib/documentary/script";
import type { FilmTimeline } from "@/lib/documentary/timeline";
import type { CoverFont, CoverStyle } from "@/lib/coach/coverArt";

export const PROJECT_VERSION = 1;

export type NativeTransitionType =
  | "none"
  | "fade"
  | "fadeblack"
  | "fadewhite"
  | "wipeleft"
  | "wiperight"
  | "wipeup"
  | "wipedown"
  | "slideleft"
  | "slideright"
  | "slideup"
  | "slidedown";

/** Native xfade transitions plus GPU shader transitions (`glsl:*`). */
export type TransitionType = NativeTransitionType | `glsl:${string}`;

export const TRANSITIONS: { id: TransitionType; name: string }[] = [
  { id: "none", name: "Cut" },
  { id: "fade", name: "Crossfade" },
  { id: "fadeblack", name: "Fade through black" },
  { id: "fadewhite", name: "Fade through white" },
  { id: "wipeleft", name: "Wipe left" },
  { id: "wiperight", name: "Wipe right" },
  { id: "wipeup", name: "Wipe up" },
  { id: "wipedown", name: "Wipe down" },
  { id: "slideleft", name: "Slide left" },
  { id: "slideright", name: "Slide right" },
  { id: "slideup", name: "Slide up" },
  { id: "slidedown", name: "Slide down" },
  { id: "glsl:crosszoom", name: "Cross zoom (GPU)" },
  { id: "glsl:radial", name: "Radial sweep (GPU)" },
  { id: "glsl:directionalwarp", name: "Directional warp (GPU)" },
  { id: "glsl:glitch", name: "Glitch (GPU)" },
  { id: "glsl:circleopen", name: "Circle open (GPU)" },
  { id: "glsl:pixelize", name: "Pixelize (GPU)" },
  { id: "glsl:swirl", name: "Swirl (GPU)" },
  { id: "glsl:cube", name: "Cube (GPU)" },
  { id: "glsl:dreamy", name: "Dreamy waves (GPU)" },
  { id: "glsl:ripple", name: "Ripple (GPU)" },
];

export interface Keyframe {
  /** Time in seconds (source time for clips, project time for overlays). */
  t: number;
  x: number;
  y: number;
}

/** Motion-tracked path an overlay follows, plus its offset from the tracked point. */
export interface MotionTrack {
  keyframes: Keyframe[];
  offset: { x: number; y: number };
}

/** Animated pan (auto-reframe) keyed on clip source time. */
export interface Reframe {
  keyframes: Keyframe[];
  label?: string;
  /** Where the user moved the picture from the followed path, as a fraction of the frame size. */
  offset?: { x: number; y: number };
  /** The clip's zoom when the path was made. The path is scaled when the zoom changes afterwards, so the person stays centred. */
  zoom?: number;
}

/** What the import learned about a clip's own sound (see lib/media/import.ts). */
export type AudioStatus = "ok" | "none" | "failed";

/** Any new asset reference on Clip, Overlay, Voiceover or MusicTrack must also be handled in remapAssetIds. */
export interface Clip {
  id: string;
  /** Key of the source video Blob in IndexedDB. */
  assetId: string;
  name: string;
  /** Source duration in seconds. */
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  /**
   * What the import found about the sound: "ok" (read fine), "none" (no audio track),
   * "failed" (the file has an audio track the browser could not read). Absent on clips
   * saved before this existed; `hasAudio` says what those mean.
   */
  audioStatus?: AudioStatus;
  /** Why the audio track could not be read, kept for the clip's tooltip. */
  audioError?: string;
  /** The import could not build the preview strip (filmstrip). The clip still plays and exports. */
  previewUnavailable?: boolean;
  inPoint: number;
  outPoint: number;
  /** Playback speed 0.25x to 4x. */
  speed: number;
  /** Keep the voice pitch when changing speed (atempo) or shift it (asetrate). */
  preservePitch: boolean;
  /** Crop zoom relative to a "cover" fit of the frame: 0.5x (or the Fit value, when lower) to 4x. */
  zoom: number;
  /** Pan offset as a fraction of the frame size, -1..1. */
  pan: { x: number; y: number };
  /** Clip audio gain 0..2. */
  volume: number;
  /** Colour of the bands shown when the picture does not cover the frame. */
  background: string;
  /** Transition into the next clip. */
  transition: { type: TransitionType; duration: number };
  /** Replacement audio (e.g. denoised WAV) that plays instead of the clip's own track. */
  audioAssetId?: string | null;
  audioLabel?: string | null;
  /** Animated pan produced by auto-reframing. */
  reframe?: Reframe | null;
  /** Audio enhancement preset (see lib/audio/fx.ts). */
  audioFx?: "none" | "voice" | "podcast" | "loud" | "music";
  /** Made from a picture (flyer, photo): a silent video of one frame, whose length can be changed (lib/media/stillLength.ts). */
  still?: boolean;
  /** Frequencies (Hz) of mic-feedback tones notched out of the clip's audio (see lib/audio/feedback.ts). Empty or absent: none. */
  feedbackNotches?: number[];
  /** Colour grade: optional 3D LUT asset plus ffmpeg-eq style adjustments. */
  look?: ClipLook | null;
  /** Subject cut-out masks produced by the matting pass. */
  matte?: ClipMatte | null;
  /** A watermark was removed (lib/watermark): `assetId` is the cleaned copy and `from` the original video, kept so it can be put back. */
  markFix?: { from: string; box: { x: number; y: number; w: number; h: number } } | null;
}

export interface ClipMatte {
  assetId: string;
  width: number;
  height: number;
  fps: number;
  count: number;
  /** Source range the masks were computed for. */
  inPoint: number;
  outPoint: number;
}

export interface ClipLook {
  lutAssetId: string | null;
  lutName: string | null;
  /** -1..1, 0 = neutral (ffmpeg eq brightness). */
  brightness: number;
  /** 0..2, 1 = neutral. */
  contrast: number;
  /** 0..3, 1 = neutral. */
  saturation: number;
  /** -1 cooler..1 warmer; 0 or missing = as filmed. */
  warmth?: number;
}

export const NEUTRAL_LOOK: ClipLook = { lutAssetId: null, lutName: null, brightness: 0, contrast: 1, saturation: 1 };

export function isNeutralLook(look: ClipLook | null | undefined): boolean {
  return !look || (!look.lutAssetId && Math.abs(look.brightness) < 1e-3 && Math.abs(look.contrast - 1) < 1e-3 && Math.abs(look.saturation - 1) < 1e-3 && Math.abs(look.warmth ?? 0) < 1e-3);
}

export interface WordTiming {
  text: string;
  start: number;
  end: number;
}

export interface CaptionCue {
  id: string;
  /** Project timeline seconds. */
  start: number;
  end: number;
  text: string;
  translatedText?: string;
  /** Word timings (project timeline) used for the active-word highlight. */
  words?: WordTiming[];
  /** Detached position (fractions of the frame). Null = follows the global style position. */
  anchor?: { x: number; y: number } | null;
  /** Speaker index from diarization (0-based), when known. */
  speaker?: number;
  /** One word shown bigger and in the accent colour. `index` is its place among the words; `text` the bare word. */
  keyWord?: { text: string; index: number } | null;
}

export type FontKey =
  | "inter"
  | "montserrat"
  | "bangers"
  | "playfair"
  | "bebas"
  | "courier"
  | "marker"
  | "grotesk";

export interface TextOverlay {
  id: string;
  kind: "text";
  variant: "title" | "banner";
  text: string;
  start: number;
  end: number;
  /** Centre position as fractions of the frame. */
  x: number;
  y: number;
  /** Font size as a fraction of the frame height. */
  fontSize: number;
  fontFamily: FontKey;
  color: string;
  background: string | null;
  bold: boolean;
  italic: boolean;
  align: "left" | "center" | "right";
  opacity: number;
  rotation: number;
  /** Max text width as a fraction of the frame width. */
  maxWidth: number;
  track?: MotionTrack | null;
  /** Entrance animation (rendered per frame; exported through the compositor). */
  animation?: TextAnimation;
  layer?: OverlayLayer;
  /** One of the cover's word styles (outline, glow, 3D, box…). When set, color and background are not used. */
  wordStyle?: CoverStyle;
  /** One of the cover-only fonts. When set, it is used instead of fontFamily. */
  wordFont?: CoverFont;
  /** Show the words in capitals; the stored text is unchanged. */
  uppercase?: boolean;
  /** the yellow sticker look: box hugs the words, hard shadow under it */
  boxLook?: "sticker";
  /** small tag drawn at the sticker's lower right corner (a brand name) */
  tag?: string;
}

export type TextAnimation = "none" | "pop" | "typewriter" | "slide" | "bounce";
/** "behind" draws under the (matted) video, "front" above it. */
export type OverlayLayer = "front" | "behind";

export interface ImageOverlay {
  id: string;
  kind: "image";
  assetId: string;
  name: string;
  start: number;
  end: number;
  x: number;
  y: number;
  /** Width as a fraction of the frame width. Height follows the aspect ratio. */
  width: number;
  aspect: number;
  opacity: number;
  rotation: number;
  track?: MotionTrack | null;
  layer?: OverlayLayer;
}

export interface LottieOverlay {
  id: string;
  kind: "lottie";
  assetId: string;
  name: string;
  start: number;
  end: number;
  x: number;
  y: number;
  width: number;
  aspect: number;
  opacity: number;
  rotation: number;
  loop: boolean;
  speed: number;
  track?: MotionTrack | null;
  layer?: OverlayLayer;
}

export type Overlay = TextOverlay | ImageOverlay | LottieOverlay;

export function createLottieOverlay(init: Pick<LottieOverlay, "assetId" | "name">, start: number, end: number): LottieOverlay {
  return { id: uid("lot"), kind: "lottie", start, end, x: 0.5, y: 0.5, width: 0.5, aspect: 1, opacity: 1, rotation: 0, loop: true, speed: 1, ...init };
}

/** Generated (TTS) voice-over or sound effect placed on the timeline. */
export interface Voiceover {
  id: string;
  kind?: "voice" | "sfx";
  assetId: string;
  name: string;
  text: string;
  start: number;
  duration: number;
  volume: number;
  language?: string;
}

export interface MusicTrack {
  assetId: string;
  name: string;
  duration: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  /** Seconds trimmed from the head of the music file. */
  startOffset: number;
  /** Seconds trimmed from the tail of the music file (absent or 0: the song plays to its end). A trimmed tail does not loop. */
  endTrim?: number;
  /** Set once the song is cut: the stretches of the file that play back to back (see lib/models/musicTrim.ts). Absent: one stretch. */
  pieces?: MusicPiece[];
  /** Lower the music while someone talks (see lib/audio/duck.ts). Absent: off. */
  duck?: boolean;
  loop: boolean;
  /** Attribution for a track found through a Creative Commons library (optional, absent for the user's own files). */
  credit?: { title: string; artist: string; license: string; licenseUrl: string | null; pageUrl: string; source: "openverse" } | null;
  /** Seconds on the timeline where this track begins (absent: 0). Only set on the second track. */
  startAt?: number;
}

export interface SubtitleStyle {
  presetId: string;
  /** Multiplier on the preset's font size. */
  sizeScale: number;
  /** Vertical anchor of the caption group as a fraction of the frame height. */
  y: number;
  x: number;
  accentColor: string | null;
  textColor: string | null;
  highlight: boolean;
  uppercase: boolean | null;
  /** Max caption width as a fraction of the frame width. */
  maxWidth: number;
  /** Colour captions per detected speaker. */
  speakerColors: boolean;
  /** Append keyword emoji (null = preset default). */
  emoji: boolean | null;
}

export interface CaptionSettings {
  visible: boolean;
  showTranslated: boolean;
  sourceLanguage: string;
  targetLanguage: string;
}

/** Metadata carried by a reel cut out of a longer source project. */
export interface ReelInfo {
  index: number;
  title: string;
  score: number;
  hook?: string;
  /** Range in the source project's timeline, seconds: what the reel shows. */
  start: number;
  end: number;
  /**
   * Range of the source timeline the reel's media file covers, seconds. Wider
   * than start..end by the slack cut on each side so the reel can be stretched
   * on the timeline. Absent on reels cut before slack existed: their media is
   * exactly start..end.
   */
  media?: { start: number; end: number };
  /**
   * Source file seconds minus the source timeline seconds above, when those
   * were written. Trimming the source moves its timeline under them;
   * reelOnSource uses this to bring them back. Absent on reels cut before it
   * existed: their ranges are taken as they stand.
   */
  sourceOffset?: number;
  /** The source's video file the reel was cut from; set together with sourceOffset. */
  sourceAssetId?: string;
  /** True from when the reel project is created until its video is in it. */
  unfilled?: boolean;
  /** How the picture was framed when the reel was cut; absent on older reels or when the person could not be followed. */
  framing?: "waist" | "full" | "wide";
  /** Set on reels made from the TikTok Reels panel; absent means an ordinary (Instagram) reel. */
  platform?: "tiktok";
}

/** The post written for the video: what to paste when it is shared. */
export interface PostDraft {
  title: string;
  caption: string;
  hashtags: string[];
}

/** Set on a project made from a documentary film: what the editor's chat needs to answer questions about it. */
export interface ProjectDocumentary {
  /** The film's video file among the project's assets; a clip with this assetId is the film. */
  assetId: string;
  script: DocScript;
  timeline: FilmTimeline;
  /** The original video's transcript, already shortened for the chat. */
  transcript: string;
  /** The narrator voice id the film was made with. Absent on projects saved before this was recorded. */
  voice?: string;
  /** Which look the film was made with. Absent on projects saved before this was recorded. */
  style?: "documentary" | "animation";
}

/** The imported video that sits on top of the main video (VIDEO 02 / AUDIO 02 on the timeline). */
export interface UpperClip {
  /** Same shape as a main clip: source asset, in/out points, speed, volume. */
  clip: Clip;
  /** Where it starts on the project timeline, in seconds (0 or more). */
  start: number;
  /** Mutes the sound of the second layer (AUDIO 02). */
  muted?: boolean;
}

export interface VideoProject {
  id: string;
  version: number;
  name: string;
  createdAt: number;
  updatedAt: number;
  formatId: string;
  clips: Clip[];
  cues: CaptionCue[];
  overlays: Overlay[];
  voiceovers: Voiceover[];
  music: MusicTrack | null;
  /** A second song with its own start, level and fades. Absent: none. */
  music2?: MusicTrack | null;
  /** Layer 2 pieces (VIDEO 02 / AUDIO 02), each a cut of one imported video placed on the timeline; gaps between them show VIDEO 01. */
  uppers?: UpperClip[];
  /** Mutes the sound of every clip in the main VIDEO 01 / AUDIO 01 lane (music and voiceovers are unaffected). */
  muteMain?: boolean;
  subtitleStyle: SubtitleStyle;
  captions: CaptionSettings;
  safeZone: SafeZoneKind;
  /** The title, caption and hashtags for sharing the video. */
  post?: PostDraft;
  /** Set on reels: the project this one was cut from. */
  sourceProjectId?: string;
  /** Set on reels: how it was picked. */
  reel?: ReelInfo | null;
  /** Set when the project was opened from a finished documentary. */
  documentary?: ProjectDocumentary;
}

export const SPEED_MIN = 0.25;
export const SPEED_MAX = 4;
export const ZOOM_MIN = 0.5;
/** Size ranges shared by the canvas resize handles and the panel sliders, so the two can never disagree. */
export const OVERLAY_WIDTH_RANGE = { min: 0.05, max: 3, step: 0.005 } as const;
export const TEXT_FONT_SIZE_RANGE = { min: 0.015, max: 0.3, step: 0.001 } as const;
export const SUBTITLE_SCALE_RANGE = { min: 0.5, max: 3, step: 0.01 } as const;
export const ZOOM_MAX = 4;

export function createProject(partial: Partial<VideoProject> = {}): VideoProject {
  const now = Date.now();
  const formatId = partial.formatId ?? DEFAULT_FORMAT_ID;
  return {
    id: uid("prj"),
    version: PROJECT_VERSION,
    name: "Untitled reel",
    createdAt: now,
    updatedAt: now,
    formatId,
    clips: [],
    cues: [],
    overlays: [],
    voiceovers: [],
    music: null,
    subtitleStyle: defaultSubtitleStyle(),
    captions: { visible: true, showTranslated: false, sourceLanguage: "en", targetLanguage: "es" },
    // The guide is opt-in: the Safe zone button turns on the mask the format suggests.
    safeZone: "none",
    ...partial,
  };
}

export function defaultSubtitleStyle(): SubtitleStyle {
  return {
    presetId: "clean",
    sizeScale: 1,
    y: 0.72,
    x: 0.5,
    accentColor: null,
    textColor: null,
    highlight: true,
    uppercase: null,
    maxWidth: 0.86,
    speakerColors: false,
    emoji: null,
  };
}

/**
 * Returns a copy of the project with fn applied to every asset reference: clip
 * video, replacement audio, LUT and matte, image and Lottie overlays,
 * voice-overs and sound effects, and music. The single place that knows where
 * assets are referenced; collectAssetIds, cleanup, backup restore and project
 * duplication all go through it.
 */
export function remapAssetIds(project: VideoProject, fn: (id: string) => string): VideoProject {
  return {
    ...project,
    clips: project.clips.map((c) => ({
      ...c,
      assetId: fn(c.assetId),
      ...(c.audioAssetId ? { audioAssetId: fn(c.audioAssetId) } : {}),
      ...(c.look?.lutAssetId ? { look: { ...c.look, lutAssetId: fn(c.look.lutAssetId) } } : {}),
      ...(c.matte ? { matte: { ...c.matte, assetId: fn(c.matte.assetId) } } : {}),
      ...(c.markFix ? { markFix: { ...c.markFix, from: fn(c.markFix.from) } } : {}),
    })),
    overlays: project.overlays.map((o) => ("assetId" in o ? { ...o, assetId: fn(o.assetId) } : o)),
    voiceovers: project.voiceovers.map((v) => ({ ...v, assetId: fn(v.assetId) })),
    music: project.music ? { ...project.music, assetId: fn(project.music.assetId) } : project.music,
    ...(project.music2 ? { music2: { ...project.music2, assetId: fn(project.music2.assetId) } } : {}),
    ...(project.uppers
      ? {
          uppers: project.uppers.map((u) => ({
            ...u,
            clip: {
              ...u.clip,
              assetId: fn(u.clip.assetId),
              ...(u.clip.audioAssetId ? { audioAssetId: fn(u.clip.audioAssetId) } : {}),
              ...(u.clip.markFix ? { markFix: { ...u.clip.markFix, from: fn(u.clip.markFix.from) } } : {}),
            },
          })),
        }
      : {}),
  };
}

/** Every asset id the project references. */
export function collectAssetIds(project: VideoProject): Set<string> {
  const ids = new Set<string>();
  remapAssetIds(project, (id) => (ids.add(id), id));
  return ids;
}

/** Stored assets of a project that nothing references and no import in flight is about to use. */
export function unusedAssetIds(assetIds: string[], project: VideoProject, pending: Iterable<string> = []): string[] {
  const keep = collectAssetIds(project);
  for (const id of pending) keep.add(id);
  return assetIds.filter((id) => !keep.has(id));
}

export function createClip(
  init: Pick<Clip, "assetId" | "name" | "duration" | "width" | "height" | "hasAudio"> &
    Partial<Pick<Clip, "audioStatus" | "audioError" | "previewUnavailable">>,
): Clip {
  return {
    id: uid("clip"),
    inPoint: 0,
    outPoint: init.duration,
    speed: 1,
    preservePitch: true,
    zoom: 1,
    pan: { x: 0, y: 0 },
    volume: 1,
    background: "#000000",
    transition: { type: "none", duration: 0.5 },
    ...init,
  };
}

export function createTextOverlay(variant: "title" | "banner", start: number, end: number): TextOverlay {
  const isTitle = variant === "title";
  return {
    id: uid("txt"),
    kind: "text",
    variant,
    text: isTitle ? "Your title" : "Banner text",
    start,
    end,
    x: 0.5,
    y: isTitle ? 0.22 : 0.86,
    fontSize: isTitle ? 0.05 : 0.03,
    fontFamily: isTitle ? "montserrat" : "inter",
    color: "#ffffff",
    background: isTitle ? null : "#ef4444",
    bold: true,
    italic: false,
    align: "center",
    opacity: 1,
    rotation: 0,
    maxWidth: isTitle ? 0.85 : 1,
  };
}

export function createImageOverlay(
  init: Pick<ImageOverlay, "assetId" | "name" | "aspect">,
  start: number,
  end: number,
): ImageOverlay {
  return {
    id: uid("img"),
    kind: "image",
    start,
    end,
    x: 0.5,
    y: 0.4,
    width: 0.4,
    opacity: 1,
    rotation: 0,
    ...init,
  };
}

/** Upgrades older stored projects so every field exists. */
export function normalizeProject(raw: VideoProject): VideoProject {
  const base = createProject();
  const project: VideoProject = { ...base, ...raw };
  project.subtitleStyle = { ...base.subtitleStyle, ...(raw.subtitleStyle ?? {}) };
  project.captions = { ...base.captions, ...(raw.captions ?? {}) };
  project.clips = (raw.clips ?? []).map((c) => ({
    ...createClip({ assetId: c.assetId, name: c.name, duration: c.duration, width: c.width, height: c.height, hasAudio: c.hasAudio ?? true }),
    ...c,
    pan: c.pan ?? { x: 0, y: 0 },
    background: c.background ?? "#000000",
    audioFx: c.audioFx ?? "none",
    look: c.look ?? null,
    matte: c.matte ?? null,
    transition: c.transition ?? { type: "none", duration: 0.5 },
  }));
  project.cues = raw.cues ?? [];
  project.overlays = raw.overlays ?? [];
  project.voiceovers = raw.voiceovers ?? [];
  project.music = raw.music ?? null;
  cleanMusicPieces(project.music);
  if (raw.music2 !== undefined) {
    project.music2 = raw.music2;
    cleanMusicPieces(project.music2);
    if (project.music2 && project.music2.startAt !== undefined) {
      if (!Number.isFinite(project.music2.startAt) || project.music2.startAt <= 0) {
        delete project.music2.startAt;
      }
    }
  }
  const legacyUpper = (raw as { upper?: UpperClip | null }).upper;
  project.uppers = Array.isArray(raw.uppers) ? raw.uppers : legacyUpper ? [legacyUpper] : [];
  delete (project as { upper?: unknown }).upper;
  if (raw.muteMain === true) project.muteMain = true;
  else delete project.muteMain;
  return project;
}

function cleanMusicPieces(track: MusicTrack | null | undefined): void {
  if (!track?.pieces) return;
  const d = track.duration;
  const ok = track.pieces.filter((p) => Number.isFinite(p.from) && Number.isFinite(p.to) && p.from >= 0 && p.to > p.from && p.to <= d + 0.01);
  if (ok.length >= 2) track.pieces = ok;
  else delete track.pieces;
}

/** Linear interpolation along keyframes (clamped at both ends). */
export function positionAt(keyframes: Keyframe[], t: number): { x: number; y: number } {
  if (!keyframes.length) return { x: 0, y: 0 };
  if (t <= keyframes[0].t) return { x: keyframes[0].x, y: keyframes[0].y };
  const last = keyframes[keyframes.length - 1];
  if (t >= last.t) return { x: last.x, y: last.y };
  let lo = 0;
  let hi = keyframes.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (keyframes[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = keyframes[lo];
  const b = keyframes[hi];
  const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

/** Centre of an overlay at project time `t` (follows its motion track when present). */
export function overlayCenter(ov: Overlay, t: number): { x: number; y: number } {
  if (ov.track && ov.track.keyframes.length) {
    const p = positionAt(ov.track.keyframes, t);
    return { x: p.x + ov.track.offset.x, y: p.y + ov.track.offset.y };
  }
  return { x: ov.x, y: ov.y };
}

/** Pan of a clip at a given source time (auto-reframe keyframes, plus the user's offset, override the static pan). */
export function clipPanAt(clip: Clip, sourceTime: number): { x: number; y: number } {
  if (clip.reframe && clip.reframe.keyframes.length) {
    const p = positionAt(clip.reframe.keyframes, sourceTime);
    const off = clip.reframe.offset;
    const made = clip.reframe.zoom;
    const k = made && made > 0 ? clip.zoom / made : 1;
    if (k === 1) return off ? { x: p.x + off.x, y: p.y + off.y } : p;
    return { x: p.x * k + (off?.x ?? 0), y: p.y * k + (off?.y ?? 0) };
  }
  return clip.pan;
}

/** The pan the user moves by hand: the offset from the followed path while the clip follows a face, else the static pan. */
export function manualPan(clip: Clip): { x: number; y: number } {
  if (clip.reframe && clip.reframe.keyframes.length) return clip.reframe.offset ?? { x: 0, y: 0 };
  return clip.pan;
}

export function setManualPan(clip: Clip, pan: { x: number; y: number }): void {
  if (clip.reframe && clip.reframe.keyframes.length) clip.reframe.offset = pan;
  else clip.pan = pan;
}
