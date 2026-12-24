/**
 * Pure builders for the ffmpeg command line. Kept free of browser APIs so the
 * graph construction is unit-testable.
 */
import type { ClipLayout } from "@/lib/models/timeline";
import type { Placement } from "@/lib/models/placement";
import { getGlTransition, isGlTransition } from "@/lib/gl/transitions";
import { hdrToSdrChain, type SourceColor } from "@/lib/ffmpegEngine";
import { audioFx } from "@/lib/audio/fx";
import { notchFilters } from "@/lib/audio/feedback";
import { isNeutralLook } from "@/lib/models/project";
import { warmthGains } from "@/lib/color/warmth";
import { duckFilters, type SpeechSpan } from "@/lib/audio/duck";

/** Maps a transition id to an ffmpeg xfade name (GPU shaders fall back to the nearest native effect). */
export function xfadeName(type: string): string {
  if (isGlTransition(type)) return getGlTransition(type)?.fallback ?? "fade";
  return type;
}

export interface ClipInputPlan {
  inputIndex: number;
  layout: ClipLayout;
  placement: Placement;
  source: { width: number; height: number };
  hasAudio: boolean;
  /** Input index of a replacement audio file (already seeked like the clip). */
  audioInputIndex?: number | null;
  /** Tone-map a 10-bit HDR source to SDR. */
  hdr?: boolean;
  /** The source's probed colour tags, so tone-mapping knows what it is converting from. */
  color?: SourceColor;
  /** Path of the clip's .cube LUT inside the worker FS, when it has one. */
  lutPath?: string | null;
}

/** Warmth, optional `lut3d` and `eq` filters for a clip's colour grade. */
export function lookFilters(c: ClipInputPlan): string[] {
  const look = c.layout.clip.look;
  if (isNeutralLook(look)) return [];
  const out: string[] = [];
  if (Math.abs(look?.warmth ?? 0) > 1e-3) {
    const gain = warmthGains(look?.warmth);
    out.push(`colorchannelmixer=rr=${num(gain.r, 3)}:bb=${num(gain.b, 3)}`);
  }
  if (look?.lutAssetId && c.lutPath) out.push(`lut3d=file=${c.lutPath}:interp=trilinear`);
  if (look && (Math.abs(look.brightness) > 1e-3 || Math.abs(look.contrast - 1) > 1e-3 || Math.abs(look.saturation - 1) > 1e-3)) {
    out.push(`eq=brightness=${num(look.brightness, 3)}:contrast=${num(look.contrast, 3)}:saturation=${num(look.saturation, 3)}`);
  }
  return out;
}

export interface MusicPlan {
  inputIndex: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  /** Stretches of speech (project time) to lower the music under. Absent: the music keeps its level. */
  duck?: SpeechSpan[];
  /** Project time at which this segment starts (fades are global). */
  segmentStart: number;
  /** Project time at which the fade-out ends (the video's end, or an earlier cut of the song). */
  totalDuration: number;
  /** Seconds of song left at the segment's start when the tail is trimmed; the audio stops there. Absent: plays on. */
  playLength?: number;
  /** A cut song: one input per stretch of the file that falls in this segment, played back to back. Replaces `inputIndex`. */
  parts?: { inputIndex: number; headTrim: number; length: number }[];
  /**
   * Seconds of extra audio decoded before the segment's real start and then
   * dropped (see MUSIC_SEEK_PREROLL): warms up the MP3 decoder's bit
   * reservoir so the segment's first samples are not silence.
   */
  headTrim: number;
  /** Seconds of silence before the song begins inside this render (the song starts mid-segment). */
  delay?: number;
  /**
   * Project time where this render starts, for ducking when `segmentStart` is on
   * the track's own clock (a song with startAt).
   */
  projectStart?: number;
}

export interface VoiceoverPlan {
  inputIndex: number;
  /** Seconds to drop from the head (when the segment starts mid-voice-over). */
  headTrim: number;
  /** Delay inside the segment, seconds >= 0. */
  delay: number;
  volume: number;
}

export interface UpperPlan {
  /** The layer-2 clip as an input: inputIndex, trimmed layout (its own start 0), placement, hasAudio, hdr... exactly like a main clip's ClipInputPlan. */
  clip: ClipInputPlan;
  /** Seconds into this render (segment) at which the layer starts showing, >= 0. */
  offset: number;
}

export interface ExportPlan {
  width: number;
  height: number;
  fps: number;
  /** Duration of this render (segment) in seconds. */
  duration: number;
  clips: ClipInputPlan[];
  /** Input index of the caption/overlay PNG concat stream (filters path). */
  overlayInput: number | null;
  /** Input index of a pre-composited frame sequence (compositor path). */
  framesInput: number | null;
  music: MusicPlan | null;
  /** The second song (music2), same shape as `music`. Absent or null: none. */
  music2?: MusicPlan | null;
  voiceovers: VoiceoverPlan[];
  /** Layer 2: a video shown over the main video, with its own sound. */
  uppers?: UpperPlan[];
  /** Length (s) of the main clips inside this render; when shorter than `duration`, the picture is padded with black and the sound with silence up to `duration`. Absent: no padding. */
  mainDuration?: number;
  /** Project time of this segment's first frame (informational; the splicer shifts fragments). */
  tsOffset?: number;
  /** Seconds removed from the end of the audio (one AAC frame before a splice point). */
  audioTailTrim?: number;
  /** Light denoise, lanczos scaling and a final sharpen (export only). */
  enhance?: boolean;
}

/** AAC encoder priming (samples) that the next spliced segment carries at its head. */
export const AAC_PRIMING_SECONDS = 1024 / 48000;

/**
 * Extra seconds to seek before a music segment's real start. An input-side
 * `-ss` into an MP3 restarts the decoder mid-stream with none of the
 * preceding frames' bit-reservoir data, so its first ~10-140 ms decode as
 * silence; decoding through a second of audio first and discarding it
 * (splitMusicSeek + the [mus] chain's atrim=start) warms the decoder up
 * before the kept audio begins.
 */
export const MUSIC_SEEK_PREROLL = 1;

/** Splits a music source-time seek into where ffmpeg should actually seek to, and how much of that to discard. */
export function splitMusicSeek(seek: number): { inputSeek: number; headTrim: number } {
  const inputSeek = Math.max(0, seek - MUSIC_SEEK_PREROLL);
  return { inputSeek, headTrim: seek - inputSeek };
}

export interface QualityProfile {
  preset: string;
  crf: number;
}

export const QUALITY_PROFILES: Record<"draft" | "balanced" | "high", QualityProfile & { label: string; note: string }> = {
  draft: { preset: "ultrafast", crf: 28, label: "Draft", note: "Fastest render, visible compression" },
  balanced: { preset: "veryfast", crf: 23, label: "Balanced", note: "Good quality for social platforms" },
  high: { preset: "medium", crf: 20, label: "High", note: "Best quality, slowest render" },
};

const AUDIO_RATE = 48000;
const AFORMAT = `aformat=sample_fmts=fltp:sample_rates=${AUDIO_RATE}:channel_layouts=stereo`;

/**
 * Enhance export option: a light temporal denoise run at source size (before
 * any scaling) and a light sharpen run at output size.
 */
export const ENHANCE_DENOISE = "hqdn3d=1.5:1.5:6:6";
export const ENHANCE_SHARPEN = "unsharp=5:5:0.8:5:5:0";

/** Formats a number for a filter argument (no exponent notation). */
export const num = (n: number, decimals = 4): string => {
  const v = Number(n.toFixed(decimals));
  return Object.is(v, -0) ? "0" : v.toString();
};

/** Builds the atempo chain that keeps pitch, or asetrate that shifts it. */
export function speedFilters(speed: number, preservePitch: boolean): string[] {
  if (Math.abs(speed - 1) < 1e-6) return [];
  if (!preservePitch) return [`asetrate=${AUDIO_RATE * speed}`, `aresample=${AUDIO_RATE}`];
  const parts: string[] = [];
  let f = speed;
  while (f > 2) {
    parts.push("atempo=2");
    f /= 2;
  }
  while (f < 0.5) {
    parts.push("atempo=0.5");
    f *= 2;
  }
  if (Math.abs(f - 1) > 1e-6) parts.push(`atempo=${num(f, 6)}`);
  return parts;
}

interface CropRegion {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Source crop that maps exactly onto the frame, or null when the frame shows padding. */
export function cropRegion(p: Placement, source: { width: number; height: number }, frame: { width: number; height: number }): CropRegion | null {
  const x = -p.dx / p.scale;
  const y = -p.dy / p.scale;
  const w = frame.width / p.scale;
  const h = frame.height / p.scale;
  const tol = 0.75;
  if (x < -tol || y < -tol || x + w > source.width + tol || y + h > source.height + tol) return null;
  const cx = Math.max(0, Math.round(x));
  const cy = Math.max(0, Math.round(y));
  const cw = Math.max(2, Math.min(source.width - cx, Math.round(w)));
  const ch = Math.max(2, Math.min(source.height - cy, Math.round(h)));
  return { x: cx, y: cy, w: cw, h: ch };
}

function videoChain(plan: ExportPlan, c: ClipInputPlan, i: number): string {
  const { clip } = c.layout;
  const dur = num(c.layout.duration);
  const hdr = c.hdr ? `${hdrToSdrChain(c.color)},` : "";
  const grade = lookFilters(c).map((f) => `${f},`).join("");
  // Denoise before the scale so it works on the source pixels, not the enlarged ones.
  const denoise = plan.enhance ? `${ENHANCE_DENOISE},` : "";
  const head = `[${c.inputIndex}:v]${hdr}${grade}${denoise}setpts=(PTS-STARTPTS)/${num(clip.speed, 6)},fps=${plan.fps}`;
  const tail = `format=yuv420p,trim=duration=${dur},setpts=PTS-STARTPTS[v${i}]`;
  const scaleFlags = plan.enhance ? "lanczos" : "bicubic";
  const crop = cropRegion(c.placement, c.source, { width: plan.width, height: plan.height });
  if (crop) {
    return `${head},crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${plan.width}:${plan.height}:flags=${scaleFlags},setsar=1,${tail}`;
  }
  const dw = Math.max(2, Math.round(c.placement.dw));
  const dh = Math.max(2, Math.round(c.placement.dh));
  return (
    `${head},scale=${dw}:${dh}:flags=${scaleFlags},setsar=1[vs${i}];` +
    `color=c=${(clip.background ?? "#000000").replace("#", "0x")}:s=${plan.width}x${plan.height}:r=${plan.fps}:d=${dur}[bg${i}];` +
    `[bg${i}][vs${i}]overlay=x=${Math.round(c.placement.dx)}:y=${Math.round(c.placement.dy)}:shortest=1,${tail}`
  );
}

function audioChain(c: ClipInputPlan, i: number): string {
  const { clip } = c.layout;
  const dur = num(c.layout.duration);
  const src = c.audioInputIndex !== null && c.audioInputIndex !== undefined ? c.audioInputIndex : c.hasAudio ? c.inputIndex : null;
  if (src === null) {
    return `anullsrc=r=${AUDIO_RATE}:cl=stereo,atrim=duration=${dur},asetpts=PTS-STARTPTS[a${i}]`;
  }
  const parts = [
    `[${src}:a]asetpts=PTS-STARTPTS`,
    `aresample=${AUDIO_RATE}`,
    ...speedFilters(clip.speed, clip.preservePitch),
    `volume=${num(clip.volume, 3)}`,
    // Feedback tones come out first, before any compression or loudness work lifts them.
    ...notchFilters(clip.feedbackNotches),
    ...audioFx(clip.audioFx).ffmpeg,
    AFORMAT,
    // loudnorm ("Loud") hands on timestamps with holes in them, so sound went missing and ran ahead of the
    // picture. Count the clock again from the samples, and pad so the piece is exactly as long as its picture.
    `asetpts=N/SR/TB`,
    `apad`,
    `atrim=duration=${dur}`,
    `asetpts=PTS-STARTPTS`,
  ];
  return `${parts.join(",")}[a${i}]`;
}

/** Volume expression that applies the global fade-in/out to a segment starting at S. */
export function musicGainExpression(m: MusicPlan): string {
  const terms: string[] = [];
  if (m.fadeIn > 0) terms.push(`(t+${num(m.segmentStart)})/${num(m.fadeIn)}`);
  if (m.fadeOut > 0) terms.push(`(${num(m.totalDuration)}-t-${num(m.segmentStart)})/${num(m.fadeOut)}`);
  if (!terms.length) return num(m.volume, 3);
  const inner = terms.length === 1 ? terms[0] : `min(${terms[0]},${terms[1]})`;
  return `${num(m.volume, 3)}*clip(${inner},0,1)`;
}

/** One song's filters, ending in [mus] or [mus2]. The two songs keep separate labels. */
function musicChain(m: MusicPlan, duration: number, out: "mus" | "mus2"): string[] {
  const parts: string[] = [];
  const delay = m.delay ?? 0;
  const room = Math.max(0, duration - delay);
  const duck = duckFilters(m.duck ?? [], m.projectStart ?? m.segmentStart, duration).map((d) => `,${d}`).join("");
  const gain = `volume=volume='${musicGainExpression(m)}':eval=frame`;
  // A song that starts inside this render is pushed back with silence, and only then ducked: speech is timed on the render's clock.
  const tail = (length: number) =>
    delay > 0
      ? `${gain},atrim=duration=${num(length)},asetpts=PTS-STARTPTS,adelay=delays=${Math.round(delay * 1000)}:all=1${duck},atrim=duration=${num(duration)}[${out}]`
      : `${gain}${duck},atrim=duration=${num(length)},asetpts=PTS-STARTPTS[${out}]`;
  if (m.parts?.length) {
    const piece = out === "mus" ? "mp" : "m2p";
    const join = out === "mus" ? "mjoin" : "m2join";
    m.parts.forEach((p, k) => {
      const head = p.headTrim > 0 ? `,atrim=start=${num(p.headTrim)}` : "";
      parts.push(`[${p.inputIndex}:a]aresample=${AUDIO_RATE},${AFORMAT}${head},asetpts=PTS-STARTPTS,atrim=duration=${num(p.length)},asetpts=PTS-STARTPTS[${piece}${k}]`);
    });
    const joined = m.parts.length > 1;
    if (joined) parts.push(`${m.parts.map((_, k) => `[${piece}${k}]`).join("")}concat=n=${m.parts.length}:v=0:a=1[${join}]`);
    parts.push(`[${joined ? join : `${piece}0`}]${tail(room)}`);
  } else {
    const headTrim = m.headTrim > 0 ? `,atrim=start=${num(m.headTrim)}` : "";
    parts.push(`[${m.inputIndex}:a]aresample=${AUDIO_RATE},${AFORMAT}${headTrim},asetpts=PTS-STARTPTS,${tail(m.playLength !== undefined ? Math.min(room, m.playLength) : room)}`);
  }
  return parts;
}

export function buildFilterGraph(plan: ExportPlan): { graph: string; vout: string; aout: string } {
  const parts: string[] = [];
  const dur = num(plan.duration);
  const UPPER_I = 900;
  let v: string;
  let a = "a0";

  if (plan.framesInput !== null) {
    parts.push(`[${plan.framesInput}:v]fps=${plan.fps},format=yuv420p,setsar=1,trim=duration=${dur},setpts=PTS-STARTPTS[vbase]`);
    v = "vbase";
    plan.clips.forEach((c, i) => parts.push(audioChain(c, i)));
  } else {
    plan.clips.forEach((c, i) => {
      parts.push(videoChain(plan, c, i));
      parts.push(audioChain(c, i));
    });
    v = "v0";
  }

  for (let i = 1; i < plan.clips.length; i++) {
    const layout = plan.clips[i].layout;
    const t = layout.transitionIn;
    const type = plan.clips[i - 1].layout.clip.transition.type;
    const crossfade = t > 0.01 && type !== "none";
    if (plan.framesInput === null) {
      if (crossfade) parts.push(`[${v}][v${i}]xfade=transition=${xfadeName(type)}:duration=${num(t)}:offset=${num(layout.start)}[vx${i}]`);
      // concat hands on a different timebase (and no frame rate), and xfade refuses a later fade whose two inputs differ.
      else parts.push(`[${v}][v${i}]concat=n=2:v=1:a=0,fps=${plan.fps}[vx${i}]`);
      v = `vx${i}`;
    }
    if (crossfade) parts.push(`[${a}][a${i}]acrossfade=d=${num(t)}:c1=tri:c2=tri[ax${i}]`);
    else parts.push(`[${a}][a${i}]concat=n=2:v=0:a=1[ax${i}]`);
    a = `ax${i}`;
  }

  const pad = plan.mainDuration !== undefined ? plan.duration - plan.mainDuration : 0;
  if (pad > 0.01) {
    if (plan.framesInput === null) {
      parts.push(`[${v}]tpad=stop_mode=add:stop_duration=${num(pad)}:color=black[vpad]`);
      v = "vpad";
    }
    parts.push(`[${a}]apad=pad_dur=${num(pad)}[apad]`);
    a = "apad";
  }

  if (plan.uppers?.length && plan.framesInput === null) {
    plan.uppers.forEach((u, k) => {
      const i = UPPER_I + k;
      parts.push(videoChain(plan, u.clip, i));
      parts.push(`[v${i}]setpts=PTS+${num(u.offset)}/TB[vup${k}]`);
      parts.push(`[${v}][vup${k}]overlay=x=0:y=0:eof_action=pass:enable='between(t,${num(u.offset)},${num(u.offset + u.clip.layout.duration)})'[vupo${k}]`);
      v = `vupo${k}`;
    });
  }
  if (plan.overlayInput !== null && plan.framesInput === null) {
    parts.push(`[${v}][${plan.overlayInput}:v]overlay=x=0:y=0:eof_action=repeat[vov]`);
    v = "vov";
  }
  // A final fps pass regularises timestamps (xfade/overlay can leave sub-frame jitter).
  // The one-frame clone covers a last clip whose video stream ends a frame before its nominal duration (xfade then
  // ends early and fps drops its last buffered frame); the output -t cuts the surplus frame when there is none.
  // Enhance sharpens here, on the assembled output frame. The compositor path has no per-clip videoChain, so its
  // frames (already at output size) are denoised here too.
  const enhance = plan.enhance ? `${plan.framesInput !== null ? `${ENHANCE_DENOISE},` : ""}${ENHANCE_SHARPEN},` : "";
  parts.push(`[${v}]${enhance}format=yuv420p,fps=${plan.fps},tpad=stop_mode=clone:stop_duration=${num(1 / plan.fps, 6)}[vout]`);

  const mixInputs = [a];
  if (plan.music) {
    parts.push(...musicChain(plan.music, plan.duration, "mus"));
    mixInputs.push("mus");
  }
  if (plan.music2) {
    parts.push(...musicChain(plan.music2, plan.duration, "mus2"));
    mixInputs.push("mus2");
  }
  plan.voiceovers.forEach((vo, k) => {
    const chain = [`[${vo.inputIndex}:a]aresample=${AUDIO_RATE}`, AFORMAT];
    if (vo.headTrim > 0) chain.push(`atrim=start=${num(vo.headTrim)}`);
    chain.push(`asetpts=PTS-STARTPTS`, `volume=${num(vo.volume, 3)}`);
    if (vo.delay > 0) chain.push(`adelay=delays=${Math.round(vo.delay * 1000)}:all=1`);
    chain.push(`atrim=duration=${dur}`);
    parts.push(`${chain.join(",")}[vo${k}]`);
    mixInputs.push(`vo${k}`);
  });
  (plan.uppers ?? []).forEach((u, k) => {
    if (!u.clip.hasAudio) return;
    const i = UPPER_I + k;
    parts.push(audioChain(u.clip, i));
    const delay = u.offset > 0 ? `adelay=delays=${Math.round(u.offset * 1000)}:all=1,` : "";
    parts.push(`[a${i}]${delay}atrim=duration=${dur},asetpts=PTS-STARTPTS[ua${k}]`);
    mixInputs.push(`ua${k}`);
  });
  // The tail trim is expressed in whole samples: a duration rounded to a few
  // decimals leaves the AAC track one or two samples long, which shows up as
  // an overlap at the next splice.
  const audioTail = plan.audioTailTrim && plan.audioTailTrim > 0 ? `atrim=end_sample=${Math.round(Math.max(0.01, plan.duration - plan.audioTailTrim) * AUDIO_RATE)}` : "anull";
  if (mixInputs.length === 1) parts.push(`[${a}]${audioTail}[aout]`);
  else parts.push(`${mixInputs.map((l) => `[${l}]`).join("")}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0:normalize=0,${audioTail}[aout]`);

  return { graph: parts.join(";"), vout: "vout", aout: "aout" };
}

export interface ExportFiles {
  clips: string[];
  /** Replacement audio paths aligned with `clips` (null when none). */
  clipAudio?: (string | null)[];
  overlayList: string | null;
  /** image2 pattern, e.g. /fr0/f%05d.jpg */
  framesPattern: string | null;
  music: { path: string; seek: number; loop: boolean } | null;
  /** A cut song: the file read once per stretch, seeking to `seek` (aligned with the plan's `parts`). */
  musicParts?: { path: string; seek: number }[];
  /** The second song, same shape as `music`. */
  music2?: { path: string; seek: number; loop: boolean } | null;
  /** A cut second song, aligned with the plan's `music2.parts`. */
  music2Parts?: { path: string; seek: number }[];
  voiceovers: string[];
  /** Path of the layer-2 file. */
  uppers?: string[];
  output: string;
}

/** Input arguments in the order the plan's input indexes expect. */
export function buildInputArgs(plan: ExportPlan, files: ExportFiles): string[] {
  const args: string[] = [];
  plan.clips.forEach((c, i) => {
    const { clip } = c.layout;
    const seek = ["-ss", num(clip.inPoint), "-t", num(clip.outPoint - clip.inPoint)];
    args.push(...seek, "-i", files.clips[i]);
    const audio = files.clipAudio?.[i];
    if (audio) args.push(...seek, "-i", audio);
  });
  if (plan.overlayInput !== null && files.overlayList) args.push("-f", "concat", "-safe", "0", "-i", files.overlayList);
  if (plan.framesInput !== null && files.framesPattern) args.push("-framerate", String(plan.fps), "-start_number", "0", "-i", files.framesPattern);
  if (plan.music?.parts?.length && files.musicParts) {
    // Each stretch reads from its pre-roll through its length; the filter graph drops the pre-roll.
    plan.music.parts.forEach((p, i) => args.push("-ss", num(files.musicParts![i].seek), "-t", num(p.length + p.headTrim + 1), "-i", files.musicParts![i].path));
  } else if (plan.music && files.music) {
    if (files.music.loop) args.push("-stream_loop", "-1");
    // Reads from headTrim seconds before the real start (dropped in the filter graph above) so the decoder is warm.
    args.push("-ss", num(files.music.seek), "-t", num(plan.duration + 1 + (plan.music.headTrim ?? 0)), "-i", files.music.path);
  }
  if (plan.music2?.parts?.length && files.music2Parts) {
    plan.music2.parts.forEach((p, i) => args.push("-ss", num(files.music2Parts![i].seek), "-t", num(p.length + p.headTrim + 1), "-i", files.music2Parts![i].path));
  } else if (plan.music2 && files.music2) {
    if (files.music2.loop) args.push("-stream_loop", "-1");
    args.push("-ss", num(files.music2.seek), "-t", num(plan.duration + 1 + (plan.music2.headTrim ?? 0)), "-i", files.music2.path);
  }
  for (const vo of files.voiceovers) args.push("-i", vo);
  (plan.uppers ?? []).forEach((u, k) => {
    const file = files.uppers?.[k];
    if (!file) return;
    const { clip } = u.clip.layout;
    args.push("-ss", num(clip.inPoint), "-t", num(clip.outPoint - clip.inPoint), "-i", file);
  });
  return args;
}

/** Legacy single-pass command (kept for the simple CRF export path). */
export function buildExportArgs(plan: ExportPlan, files: ExportFiles, quality: QualityProfile): string[] {
  const args: string[] = ["-hide_banner", "-y", ...buildInputArgs(plan, files)];
  const { graph, vout, aout } = buildFilterGraph(plan);
  args.push("-filter_complex", graph, "-map", `[${vout}]`, "-map", `[${aout}]`);
  args.push(
    "-c:v", "libx264",
    "-preset", quality.preset,
    "-crf", String(quality.crf),
    "-pix_fmt", "yuv420p",
    "-profile:v", "high",
    "-level", "4.1",
    "-r", String(plan.fps),
    "-c:a", "aac",
    "-b:a", "160k",
    "-ar", String(AUDIO_RATE),
    "-movflags", "+faststart",
    "-t", num(plan.duration),
    files.output,
  );
  return args;
}
