import { createProject, type CaptionCue, type Clip, type TextOverlay, type VideoProject } from "@/lib/models/project";
import { getFormat } from "@/lib/models/formats";
import { layoutClips, locateFrame, toSourceTime } from "@/lib/models/timeline";
import { fitZoom } from "@/lib/models/clipOps";
import { deleteProject, getAsset, saveProject } from "@/lib/storage/db";
import { importAudio, importVideo, updateProjectThumbnail } from "@/lib/media/import";
import { imageToStillVideo } from "@/lib/media/stillVideo";
import { autoReframe } from "@/lib/tracking/autoReframe";
import { uid } from "@/lib/utils/id";
import { whileBusy } from "@/lib/utils/busy";
import { cuesForRange } from "@/lib/edit/reelMaker";
import { END_CARD_SECONDS, punchTime } from "@/lib/recap/polish";
import { evenGains } from "@/lib/recap/audioPolish";
import { clipLevel, endCardPicture, musicTrackFile } from "@/lib/recap/trailerExtras";
import { PHOTO_SECONDS, panFor } from "@/lib/recap/photos";
import { trailerRanges, type Range } from "./trailerRanges";
import { cutEach } from "./cutPieces";
import { endCardOverlays, oneWordCues, trailerOverlays } from "./trailerDressing";
import { currentWords } from "@/lib/recap/captionWords";
import { applyEndLayout, type EndLayout } from "@/lib/recap/endLayout";
import { clearOverlayY } from "@/lib/coach/titlePlace";

export const SPARE_SECONDS = 8;

export interface TrailerPolish {
  punchy: boolean;
  evenVolume: boolean;
  punchIn: boolean;
  endCard: boolean;
  endDetails: string;
  music: Blob | null;
  titleStyle?: string;
  photosFirst?: boolean;
  endStyle?: string;
  endLayout?: EndLayout;
}

export const PUNCHY_ZOOM = 1.25;
export const PUNCH_IN_ZOOM = 1.18;

export interface TrailerOptions {
  source: VideoProject;
  laughs: { start: number; end: number }[];
  signal?: AbortSignal;
  onProgress?: (message: string, progress: number | null) => void;
  nameAt?: (sourceProjectTime: number) => string;
  closing?: string;
  /** An already trimmed short video to play before the kept moments. */
  opener?: Blob;
  /** Seconds of the opener to show from its start; 0 shows no opening shot at all. */
  openerSeconds?: number;
  /** Photos shown after the opening shot, each moving slowly. */
  openingPhotos?: Blob[];
  /** A photo behind the end card. */
  endPhoto?: Blob;
  /** Words shown near the top of the picture for the first three seconds. */
  hookWords?: string;
  ranges?: { start: number; end: number }[];
  polish?: TrailerPolish;
}

const abortError = () => new DOMException("Cancelled", "AbortError");

export function makeTrailer(o: TrailerOptions): Promise<VideoProject> {
  return whileBusy(() => makeTrailerInner(o));
}

async function makeTrailerInner(o: TrailerOptions): Promise<VideoProject> {
  const { source, laughs, signal, onProgress } = o;
  // Captions the user has corrected: the hidden word list still holds the old words.
  const sourceCues = currentWords(source.cues);

  const layouts = layoutClips(source.clips);
  const duration = layouts[layouts.length - 1]?.end ?? 0;
  const ranges = o.ranges && o.ranges.length > 0 ? o.ranges : trailerRanges(laughs, sourceCues, duration);
  if (!ranges.length) throw new Error("Keep at least one moment first.");

  const pieces: { start: number; seconds: number }[] = [];
  const rangeLayouts: { layout: Clip; range: Range; shownIn: number; shown: number }[] = [];
  let firstAssetId: string | null = null;

  for (const range of ranges) {
    const loc = locateFrame(layouts, range.start + 0.01);
    if (!loc) continue;
    const layout = loc.primary;
    const end = Math.min(range.end, layout.end);
    if (firstAssetId === null) firstAssetId = layout.clip.assetId;
    else if (layout.clip.assetId !== firstAssetId) throw new Error("Keep moments from one video at a time.");

    const sourceStart = toSourceTime(layout, range.start);
    const sourceSeconds = toSourceTime(layout, end) - sourceStart;
    if (sourceSeconds <= 0) continue;

    const sourceClipDuration = layout.clip.duration;
    const mediaStart = Math.max(0, sourceStart - SPARE_SECONDS);
    const mediaEnd = Math.min(
      sourceClipDuration > 0 ? sourceClipDuration : sourceStart + sourceSeconds + SPARE_SECONDS,
      sourceStart + sourceSeconds + SPARE_SECONDS,
    );
    const pieceSeconds = mediaEnd - mediaStart;
    if (pieceSeconds <= 0) continue;

    const shownIn = sourceStart - mediaStart;
    const shown = sourceSeconds;

    pieces.push({ start: mediaStart, seconds: pieceSeconds });
    rangeLayouts.push({ layout: layout.clip, range: { start: range.start, end }, shownIn, shown });
  }

  if (!pieces.length || !firstAssetId) throw new Error("Keep at least one moment first.");

  const asset = await getAsset(firstAssetId);
  if (!asset) throw new Error("The source video is missing from local storage.");

  const blobs = await cutEach(asset.blob, pieces, {
    signal,
    onStatus: (m) => onProgress?.(m, null),
    onProgress: (f) => onProgress?.("Cutting the moments", f),
  });
  if (signal?.aborted) throw abortError();

  const trailer = createProject({ name: `${source.name} trailer`, formatId: source.formatId });
  trailer.safeZone = source.safeZone;
  trailer.subtitleStyle = structuredClone(source.subtitleStyle);
  trailer.captions = structuredClone(source.captions);
  if (o.polish?.punchy) trailer.subtitleStyle = { ...trailer.subtitleStyle, presetId: "hormozi", sizeScale: 1, textColor: null, accentColor: null, uppercase: null, emoji: false };
  // Not tagged with sourceProjectId: that marks a reel, which the start screen files away under its source.

  try {
    let openerClip: Clip | null = null;
    const openerWanted = o.openerSeconds;
    if (o.opener && (openerWanted === undefined || openerWanted > 0)) {
      onProgress?.("Adding the opening shot", null);
      const openerFile = new File([o.opener], "opener.mp4", { type: "video/mp4" });
      const opened = await importVideo(openerFile, trailer.id, (m) => onProgress?.(m, null));
      openerClip = opened.clip;
      if (openerWanted !== undefined) {
        // Show the opener from its start, for no longer than asked or than the clip itself.
        const from = openerClip.inPoint;
        const wanted = Math.min(openerWanted, openerClip.outPoint - from);
        openerClip = wanted > 0.05 ? { ...openerClip, inPoint: from, outPoint: from + wanted } : null;
      }
    }
    // Everything after the opener starts this much later.
    const openerLength = openerClip ? Math.max(0, openerClip.outPoint - openerClip.inPoint) : 0;

    const frameSize = getFormat(trailer.formatId);
    const photoClips: Clip[] = [];
    for (const [i, photo] of (o.openingPhotos ?? []).entries()) {
      if (signal?.aborted) throw abortError();
      onProgress?.("Adding your photos", null);
      const file = new File([photo], `photo-${i + 1}.jpg`, { type: photo.type || "image/jpeg" });
      const stillFile = await imageToStillVideo(file, { seconds: PHOTO_SECONDS });
      const made = await importVideo(stillFile, trailer.id, (m) => onProgress?.(m, null), undefined, true);
      const keyframes = panFor(made.clip.width, made.clip.height, frameSize.width, frameSize.height, PHOTO_SECONDS);
      photoClips.push({ ...made.clip, still: true, reframe: { keyframes, label: "Photo pan" } });
    }
    // The moments start after the opening shot and the photos.
    const openingLength = openerLength + photoClips.reduce((sum, c) => sum + (c.outPoint - c.inPoint), 0);

    const clips: Clip[] = [];
    const clipBlobs: Blob[] = [];
    const places: number[] = [];
    const madeRanges: Range[] = [];
    let place = openingLength;

    for (let i = 0; i < pieces.length; i++) {
      const { shownIn, shown } = rangeLayouts[i];
      const file = new File([blobs[i]], `moment-${i + 1}.mp4`, { type: "video/mp4" });
      const { clip, blob: clipBlob } = await importVideo(file, trailer.id, (m) => onProgress?.(m, null));

      const inPoint = Math.min(shownIn, clip.duration - 0.1);
      const outPoint = Math.min(clip.duration, shownIn + shown);
      if (outPoint - inPoint < 0.1) continue;

      const sourceClip = rangeLayouts[i].layout;
      const c: Clip = {
        ...clip,
        id: uid("clip"),
        inPoint,
        outPoint,
        ...(sourceClip.look ? { look: structuredClone(sourceClip.look) } : {}),
        background: sourceClip.background,
      };
      if (o.polish?.punchy) c.zoom = c.zoom * PUNCHY_ZOOM;
      clips.push(c);
      clipBlobs.push(clipBlob);
      places.push(place);
      madeRanges.push(rangeLayouts[i].range);
      place += outPoint - inPoint;
    }

    const frame = getFormat(trailer.formatId);
    const count = clips.length;
    for (let i = 0; i < count; i++) {
      if (signal?.aborted) throw abortError();
      const c = clips[i];
      const landscape = c.width > c.height && frame.height > frame.width;
      onProgress?.("Following the face", i / count);
      try {
        const url = URL.createObjectURL(clipBlobs[i]);
        try {
          const fullClip: Clip = { ...c, inPoint: 0, outPoint: c.duration };
          const keyframes = await autoReframe({
            videoUrl: url,
            clip: fullClip,
            frame: { width: frame.width, height: frame.height },
            signal,
            onProgress: (m) => onProgress?.(m, null),
          });
          c.reframe = { keyframes, label: "Face tracking" };
        } finally {
          URL.revokeObjectURL(url);
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") throw e;
        if (landscape) c.zoom = fitZoom({ width: c.width, height: c.height }, { width: frame.width, height: frame.height });
      }
    }

    if (o.polish?.evenVolume) {
      onProgress?.("Evening out the volume", null);
      const levels = [];
      for (let i = 0; i < clips.length; i++) levels.push(await clipLevel(clipBlobs[i], clips[i].inPoint, clips[i].outPoint));
      evenGains(levels).forEach((gain, i) => { clips[i].volume = gain; });
      if (signal?.aborted) throw abortError();
    }

    const shot = openerClip ? [openerClip] : [];
    const opening = o.polish?.photosFirst ? [...photoClips, ...shot] : [...shot, ...photoClips];
    trailer.clips = [...opening, ...clips];
    const cues: CaptionCue[] = [];
    for (let i = 0; i < madeRanges.length; i++) {
      const range = madeRanges[i];
      const pieceCues = cuesForRange(sourceCues, range.start, range.end);
      const off = places[i];
      for (const cue of pieceCues) {
        const copy = structuredClone(cue);
        copy.start += off;
        copy.end += off;
        if (copy.words) copy.words = copy.words.map((w) => ({ ...w, start: w.start + off, end: w.end + off }));
        cues.push(copy);
      }
    }
    trailer.cues = oneWordCues(cues);

    const trailerPieces = clips.map((c, i) => {
      const range = madeRanges[i];
      const middle = (range.start + range.end) / 2;
      const shownLen = c.outPoint - c.inPoint;
      return { start: places[i], end: places[i] + shownLen, name: o.nameAt?.(middle) ?? "" };
    });
    trailer.overlays = trailerOverlays(trailerPieces, o.polish?.endCard ? "" : (o.closing ?? ""), o.hookWords ?? "", o.polish?.punchy ?? false, o.polish?.titleStyle);

    // `place` is now the end of the last moment.
    let total = place;
    if (o.polish?.endCard) {
      onProgress?.("Making the end card", null);
      const picture = await endCardPicture(frame.width, frame.height, o.endPhoto);
      const stillFile = await imageToStillVideo(picture, { seconds: END_CARD_SECONDS });
      const made = await importVideo(stillFile, trailer.id, (m) => onProgress?.(m, null), undefined, true);
      const endClip: Clip = { ...made.clip, still: true };
      const length = endClip.outPoint - endClip.inPoint;
      trailer.clips = [...trailer.clips, endClip];
      const endOverlays = applyEndLayout(endCardOverlays(total, total + length, o.closing ?? "", o.polish.endDetails, o.polish.endStyle), o.polish.endLayout);
      trailer.overlays = [...trailer.overlays, ...endOverlays];
      total += length;
    }

    if (o.polish?.punchIn) {
      // A snap zoom as the joke lands: the moment's clip is cut at the punchline and the second half is closer.
      const split = new Map<string, Clip[]>();
      clips.forEach((c, i) => {
        const range = madeRanges[i];
        const t = punchTime(range, laughs, sourceCues);
        if (t === null) return;
        const at = c.inPoint + (t - range.start);
        if (at - c.inPoint < 0.5 || c.outPoint - at < 0.5) return;
        const reframe = c.reframe ? { ...c.reframe, zoom: c.zoom } : c.reframe;
        split.set(c.id, [
          { ...c, outPoint: at, reframe },
          { ...c, id: uid("clip"), inPoint: at, zoom: c.zoom * PUNCH_IN_ZOOM, reframe: reframe ? structuredClone(reframe) : reframe },
        ]);
      });
      trailer.clips = trailer.clips.flatMap((c) => split.get(c.id) ?? [c]);
    }

    if (o.polish?.music) {
      onProgress?.("Adding the music", null);
      // Up during the opening shot and the end card (or the last moment's tail), low under talking.
      const loud = [
        ...(openingLength > 0 ? [{ start: 0, end: openingLength }] : []),
        { start: o.polish.endCard ? place : Math.max(0, total - 1.5), end: total },
      ];
      const track = await musicTrackFile(o.polish.music, total, loud);
      const music = await importAudio(track, trailer.id);
      trailer.music = { assetId: music.assetId, name: "Trailer music", duration: music.duration, volume: 1, fadeIn: 0, fadeOut: 0, startOffset: 0, loop: false };
    }

    await keepHookOffFace(trailer, clips, clipBlobs, o.hookWords ?? "");
    await saveProject(trailer);
    if (clips.length > 0) {
      const thumbTime = Math.min(clips[0].inPoint + 1, clips[0].duration);
      await updateProjectThumbnail(trailer.id, clipBlobs[0], thumbTime);
    }
    return trailer;
  } catch (e) {
    await deleteProject(trailer.id).catch(() => undefined);
    throw e;
  }
}

async function keepHookOffFace(
  trailer: VideoProject,
  clips: Clip[],
  clipBlobs: Blob[],
  hookWords: string
): Promise<void> {
  if (!clips.length || trailer.clips[0] !== clips[0]) return;
  if (!hookWords.trim()) return;
  const hook = trailer.overlays.find(
    (o): o is TextOverlay => o.kind === "text" && o.start === 0 && o.text === hookWords.trim()
  );
  if (!hook) return;

  const urls: Record<string, string> = {};
  try {
    for (let i = 0; i < clips.length; i++) {
      if (clipBlobs[i]) {
        urls[clips[i].assetId] = URL.createObjectURL(clipBlobs[i]);
      }
    }
    const y = await clearOverlayY(trailer, urls, hook);
    if (y !== null) hook.y = y;
  } catch {
    // Leave the overlay where it was.
  } finally {
    for (const url of Object.values(urls)) {
      URL.revokeObjectURL(url);
    }
  }
}
