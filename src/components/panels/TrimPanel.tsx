"use client";
import { useRef, useState } from "react";
import { Scissors, ArrowRightToLine, ArrowLeftToLine, ZoomOut, ZoomIn, Maximize, Minimize, Wand2, Square, ScanFace, Undo2 } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { useProject, useTargetClip, useSliderTx, useReelSlack } from "./shared";
import { RemoveMarkSection } from "@/components/watermark/RemoveMarkSection";
import { layoutClips, findLayout, toSourceTime } from "@/lib/models/timeline";
import { manualPan, setManualPan, SPEED_MAX, SPEED_MIN, TRANSITIONS, ZOOM_MAX, type Clip, type TransitionType } from "@/lib/models/project";
import { cutAfter, cutBefore, fillFrame, fitFrame, fitZoom, minZoom, splitClipAt } from "@/lib/models/clipOps";
import { getFormat } from "@/lib/models/formats";
import { getAsset, putAsset, getPeaks } from "@/lib/storage/db";
import { applyRemovals, findFillerWords, findSilences, mergeRanges, totalDuration, DEFAULT_FILLERS, OPTIONAL_FILLERS, DEFAULT_SILENCE, type TimeRange } from "@/lib/edit/magicCut";
import { enhanceAudio, ENHANCE_MODES, type EnhanceMode } from "@/lib/audio/enhance";
import { cleanClipsAudio } from "@/lib/audio/cleanClips";
import { autoReframe } from "@/lib/tracking/autoReframe";
import { AUDIO_FX } from "@/lib/audio/fx";
import { NEUTRAL_LOOK, isNeutralLook } from "@/lib/models/project";
import { parseCube } from "@/lib/color/cube";
import { Scopes } from "./Scopes";
import { matteClip } from "@/lib/matte/matte";
import { UserRoundMinus } from "lucide-react";
import { Mic, Radio, Volume2, Music2, VolumeX, Palette, Upload, RotateCcw } from "lucide-react";
import { uid } from "@/lib/utils/id";
import { formatTime, nowMs } from "@/lib/utils/time";
import { PanelHeader, PanelSection, EmptyState } from "@/components/ui/Panel";
import { CalmPanel, CalmGroup, CalmRow, calmPrimary, calmSecondary } from "@/components/ui/Calm";
import { Tile, TileGrid } from "@/components/ui/Tile";
import { Field } from "@/components/ui/Field";
import { Slider } from "@/components/ui/Slider";
import { Select } from "@/components/ui/Select";
import { Toggle } from "@/components/ui/Toggle";
import { NumberInput } from "@/components/ui/NumberInput";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useMlDevice } from "./useMlDevice";
import { FeedbackSection } from "./FeedbackSection";
import { StillLengthSection } from "./StillLengthSection";
import { BackgroundPicker } from "./trim/BackgroundPicker";
import { QUICK_TRANSITIONS, SPEEDS } from "./trim/constants";
import { mlDeviceLabel } from "@/lib/speech/mlDevice";

export function TrimPanel() {
  const project = useProject();
  const clip = useTargetClip();
  const update = useEditor((s) => s.update);
  const setNotice = useEditor((s) => s.setNotice);
  const tx = useSliderTx();
  const reelSlack = useReelSlack();
  const [more, setMore] = useState(false);
  const [enhanceMode, setEnhanceMode] = useState<EnhanceMode>("rnnoise");
  const [job, setJob] = useState<{ kind: "enhance" | "reframe" | "matte"; message: string; progress: number | null } | null>(null);
  const [matteFps, setMatteFps] = useState(8);
  const matteDevice = useMlDevice("matte");
  const [jobError, setJobError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [mcFillers, setMcFillers] = useState(true);
  const [mcExtra, setMcExtra] = useState(false);
  const [mcSilence, setMcSilence] = useState(true);
  const [mcGap, setMcGap] = useState(DEFAULT_SILENCE.minGap);
  const [mcScan, setMcScan] = useState<{ ranges: TimeRange[]; fillers: number; gaps: number } | null>(null);
  const [mcBusy, setMcBusy] = useState(false);
  const [showScopes, setShowScopes] = useState(false);
  const lutInputRef = useRef<HTMLInputElement>(null);
  const [lutError, setLutError] = useState<string | null>(null);

  const loadLut = async (file: File) => {
    setLutError(null);
    try {
      const text = await file.text();
      const lut = parseCube(text);
      const id = uid("asset");
      await putAsset({ id, projectId: project.id, name: file.name, type: "text/plain", size: file.size, blob: new Blob([text], { type: "text/plain" }), createdAt: nowMs() });
      edit((c) => void (c.look = { ...(c.look ?? NEUTRAL_LOOK), lutAssetId: id, lutName: lut.title || file.name.replace(/\.cube$/i, "") }));
      setNotice(`Applied LUT ${lut.title || file.name} (${lut.size}³).`);
    } catch (e) {
      setLutError(e instanceof Error ? e.message : String(e));
    }
  };

  const scanMagicCut = async () => {
    setMcBusy(true);
    try {
      const ranges: TimeRange[] = [];
      let fillers = 0;
      let gaps = 0;
      if (mcFillers) {
        const found = findFillerWords(project.cues, mcExtra ? [...DEFAULT_FILLERS, ...OPTIONAL_FILLERS, "you know"] : DEFAULT_FILLERS);
        fillers = found.length;
        ranges.push(...found);
      }
      if (mcSilence) {
        for (const l of layoutClips(project.clips)) {
          const peaks = await getPeaks(l.clip.assetId);
          if (!peaks) continue;
          const found = findSilences(peaks, l, { ...DEFAULT_SILENCE, minGap: mcGap });
          gaps += found.length;
          ranges.push(...found);
        }
      }
      setMcScan({ ranges: mergeRanges(ranges), fillers, gaps });
    } finally {
      setMcBusy(false);
    }
  };

  const applyMagicCut = () => {
    if (!mcScan) return;
    let stats = { removedSeconds: 0, cuesDropped: 0, clipsAfter: 0, clipsBefore: 0 };
    update((p) => void (stats = applyRemovals(p, mcScan.ranges)));
    setMcScan(null);
    setNotice(`Magic Cut removed ${stats.removedSeconds.toFixed(1)} s (${mcScan.fillers} filler words, ${mcScan.gaps} gaps).`);
  };

  if (!clip) {
    return (
      <>
        <PanelHeader title="Trim" />
        <PanelSection className="rf-calm">
          <EmptyState title="No clip to trim" description="Import a clip first, then select it on the timeline." />
        </PanelSection>
      </>
    );
  }

  /** Edits the target clip; `ripple` for edits that move the picture, so captions and the rest follow it. */
  const edit = (fn: (c: Clip) => void, history = true, ripple = false) =>
    update(
      (p) => {
        const c = p.clips.find((c) => c.id === clip.id);
        if (c) fn(c);
      },
      { history, ripple },
    );
  const format = getFormat(project.formatId);
  const frame = { width: format.width, height: format.height };
  const layouts = layoutClips(project.clips);
  const layout = findLayout(layouts, clip.id);
  const index = project.clips.findIndex((c) => c.id === clip.id);
  const hasNext = index >= 0 && index < project.clips.length - 1;
  const now = () => useEditor.getState().currentTime;
  const fit = fitZoom({ width: clip.width, height: clip.height }, frame);
  const zoomLabel = `${clip.zoom.toFixed(1)}×`;
  const quickTransition = QUICK_TRANSITIONS.find((t) => t.id === clip.transition.type)?.id ?? null;

  const doSplit = () => {
    let ok = false;
    update((p) => void (ok = splitClipAt(p, now()) !== null));
    setNotice(ok ? "Split the clip at the playhead." : "Move the playhead inside the clip to split it.");
  };
  const doCutBefore = () => {
    let ok = false;
    update((p) => void (ok = cutBefore(p, now())), { ripple: true });
    setNotice(ok ? "Removed everything before the playhead." : "Nothing to cut before the playhead.");
  };
  const doCutAfter = () => {
    let ok = false;
    update((p) => void (ok = cutAfter(p, now())), { ripple: true });
    setNotice(ok ? "Removed everything after the playhead." : "Nothing to cut after the playhead.");
  };
  const setToPlayhead = (which: "in" | "out") => {
    if (!layout) return;
    const s = toSourceTime(layout, now());
    edit(
      (c) => {
        if (which === "in") c.inPoint = Math.min(s, c.outPoint - 0.1);
        else c.outPoint = Math.max(s, c.inPoint + 0.1);
      },
      true,
      true,
    );
  };

  const runEnhance = async () => {
    setJobError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setJob({ kind: "enhance", message: "Starting", progress: null });
    try {
      const asset = await getAsset(clip.assetId);
      if (!asset) throw new Error("Source file is missing.");
      const { blob } = await enhanceAudio(asset.blob, { mode: enhanceMode, signal: controller.signal, onProgress: (message, progress) => setJob({ kind: "enhance", message, progress }) });
      const id = uid("asset");
      await putAsset({ id, projectId: project.id, name: `${clip.name} (clean).wav`, type: "audio/wav", size: blob.size, blob, createdAt: nowMs() });
      useEditor.getState().registerAsset(id, blob);
      edit((c) => {
        c.audioAssetId = id;
        c.audioLabel = ENHANCE_MODES.find((m) => m.id === enhanceMode)?.label ?? "Enhanced";
        c.hasAudio = true;
      });
      setNotice("Cleaned up the clip audio.");
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setJobError(e instanceof Error ? e.message : String(e));
    } finally {
      abortRef.current = null;
      setJob(null);
    }
  };

  const runCleanAll = async () => {
    setJobError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setJob({ kind: "enhance", message: "Starting", progress: null });
    try {
      const level = clip.audioFx === "loud" ? "loud" : "podcast";
      const ids = project.clips.map((c) => c.id);
      const { cleaned, levelled } = await cleanClipsAudio(project, ids, {
        level,
        signal: controller.signal,
        onProgress: (message, progress) => setJob({ kind: "enhance", message, progress }),
      });
      setNotice(`Cleaned ${cleaned} clip(s) and set ${levelled} to ${level === "loud" ? "Loud" : "Podcast"}. Undo puts it all back.`);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setJobError(e instanceof Error ? e.message : String(e));
    } finally {
      abortRef.current = null;
      setJob(null);
    }
  };

  const runReframe = async () => {
    setJobError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setJob({ kind: "reframe", message: "Starting", progress: null });
    try {
      const url = useEditor.getState().assetUrls[clip.assetId];
      if (!url) throw new Error("Source file is not loaded.");
      const keyframes = await autoReframe({ videoUrl: url, clip, frame, signal: controller.signal, onProgress: (message, progress) => setJob({ kind: "reframe", message, progress }) });
      edit((c) => void (c.reframe = { keyframes, label: "Face tracking" }));
      setNotice("The picture now follows the face.");
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setJobError(e instanceof Error ? e.message : String(e));
    } finally {
      abortRef.current = null;
      setJob(null);
    }
  };

  const runMatte = async () => {
    setJobError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setJob({ kind: "matte", message: "Starting", progress: null });
    try {
      const url = useEditor.getState().assetUrls[clip.assetId];
      if (!url) throw new Error("Source file is not loaded.");
      const matte = await matteClip({ videoUrl: url, clip, projectId: project.id, fps: matteFps, signal: controller.signal, onProgress: (message, progress) => setJob({ kind: "matte", message, progress }) });
      edit((c) => void (c.matte = matte));
      setNotice("Subject cut out. Text and stickers can now go behind it.");
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setJobError(e instanceof Error ? e.message : String(e));
    } finally {
      abortRef.current = null;
      setJob(null);
    }
  };

  return (
    <>
      <PanelHeader
        title="Trim"
        meta={
          <span className="flex min-w-0 gap-1 tabular-nums" title={`${clip.name} · ${formatTime(clip.duration)}`}>
            <span className="truncate">{clip.name}</span>
            <span className="shrink-0">· {formatTime(clip.duration)}</span>
          </span>
        }
        body={
          <p className="rf-read-note" data-trim-steps>
            <b>Park the playhead</b> where you want the cut. Works on the <b>highlighted clip</b>.
          </p>
        }
      />

      <CalmPanel
        bar={
          <>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={calmSecondary} onClick={doCutBefore}>
                <ArrowRightToLine size={16} /> Cut before
              </button>
              <button type="button" className={calmSecondary} onClick={doCutAfter}>
                <ArrowLeftToLine size={16} /> Cut after
              </button>
            </div>
            <button type="button" className={calmPrimary} onClick={doSplit} title="Split the clip at the playhead (S)">
              <Scissors size={16} /> Split
            </button>
          </>
        }
      >
      <StillLengthSection clip={clip} project={project} />

      <CalmGroup>
        <p className="rf-read-note" data-trim-cut-hint>
          <b>Cut before</b> removes everything left of the playhead, <b>Cut after</b> everything to the right.
        </p>
      </CalmGroup>

      <CalmRow id="trim-magic" title="Magic Cut" summary="Fillers and dead air">
        <Toggle checked={mcFillers} onChange={setMcFillers} label="Filler words" description={project.cues.some((c) => c.words?.length) ? "um, uh, er, hmm… from the caption word timings" : "Generate captions first to detect fillers"} />
        {mcFillers && (
          <div className="ml-3 border-l border-sys-gray5 pl-2">
            <Toggle checked={mcExtra} onChange={setMcExtra} label="Also cut “like”, “so”, “actually”, “you know”" description="More aggressive; review the result" />
          </div>
        )}
        <Toggle checked={mcSilence} onChange={setMcSilence} label="Dead air" description="Silent stretches found in the waveform" />
        {mcSilence && (
          <Field label="Minimum gap">
            <Select value={String(mcGap)} onChange={(e) => setMcGap(Number(e.target.value))}>
              <option value="0.5">0.5 s</option>
              <option value="0.7">0.7 s</option>
              <option value="1">1.0 s</option>
              <option value="1.5">1.5 s</option>
            </Select>
          </Field>
        )}
        {!mcScan ? (
          <Button variant="secondary" size="sm" className="w-full" onClick={scanMagicCut} disabled={mcBusy || !project.clips.length}>
            <Wand2 size={13} /> {mcBusy ? "Scanning…" : "Scan for fillers & dead air"}
          </Button>
        ) : (
          <div className="space-y-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2.5">
            <p className="rf-read">
              Found <b>{mcScan.fillers}</b> filler word{mcScan.fillers === 1 ? "" : "s"} and <b>{mcScan.gaps}</b> gap{mcScan.gaps === 1 ? "" : "s"} · saves {totalDuration(mcScan.ranges).toFixed(1)} s
            </p>
            <div className="flex gap-2">
              <Button variant="primary" size="sm" onClick={applyMagicCut} disabled={!mcScan.ranges.length}>
                <Scissors size={12} /> Delete filler words & dead air
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setMcScan(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </CalmRow>

      <CalmRow id="trim-speed" title="Speed" summary={`${clip.speed}×`}>
        <TileGrid cols={4}>
          {SPEEDS.map((s) => (
            <Tile key={s.value} icon={s.icon} label={s.label} active={Math.abs(clip.speed - s.value) < 1e-6} onClick={() => edit((c) => void (c.speed = s.value), true, true)} />
          ))}
        </TileGrid>
      </CalmRow>

      <CalmRow id="trim-next" title="Transition to the next clip" summary={QUICK_TRANSITIONS.find((t) => t.id === clip.transition.type)?.label ?? "Cut"}>
        <TileGrid cols={3}>
          {QUICK_TRANSITIONS.map((t) => (
            <Tile key={t.id} icon={t.icon} label={t.label} active={quickTransition === t.id} disabled={!hasNext} onClick={() => edit((c) => void (c.transition.type = t.id), true, true)} />
          ))}
        </TileGrid>
        {!hasNext && <p className="rf-read-note">This is the last clip. Transitions apply between clips.</p>}
      </CalmRow>

      <CalmRow id="trim-zoom" title="Picture zoom" summary={zoomLabel}>
        <TileGrid cols={4}>
          <Tile icon={<ZoomOut size={16} />} label="Out" onClick={() => edit((c) => void (c.zoom = Math.max(minZoom(fit), Math.round((c.zoom - 0.1) * 10) / 10)))} />
          <Tile icon={<ZoomIn size={16} />} label="In" onClick={() => edit((c) => void (c.zoom = Math.min(ZOOM_MAX, Math.round((c.zoom + 0.1) * 10) / 10)))} />
          <Tile icon={<Maximize size={16} />} label="Fill" active={Math.abs(clip.zoom - 1) < 1e-6} onClick={() => edit(fillFrame)} />
          <Tile icon={<Minimize size={16} />} label="Fit" active={Math.abs(clip.zoom - fit) < 1e-6} onClick={() => edit((c) => fitFrame(c, fit))} />
        </TileGrid>
      </CalmRow>

      <CalmRow id="trim-sound" title="Sound" summary={AUDIO_FX.find((f) => f.id === (clip.audioFx ?? "none"))?.label ?? "Off"}>
        <TileGrid cols={5}>
          {AUDIO_FX.map((f) => {
            const icon = f.id === "none" ? <VolumeX size={15} /> : f.id === "voice" ? <Mic size={15} /> : f.id === "podcast" ? <Radio size={15} /> : f.id === "loud" ? <Volume2 size={15} /> : <Music2 size={15} />;
            return <Tile key={f.id} icon={icon} label={f.label} active={(clip.audioFx ?? "none") === f.id} onClick={() => edit((c) => void (c.audioFx = f.id))} title={f.note} disabled={!clip.hasAudio} />;
          })}
        </TileGrid>
        <p className="rf-read-note">{AUDIO_FX.find((f) => f.id === (clip.audioFx ?? "none"))?.note}. The preview uses Web Audio; the export uses the matching ffmpeg filters.</p>
      </CalmRow>

      <CalmRow id="trim-feedback" title="Mic feedback" summary="Remove a whistle">
        <FeedbackSection key={clip.id} clip={clip} edit={edit} />
      </CalmRow>

      <CalmRow id="trim-colour" title="Colour" summary={isNeutralLook(clip.look) ? "As filmed" : "Changed"}>
        {!isNeutralLook(clip.look) && (
          <Button variant="secondary" size="xs" onClick={() => edit((c) => void (c.look = null))}>
            <RotateCcw size={11} /> Reset
          </Button>
        )}
        <Slider label="Warmth" value={clip.look?.warmth ?? 0} min={-1} max={1} step={0.01} format={(v) => (v >= 0 ? "+" : "") + v.toFixed(2)} onChange={(v) => edit((c) => void (c.look = { ...(c.look ?? NEUTRAL_LOOK), warmth: v }), false)} {...tx} />
        <Slider label="Brightness" value={clip.look?.brightness ?? 0} min={-0.5} max={0.5} step={0.01} format={(v) => (v >= 0 ? "+" : "") + v.toFixed(2)} onChange={(v) => edit((c) => void (c.look = { ...(c.look ?? NEUTRAL_LOOK), brightness: v }), false)} {...tx} />
        <Slider label="Contrast" value={clip.look?.contrast ?? 1} min={0.5} max={1.5} step={0.01} format={(v) => v.toFixed(2)} onChange={(v) => edit((c) => void (c.look = { ...(c.look ?? NEUTRAL_LOOK), contrast: v }), false)} {...tx} />
        <Slider label="Saturation" value={clip.look?.saturation ?? 1} min={0} max={2} step={0.01} format={(v) => v.toFixed(2)} onChange={(v) => edit((c) => void (c.look = { ...(c.look ?? NEUTRAL_LOOK), saturation: v }), false)} {...tx} />
        <input ref={lutInputRef} type="file" accept=".cube" className="hidden" onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) loadLut(f);
        }} />
        {clip.look?.lutAssetId ? (
          <div className="flex items-center justify-between rounded-lg border border-sys-gray4 bg-sys-gray5 px-2 py-1.5 text-[12px]">
            <span className="flex items-center gap-1.5 truncate">
              <Palette size={13} className="text-sys-purple" /> {clip.look.lutName ?? "LUT"}
            </span>
            <Button variant="ghost" size="xs" onClick={() => edit((c) => void (c.look = { ...(c.look ?? NEUTRAL_LOOK), lutAssetId: null, lutName: null }))}>
              Remove
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" className="w-full" onClick={() => lutInputRef.current?.click()}>
            <Upload size={13} /> Load a .cube LUT
          </Button>
        )}
        {lutError && <p className="rf-read-note rf-error">{lutError}</p>}
        <Toggle checked={showScopes} onChange={setShowScopes} label="Show scopes" description="Histogram and vectorscope of the preview" />
        {showScopes && <Scopes />}
      </CalmRow>

      <CalmRow id="trim-background" title="Background" summary={clip.background === "#000000" ? "Black" : clip.background === "#ffffff" ? "White" : clip.background.toUpperCase()}>
        <BackgroundPicker value={clip.background} onChange={(color) => edit((c) => void (c.background = color))} />
        <p className="rf-read-note">
          <b>Zoom Out past 1×</b> shrinks the picture and leaves bands above and below in this colour. On the feed, Instagram crops 9:16 to 4:5, so the bands mostly get cut off.
        </p>
        <p className="rf-read-note">
          The yellow bars on the timeline are the sound: tall where you&apos;re talking, flat in the gaps. <b>Cut in a gap.</b>
        </p>
      </CalmRow>

      <RemoveMarkSection clip={clip} />
      <CalmRow id="trim-more" title="More options" summary="Framing, audio, cut-out" open={more} onToggle={setMore}>
      {more && (
        <>
          <CalmGroup title="In / out points">
            <div className="grid grid-cols-2 gap-2">
              <Field label="In" right={<button type="button" className="text-sys-blue hover:underline" onClick={() => setToPlayhead("in")}>playhead</button>}>
                <NumberInput value={clip.inPoint} min={0} max={clip.outPoint - 0.1} suffix="s" onCommit={(v) => edit((c) => void (c.inPoint = v), true, true)} />
              </Field>
              <Field label="Out" right={<button type="button" className="text-sys-blue hover:underline" onClick={() => setToPlayhead("out")}>playhead</button>}>
                <NumberInput value={clip.outPoint} min={clip.inPoint + 0.1} max={clip.duration} suffix="s" onCommit={(v) => edit((c) => void (c.outPoint = v), true, true)} />
              </Field>
            </div>
            <p className="rf-read-note">
              Output length {formatTime((clip.outPoint - clip.inPoint) / clip.speed)}. Drag the block edges on the timeline for fine trimming{reelSlack ? "; drag them out past the ends to bring back more of the source video" : ""}.
            </p>
          </CalmGroup>
          <CalmGroup title="Speed & pitch">
            <Slider label="Playback speed" value={clip.speed} min={SPEED_MIN} max={SPEED_MAX} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => edit((c) => void (c.speed = v), false, true)} {...tx} />
            <Toggle checked={clip.preservePitch} onChange={(v) => edit((c) => void (c.preservePitch = v))} label="Preserve voice pitch" description="Off shifts the pitch with the speed" />
          </CalmGroup>
          <CalmGroup title="Framing">
            <Slider
              label="Crop zoom"
              value={clip.zoom}
              // The exact Fit value (not step-aligned), so Home shows the whole picture precisely; End then reaches
              // ~3.996 rather than 4 (visually identical, "4.00x") since native range steps are computed from min,
              // and 4 is not exactly min + n*step for a fractional min like this.
              min={minZoom(fit)}
              max={ZOOM_MAX}
              step={0.01}
              format={(v) => `${Math.max(minZoom(fit), v).toFixed(2)}×`}
              onChange={(v) => edit((c) => void (c.zoom = Math.max(minZoom(fit), v)), false)}
              {...tx}
            />
            <Slider label="Pan X" value={manualPan(clip).x} min={-1} max={1} step={0.005} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => edit((c) => setManualPan(c, { ...manualPan(c), x: v }), false)} {...tx} />
            <Slider label="Pan Y" value={manualPan(clip).y} min={-1} max={1} step={0.005} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => edit((c) => setManualPan(c, { ...manualPan(c), y: v }), false)} {...tx} />
            <p className="rf-read-note">With the Trim tool active you can also drag the video in the preview to pan it.</p>
          </CalmGroup>
          <CalmGroup title="Transition">
            <Field label="Type">
              <Select value={clip.transition.type} onChange={(e) => edit((c) => void (c.transition.type = e.target.value as TransitionType), true, true)} disabled={!hasNext}>
                {TRANSITIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Slider label="Duration" value={clip.transition.duration} min={0.2} max={2} step={0.05} format={(v) => `${v.toFixed(2)} s`} onChange={(v) => edit((c) => void (c.transition.duration = v), false, true)} disabled={!hasNext || clip.transition.type === "none"} {...tx} />
          </CalmGroup>
          <CalmGroup title="Audio">
            <Slider label="Clip volume" value={clip.volume} min={0} max={2} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => edit((c) => void (c.volume = v), false)} disabled={!clip.hasAudio} {...tx} />
            {clip.audioAssetId ? (
              <div className="flex items-center justify-between rf-read-face rounded-lg border border-sys-green/40 bg-sys-green/10 px-2 py-1.5 text-[13px] text-sys-green">
                <span>Using cleaned audio ({clip.audioLabel ?? "enhanced"})</span>
                <Button variant="ghost" size="xs" onClick={() => edit((c) => void ((c.audioAssetId = null), (c.audioLabel = null)))}>
                  <Undo2 size={11} /> Original
                </Button>
              </div>
            ) : (
              <>
                <Field label="Noise removal" hint="Runs ffmpeg's RNNoise / spectral denoisers on this device and swaps in the cleaned track.">
                  <Select value={enhanceMode} onChange={(e) => setEnhanceMode(e.target.value as EnhanceMode)} disabled={!!job}>
                    {ENHANCE_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                {job?.kind !== "enhance" && (
                  <Button variant="secondary" size="sm" className="w-full" onClick={runEnhance} disabled={!!job || !clip.hasAudio}>
                    <Wand2 size={13} /> Clean up audio
                  </Button>
                )}
                {job?.kind !== "enhance" && project.clips.length > 1 && (
                  <>
                    <Button variant="secondary" size="sm" className="w-full" onClick={runCleanAll} disabled={!!job || !project.clips.some((c) => c.hasAudio)}>
                      <Wand2 size={13} /> Clean and level all clips
                    </Button>
                    <p className="rf-read-note">Removes noise from every clip and gives them one volume preset. The exact levels are heard in the exported video.</p>
                  </>
                )}
              </>
            )}
          </CalmGroup>
          <CalmGroup title="Subject cut-out">
        {clip.matte ? (
          <div className="flex items-center justify-between rf-read-face rounded-lg border border-sys-green/40 bg-sys-green/10 px-2 py-1.5 text-[13px] text-sys-green">
            <span>Background removed ({clip.matte.count} masks @ {clip.matte.fps} fps)</span>
            <Button variant="ghost" size="xs" onClick={() => edit((c) => void (c.matte = null))}>
              <Undo2 size={11} /> Restore
            </Button>
          </div>
        ) : (
          job?.kind !== "matte" && (
            <>
              <Field label="Mask rate" hint={`Higher is smoother but slower; MODNet runs on this device (${mlDeviceLabel(matteDevice)}${matteDevice ? ", last run" : ""}), about 0.1–0.5 s per frame on WebGPU.`}>
                <Select value={String(matteFps)} onChange={(e) => setMatteFps(Number(e.target.value))}>
                  <option value="4">4 masks / s (fast)</option>
                  <option value="8">8 masks / s</option>
                  <option value="15">15 masks / s (smooth)</option>
                </Select>
              </Field>
              <Button variant="secondary" size="sm" className="w-full" onClick={runMatte} disabled={!!job}>
                <UserRoundMinus size={13} /> Cut out the subject
              </Button>
            </>
          )
        )}
        <p className="rf-read-note">Removes the background from the person in the clip without a green screen. Then place text or stickers behind them (Text / Picture → “Behind the subject”), and pick a background colour above.</p>
      </CalmGroup>

      <CalmGroup title="Auto-reframe">
            {clip.reframe ? (
              <div className="flex items-center justify-between rf-read-face rounded-lg border border-sys-green/40 bg-sys-green/10 px-2 py-1.5 text-[13px] text-sys-green">
                <span>Following the subject ({clip.reframe.keyframes.length} keyframes)</span>
                <span className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="xs" onClick={runReframe} disabled={!!job} title="Scan this clip again">
                    <RotateCcw size={11} /> Again
                  </Button>
                  <Button variant="ghost" size="xs" onClick={() => edit((c) => void (c.reframe = null))}>
                    <Undo2 size={11} /> Static
                  </Button>
                </span>
              </div>
            ) : (
              job?.kind !== "reframe" && (
                <Button variant="secondary" size="sm" className="w-full" onClick={runReframe} disabled={!!job}>
                  <ScanFace size={13} /> Follow the face automatically
                </Button>
              )
            )}
            <p className="rf-read-note">Finds the person with MediaPipe and moves the pan like a camera operator so their head stays centred in the {format.ratio} frame.</p>
            {job && (
              <div className="space-y-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2.5">
                <ProgressBar value={job.progress} />
                <p className="rf-read-note">{job.message}</p>
                <Button variant="outline" size="xs" onClick={() => abortRef.current?.abort()}>
                  <Square size={11} /> Cancel
                </Button>
              </div>
            )}
            {jobError && <p className="rf-read-note rf-error">{jobError}</p>}
          </CalmGroup>
        </>
      )}
      </CalmRow>
      </CalmPanel>
    </>
  );
}
