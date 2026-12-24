/**
 * Preview playback engine. One hidden <video> per clip plus an <audio> for
 * music, all driven from a single project timeline. The engine only positions
 * media elements; drawing happens in the canvas component every frame.
 */
import type { TransitionType, UpperClip, VideoProject } from "@/lib/models/project";
import { layoutClips, locateFrame, projectDuration, toProjectTime, toSourceTime, type ClipLayout } from "@/lib/models/timeline";
import { clamp } from "@/lib/utils/math";
import { musicFadeEnd, musicLayout, musicLoops, musicPieceAt, musicSpan, type MusicPiece } from "@/lib/models/musicTrim";
import { upperLayout, upperEnd, upperPieceAt, upperSourceTime } from "@/lib/models/upper";
import { audioFx, type AudioFxPreset } from "@/lib/audio/fx";
import { MAX_NOTCHES, notchQ } from "@/lib/audio/feedback";
import { duckGain, speechSpans, type SpeechSpan } from "@/lib/audio/duck";
import { trackClock } from "@/lib/audio/trackClock";
import { cueLead } from "@/lib/playback/cueLead";

interface FxChain {
  source: MediaElementAudioSourceNode;
  highpass: BiquadFilterNode;
  peaks: [BiquadFilterNode, BiquadFilterNode];
  compressor: DynamicsCompressorNode;
  gain: GainNode;
  /** Fixed pool of notch filters for feedback tones; the unused ones are flat. */
  notches: BiquadFilterNode[];
  /** Preset and notch frequencies currently set, so an unchanged clip is not touched again. */
  key: string;
}

export interface EngineFrame {
  time: number;
  primary: { video: HTMLVideoElement; layout: ClipLayout } | null;
  secondary: { video: HTMLVideoElement; layout: ClipLayout } | null;
  progress: number;
  transition: TransitionType;
  upper?: { video: HTMLVideoElement; layout: ClipLayout } | null;
}

export class PlaybackEngine {
  private videos = new Map<string, HTMLVideoElement>();
  /** Replacement audio elements keyed by clip id (denoised tracks etc.). */
  private clipAudio = new Map<string, HTMLAudioElement>();
  private voices = new Map<string, HTMLAudioElement>();
  private music: HTMLAudioElement | null = null;
  private musicAssetId: string | null = null;
  /** The piece of a cut song that was playing at the last sync: a change means a jump in the file. */
  private musicPiece: number | null = null;
  private music2: HTMLAudioElement | null = null;
  private music2AssetId: string | null = null;
  private music2Piece: number | null = null;
  private uppers: UpperClip[] = [];
  private upperVideos = new Map<string, HTMLVideoElement>();
  private activeUpper: UpperClip | null = null;
  private tailWall: number | null = null;
  private audioCtx: AudioContext | null = null;
  private chains = new Map<HTMLMediaElement, FxChain>();
  private project: VideoProject | null = null;
  private layouts: ClipLayout[] = [];
  private primaryIndex = -1;
  private mainEnd = 0;
  private speechSpans: SpeechSpan[] = [];
  /** The piece whose following piece was put ahead for the coming cut, and where (source seconds; -1 when it was left alone). */
  private cuedFor = -1;
  private cuedSource = -1;

  time = 0;
  playing = false;
  duration = 0;

  onTime: ((t: number) => void) | null = null;
  onEnded: (() => void) | null = null;
  onPlayingChange: ((playing: boolean) => void) | null = null;

  setProject(project: VideoProject, urls: Record<string, string>) {
    this.project = project;
    // While playing, remember which clip is on screen and where in its file, so an edit that
    // moves it (Earlier / Later, a clip removed before it) carries playback along with it.
    const playingLayout = this.playing && this.primaryIndex >= 0 ? this.layouts[this.primaryIndex] : undefined;
    const playingSource = playingLayout ? toSourceTime(playingLayout, this.time) : 0;
    this.layouts = layoutClips(project.clips);
    this.mainEnd = this.layouts.length ? this.layouts[this.layouts.length - 1].end : 0;
    this.duration = projectDuration(project.clips, project.uppers ?? []);
    this.speechSpans = project.music?.duck ? speechSpans(project) : [];

    const ids = new Set(project.clips.map((c) => c.id));
    for (const [id, video] of this.videos) {
      if (!ids.has(id)) {
        video.pause();
        video.removeAttribute("src");
        video.load();
        this.videos.delete(id);
      }
    }
    for (const clip of project.clips) {
      const url = urls[clip.assetId];
      if (!url) continue;
      let video = this.videos.get(clip.id);
      if (!video) {
        video = document.createElement("video");
        video.preload = "auto";
        video.playsInline = true;
        video.src = url;
        this.videos.set(clip.id, video);
      } else if (video.src !== url) {
        video.src = url;
      }
      video.playbackRate = clamp(clip.speed, 0.0625, 16);
      try {
        (video as HTMLVideoElement & { preservesPitch?: boolean }).preservesPitch = clip.preservePitch;
      } catch {
        /* unsupported */
      }
      video.volume = clamp(clip.volume, 0, 1);
      const replacementUrl = clip.audioAssetId ? urls[clip.audioAssetId] : undefined;
      video.muted = !!project.muteMain || clip.volume <= 0 || !!replacementUrl;
      let audio = this.clipAudio.get(clip.id);
      if (replacementUrl) {
        if (!audio) {
          audio = new Audio(replacementUrl);
          audio.preload = "auto";
          this.clipAudio.set(clip.id, audio);
        } else if (audio.src !== replacementUrl) audio.src = replacementUrl;
        audio.playbackRate = clamp(clip.speed, 0.0625, 16);
        try {
          (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = clip.preservePitch;
        } catch {
          /* unsupported */
        }
        audio.volume = project.muteMain ? 0 : clamp(clip.volume, 0, 1);
        audio.muted = !!project.muteMain;
      } else if (audio) {
        audio.pause();
        this.clipAudio.delete(clip.id);
      }
    }
    for (const [id, audio] of this.clipAudio) {
      if (!ids.has(id)) {
        audio.pause();
        this.clipAudio.delete(id);
      }
    }

    const voiceIds = new Set(project.voiceovers.map((v) => v.id));
    for (const [id, a] of this.voices) {
      if (!voiceIds.has(id)) {
        a.pause();
        this.voices.delete(id);
      }
    }
    for (const vo of project.voiceovers) {
      const url = urls[vo.assetId];
      if (!url) continue;
      let a = this.voices.get(vo.id);
      if (!a) {
        a = new Audio(url);
        a.preload = "auto";
        this.voices.set(vo.id, a);
      } else if (a.src !== url) a.src = url;
      a.volume = clamp(vo.volume, 0, 1);
    }

    const music = project.music;
    const musicUrl = music ? urls[music.assetId] : undefined;
    if (!music || !musicUrl) {
      this.music?.pause();
      this.music = null;
      this.musicAssetId = null;
    } else if (this.musicAssetId !== music.assetId) {
      this.music?.pause();
      this.music = new Audio(musicUrl);
      this.music.preload = "auto";
      this.musicAssetId = music.assetId;
    }

    const music2 = project.music2;
    const music2Url = music2 ? urls[music2.assetId] : undefined;
    if (!music2 || !music2Url) {
      this.music2?.pause();
      this.music2 = null;
      this.music2AssetId = null;
    } else if (this.music2AssetId !== music2.assetId) {
      this.music2?.pause();
      this.music2 = new Audio(music2Url);
      this.music2.preload = "auto";
      this.music2AssetId = music2.assetId;
    }

    const moved = playingLayout ? this.layouts.find((l) => l.clip.id === playingLayout.clip.id) : undefined;
    if (moved) this.time = toProjectTime(moved, clamp(playingSource, moved.clip.inPoint, moved.clip.outPoint));
    this.time = clamp(this.time, 0, this.duration);
    if (this.audioCtx) this.syncFx();
    if (this.playing && !this.layouts.length) this.pause();
    // Still playing but the clip under the playhead changed place or was replaced: the media
    // elements are still positioned for the old layout, so point them at the new one.
    else if (this.playing && (!moved || moved.index !== this.primaryIndex || moved.start !== playingLayout?.start)) this.activate(true);
    if (!this.playing) this.activate(false);
    this.setUpper(project.uppers ?? [], urls);
    // A layer that was just added or edited is put at the playhead at once (activate ran before it existed).
    this.syncUpper(false);
  }

  private setUpper(pieces: UpperClip[], urls: Record<string, string>) {
    this.uppers = pieces;
    this.activeUpper = null;
    const used = new Set<string>();
    for (const piece of pieces) {
      const url = urls[piece.clip.assetId];
      if (!url) continue;
      used.add(piece.clip.assetId);
      let v = this.upperVideos.get(piece.clip.assetId);
      if (!v) {
        v = document.createElement("video");
        v.preload = "auto";
        v.playsInline = true;
        v.src = url;
        this.upperVideos.set(piece.clip.assetId, v);
      } else if (v.src !== url) {
        v.src = url;
      }
      v.playbackRate = clamp(piece.clip.speed, 0.0625, 16);
      try {
        (v as HTMLVideoElement & { preservesPitch?: boolean }).preservesPitch = piece.clip.preservePitch;
      } catch {
        /* unsupported */
      }
      v.volume = clamp(piece.clip.volume, 0, 1);
      v.muted = !!piece.muted || piece.clip.volume <= 0 || !piece.clip.hasAudio;
    }
    for (const [assetId, v] of this.upperVideos) {
      if (!used.has(assetId)) {
        v.pause();
        v.removeAttribute("src");
        v.load();
        this.upperVideos.delete(assetId);
      }
    }
  }

  private syncUpper(force: boolean) {
    const piece = upperPieceAt(this.uppers, this.time);
    const activeAsset = piece ? piece.clip.assetId : null;
    for (const [assetId, v] of this.upperVideos) {
      if (assetId !== activeAsset && !v.paused) v.pause();
    }
    if (!piece) {
      this.activeUpper = null;
      return;
    }
    const v = this.upperVideos.get(piece.clip.assetId);
    if (!v) {
      this.activeUpper = null;
      return;
    }
    v.volume = clamp(piece.clip.volume, 0, 1);
    v.muted = !!piece.muted || piece.clip.volume <= 0 || !piece.clip.hasAudio;
    v.playbackRate = piece.clip.speed;
    const expected = upperSourceTime(piece, this.time);
    const changed = !this.activeUpper || this.activeUpper.clip.id !== piece.clip.id;
    if (force || changed || Math.abs(v.currentTime - expected) > (this.playing ? 0.15 : 0.002)) v.currentTime = expected;
    if (this.playing && v.paused) v.play().catch(() => undefined);
    if (!this.playing && !v.paused) v.pause();
    this.activeUpper = piece;
  }

  /** Routes a media element through the Web Audio preset chain (created on first play). */
  private applyFx(el: HTMLMediaElement, preset: AudioFxPreset, tones: readonly number[] = []) {
    const plain = preset === "none" && tones.length === 0;
    if (!this.audioCtx) {
      if (plain) return;
      try {
        this.audioCtx = new AudioContext();
      } catch {
        return;
      }
    }
    const ctx = this.audioCtx;
    let chain = this.chains.get(el);
    if (!chain) {
      if (plain) return;
      try {
        const source = ctx.createMediaElementSource(el);
        const notches = Array.from({ length: MAX_NOTCHES }, () => {
          const n = ctx.createBiquadFilter();
          n.type = "peaking";
          n.gain.value = 0;
          return n;
        });
        const highpass = ctx.createBiquadFilter();
        highpass.type = "highpass";
        const p1 = ctx.createBiquadFilter();
        p1.type = "peaking";
        const p2 = ctx.createBiquadFilter();
        p2.type = "peaking";
        const compressor = ctx.createDynamicsCompressor();
        const gain = ctx.createGain();
        let tail: AudioNode = source;
        for (const n of notches) tail = tail.connect(n);
        tail.connect(highpass).connect(p1).connect(p2).connect(compressor).connect(gain).connect(ctx.destination);
        chain = { source, highpass, peaks: [p1, p2], compressor, gain, notches, key: "none|" };
        this.chains.set(el, chain);
      } catch {
        return;
      }
    }
    const key = `${preset}|${tones.join(",")}`;
    if (chain.key === key) return;
    chain.notches.forEach((node, i) => {
      const f = tones[i];
      if (f) {
        node.type = "notch";
        node.frequency.value = f;
        node.Q.value = notchQ(f);
      } else {
        // Unused: a peaking filter with no gain passes everything unchanged.
        node.type = "peaking";
        node.gain.value = 0;
      }
    });
    const fx = audioFx(preset).web;
    chain.highpass.frequency.value = fx.highpass ?? 10;
    chain.peaks.forEach((node, i) => {
      const p = fx.peaks?.[i];
      node.frequency.value = p?.f ?? 1000;
      node.Q.value = p?.q ?? 1;
      node.gain.value = p?.gain ?? 0;
    });
    const c = fx.compressor;
    chain.compressor.threshold.value = c?.threshold ?? 0;
    chain.compressor.ratio.value = c?.ratio ?? 1;
    chain.compressor.attack.value = c?.attack ?? 0.003;
    chain.compressor.release.value = c?.release ?? 0.25;
    chain.compressor.knee.value = c?.knee ?? 0;
    chain.gain.gain.value = fx.gain;
    chain.key = key;
  }

  private syncFx() {
    if (!this.project) return;
    for (const clip of this.project.clips) {
      const el = this.clipAudio.get(clip.id) ?? this.videos.get(clip.id);
      if (el) this.applyFx(el, clip.audioFx ?? "none", clip.feedbackNotches ?? []);
    }
  }

  play() {
    if (!this.layouts.length) return;
    if (this.time >= this.duration - 0.02) this.time = 0;
    this.playing = true;
    this.syncFx();
    this.audioCtx?.resume().catch(() => undefined);
    this.activate(true);
    this.onPlayingChange?.(true);
  }

  pause() {
    this.playing = false;
    for (const v of this.videos.values()) if (!v.paused) v.pause();
    for (const a of this.clipAudio.values()) if (!a.paused) a.pause();
    for (const a of this.voices.values()) if (!a.paused) a.pause();
    this.music?.pause();
    this.music2?.pause();
    for (const v of this.upperVideos.values()) if (!v.paused) v.pause();
    this.tailWall = null;
    this.onPlayingChange?.(false);
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t: number) {
    this.time = clamp(t, 0, this.duration);
    this.tailWall = null;
    this.activate(this.playing);
    this.onTime?.(this.time);
  }

  private position(layout: ClipLayout, play: boolean) {
    const v = this.videos.get(layout.clip.id);
    if (!v) return;
    const st = toSourceTime(layout, this.time);
    const tolerance = play ? 0.08 : 0.002;
    if (Math.abs(v.currentTime - st) > tolerance) v.currentTime = st;
    if (play) v.play().catch(() => undefined);
    else if (!v.paused) v.pause();
    const a = this.clipAudio.get(layout.clip.id);
    if (a) {
      if (Math.abs(a.currentTime - st) > (play ? 0.12 : 0.002)) a.currentTime = st;
      if (play) a.play().catch(() => undefined);
      else if (!a.paused) a.pause();
    }
  }

  private syncVoiceovers(force: boolean) {
    const project = this.project;
    if (!project) return;
    for (const vo of project.voiceovers) {
      const a = this.voices.get(vo.id);
      if (!a) continue;
      const local = this.time - vo.start;
      const active = local >= 0 && local < vo.duration;
      if (!active) {
        if (!a.paused) a.pause();
        continue;
      }
      if (force || Math.abs(a.currentTime - local) > 0.3) a.currentTime = local;
      if (this.playing && a.paused) a.play().catch(() => undefined);
      if (!this.playing && !a.paused) a.pause();
    }
  }

  private inTail(): boolean {
    return this.layouts.length > 0 && this.duration > this.mainEnd + 1e-6 && this.time >= this.mainEnd - 1e-6;
  }

  private locate(t: number) {
    return this.inTail() ? null : locateFrame(this.layouts, t);
  }

  /**
   * Shortly before a cut, puts the next piece a little ahead when it makes no sound of its own,
   * by as much as the music is ahead of the picture. The picture then catches up with the music,
   * instead of the music being pulled back, which is heard as a skip.
   */
  private cueNext(primary: ClipLayout) {
    if (this.cuedFor === primary.index || primary.end - this.time > 0.5) return;
    this.cuedFor = primary.index;
    this.cuedSource = -1;
    const next = this.layouts[primary.index + 1];
    const music = this.music;
    const mt = this.musicTime(this.time);
    if (!next || !music || music.paused || mt === null) return;
    const silent = !!this.project?.muteMain || next.clip.volume <= 0;
    const nv = this.videos.get(next.clip.id);
    if (!silent || !nv || !nv.paused) return;
    if (locateFrame(this.layouts, primary.end - 0.001)?.secondary) return;
    const ahead = music.currentTime - mt;
    const lead = cueLead(Math.abs(ahead) < 0.3 ? ahead : null, next.end - next.start);
    if (lead <= 0) return;
    this.cuedSource = next.clip.inPoint + lead * next.clip.speed;
    nv.currentTime = this.cuedSource;
  }

  /** Where on the timeline the piece after the playing one starts when it was put ahead for this cut, else null. */
  private cuedStart(after: ClipLayout): number | null {
    const av = this.videos.get(after.clip.id);
    if (this.cuedFor !== this.primaryIndex || this.cuedSource < 0 || !av) return null;
    if (Math.abs(av.currentTime - this.cuedSource) >= 0.05) return null;
    return clamp(toProjectTime(after, this.cuedSource), after.start, after.end);
  }

  /**
   * crossing: playback simply ran on into the next piece, so the free-running sound (music, voice-over, top track) is left alone unless it has drifted.
   */
  private activate(play: boolean, crossing = false) {
    if (!crossing) this.cuedFor = -1;
    const loc = this.locate(this.time);
    if (!loc) {
      for (const v of this.videos.values()) if (!v.paused) v.pause();
      for (const a of this.clipAudio.values()) if (!a.paused) a.pause();
      this.primaryIndex = -1;
      this.syncMusic(!crossing);
      this.syncMusic2(!crossing);
      this.syncVoiceovers(!crossing);
      this.syncUpper(!crossing);
      return;
    }
    this.primaryIndex = loc.primary.index;
    const active = new Set<string>([loc.primary.clip.id]);
    if (loc.secondary) active.add(loc.secondary.clip.id);
    for (const [id, v] of this.videos) if (!active.has(id) && !v.paused) v.pause();
    for (const [id, a] of this.clipAudio) if (!active.has(id) && !a.paused) a.pause();
    this.position(loc.primary, play);
    if (loc.secondary) this.position(loc.secondary, play);
    const next = this.layouts[loc.primary.index + 1];
    if (next && !active.has(next.clip.id)) {
      const nv = this.videos.get(next.clip.id);
      if (nv && Math.abs(nv.currentTime - next.clip.inPoint) > 0.25) nv.currentTime = next.clip.inPoint;
    }
    this.syncMusic(!crossing);
    this.syncMusic2(!crossing);
    this.syncVoiceovers(!crossing);
    this.syncUpper(!crossing);
  }

  /**
   * Music position for project time t. Mirrors ffmpeg's `-stream_loop`:
   * the first pass plays from `startOffset`, later loops restart at 0.
   */
  private musicTime(t: number): number | null {
    const m = this.project?.music;
    if (!m) return null;
    return musicSourceTime(m, t);
  }

  musicGain(t: number): number {
    const m = this.project?.music;
    if (!m) return 0;
    let g = 1;
    if (m.fadeIn > 0 && t < m.fadeIn) g = Math.min(g, t / m.fadeIn);
    const end = musicFadeEnd(m, this.duration);
    if (m.fadeOut > 0 && t > end - m.fadeOut) g = Math.min(g, Math.max(0, (end - t) / m.fadeOut));
    g *= duckGain(this.speechSpans, t);
    return clamp(g * m.volume, 0, 1);
  }

  private syncMusic(force: boolean) {
    const music = this.music;
    if (!music) return;
    const mt = this.musicTime(this.time);
    if (mt === null) {
      if (!music.paused) music.pause();
      return;
    }
    const piece = this.project?.music ? musicPieceAt(this.project.music, this.time) : null;
    const jumped = piece !== this.musicPiece;
    this.musicPiece = piece;
    if (force || jumped || Math.abs(music.currentTime - mt) > 0.3) music.currentTime = mt;
    music.volume = this.musicGain(this.time);
    if (this.playing && music.paused) music.play().catch(() => undefined);
    if (!this.playing && !music.paused) music.pause();
  }

  private music2Time(t: number): number | null {
    const m = this.project?.music2;
    if (!m) return null;
    const clock = trackClock(m, t, this.duration);
    if (!clock) return null;
    return musicSourceTime(m, clock.time);
  }

  private music2Gain(t: number): number {
    const m = this.project?.music2;
    if (!m) return 0;
    const clock = trackClock(m, t, this.duration);
    if (!clock) return 0;
    let g = 1;
    if (m.fadeIn > 0 && clock.time < m.fadeIn) g = Math.min(g, clock.time / m.fadeIn);
    const end = musicFadeEnd(m, clock.duration);
    if (m.fadeOut > 0 && clock.time > end - m.fadeOut) g = Math.min(g, Math.max(0, (end - clock.time) / m.fadeOut));
    if (m.duck) g *= duckGain(this.speechSpans, t);
    return clamp(g * m.volume, 0, 1);
  }

  private syncMusic2(force: boolean) {
    const music = this.music2;
    if (!music) return;
    const mt = this.music2Time(this.time);
    if (mt === null) {
      if (!music.paused) music.pause();
      return;
    }
    const clock = this.project?.music2 ? trackClock(this.project.music2, this.time, this.duration) : null;
    const piece = this.project?.music2 && clock ? musicPieceAt(this.project.music2, clock.time) : null;
    const jumped = piece !== this.music2Piece;
    this.music2Piece = piece;
    if (force || jumped || Math.abs(music.currentTime - mt) > 0.3) music.currentTime = mt;
    music.volume = this.music2Gain(this.time);
    if (this.playing && music.paused) music.play().catch(() => undefined);
    if (!this.playing && !music.paused) music.pause();
  }

  /** Advances the clock from the playing media and returns what to draw. */
  tick(): EngineFrame {
    if (this.playing && this.layouts.length && this.primaryIndex >= 0) {
      const primary = this.layouts[this.primaryIndex];
      const v = this.videos.get(primary.clip.id);
      if (v) {
        const ended = v.ended || v.currentTime >= primary.clip.outPoint - 0.004;
        let t = ended ? primary.end : toProjectTime(primary, v.currentTime);
        t = clamp(t, primary.start, primary.end);
        this.time = t;
        this.cueNext(primary);
        const isLast = this.primaryIndex === this.layouts.length - 1;
        if (isLast && ended) {
          if (this.duration > this.mainEnd + 1e-6) {
            this.time = this.mainEnd;
            this.activate(true, true);
            this.onTime?.(this.time);
            return this.frame();
          }
          this.time = this.duration;
          this.pause();
          this.onTime?.(this.time);
          this.onEnded?.();
          return this.frame();
        }
        const loc = locateFrame(this.layouts, this.time);
        if (loc) {
          if (ended && loc.primary.index === this.primaryIndex) {
            const after = this.layouts[this.primaryIndex + 1];
            this.time = this.cuedStart(after) ?? after.start;
            this.activate(true, true);
          } else if (loc.primary.index !== this.primaryIndex) {
            if (loc.primary.index === this.primaryIndex + 1) this.time = this.cuedStart(loc.primary) ?? this.time;
            this.activate(true, true);
          } else if (loc.secondary) {
            const sv = this.videos.get(loc.secondary.clip.id);
            if (sv) {
              const expected = toSourceTime(loc.secondary, this.time);
              if (Math.abs(sv.currentTime - expected) > 0.15) sv.currentTime = expected;
              if (sv.paused && !sv.ended) sv.play().catch(() => undefined);
            }
          } else {
            for (const [id, other] of this.videos) if (id !== primary.clip.id && !other.paused) other.pause();
            for (const [id, other] of this.clipAudio) if (id !== primary.clip.id && !other.paused) other.pause();
          }
        }
        this.syncMusic(false);
        this.syncMusic2(false);
        this.syncVoiceovers(false);
        this.syncUpper(false);
      }
      this.onTime?.(this.time);
    } else if (this.playing && this.inTail()) {
      this.tailTick();
    }
    return this.frame();
  }

  private tailTick() {
    const piece = upperPieceAt(this.uppers, this.time);
    const v = piece ? this.upperVideos.get(piece.clip.assetId) : undefined;
    if (piece && v) {
      const ended = v.ended || v.currentTime >= piece.clip.outPoint - 0.004;
      const t = ended ? upperEnd(piece) : piece.start + (v.currentTime - piece.clip.inPoint) / piece.clip.speed;
      this.time = clamp(t, this.mainEnd, this.duration);
      this.tailWall = null;
    } else {
      const now = performance.now();
      const prev = this.tailWall;
      this.tailWall = now;
      if (prev !== null) this.time = clamp(this.time + (now - prev) / 1000, this.mainEnd, this.duration);
    }
    if (this.time >= this.duration - 0.02) {
      this.time = this.duration;
      this.pause();
      this.onTime?.(this.time);
      this.onEnded?.();
      return;
    }
    this.syncMusic(false);
    this.syncMusic2(false);
    this.syncVoiceovers(false);
    this.syncUpper(false);
    this.onTime?.(this.time);
  }

  private upperEntry(): { video: HTMLVideoElement; layout: ClipLayout } | null {
    const piece = upperPieceAt(this.uppers, this.time);
    if (!piece) return null;
    const v = this.upperVideos.get(piece.clip.assetId);
    if (!v) return null;
    return { video: v, layout: upperLayout(piece) };
  }

  frame(): EngineFrame {
    const loc = this.locate(this.time);
    const upper = this.upperEntry();
    if (!loc) return { time: this.time, primary: null, secondary: null, progress: 0, transition: "none", upper };
    const pv = this.videos.get(loc.primary.clip.id);
    const sv = loc.secondary ? this.videos.get(loc.secondary.clip.id) : undefined;
    return {
      time: this.time,
      primary: pv ? { video: pv, layout: loc.primary } : null,
      secondary: sv && loc.secondary ? { video: sv, layout: loc.secondary } : null,
      progress: loc.progress,
      transition: loc.secondary ? loc.secondary.clip.transition.type : "none",
      upper,
    };
  }

  dispose() {
    this.pause();
    for (const v of this.upperVideos.values()) {
      v.pause();
      v.removeAttribute("src");
      v.load();
    }
    this.upperVideos.clear();
    this.uppers = [];
    this.activeUpper = null;
    for (const v of this.videos.values()) {
      v.removeAttribute("src");
      v.load();
    }
    this.videos.clear();
    for (const a of this.clipAudio.values()) a.pause();
    this.clipAudio.clear();
    for (const a of this.voices.values()) a.pause();
    this.voices.clear();
    this.chains.clear();
    this.audioCtx?.close().catch(() => undefined);
    this.audioCtx = null;
    this.music = null;
    this.musicAssetId = null;
    this.music2 = null;
    this.music2AssetId = null;
    this.project = null;
    this.layouts = [];
  }
}

/** Position inside the music file for project time t (null = silence). */
export function musicSourceTime(m: { duration: number; startOffset: number; endTrim?: number; loop: boolean; pieces?: MusicPiece[] }, t: number): number | null {
  if (m.pieces?.length) {
    for (const { piece, start, end } of musicLayout(m)) if (t < end) return t >= start ? piece.from + (t - start) : null;
    return null;
  }
  const available = m.duration - m.startOffset;
  const span = musicSpan(m);
  if (span <= 0.05 || m.duration <= 0.05) return null;
  if (t < span) return m.startOffset + t;
  if (!musicLoops(m)) return null;
  return (t - available) % m.duration;
}

/** Single engine shared by the editor UI. */
export const engine = new PlaybackEngine();
