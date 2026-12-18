"use client";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Download, Square, CheckCircle2, FileText, Cpu, FolderOpen, HardDrive, Sparkles } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { useProject } from "./shared";
import { getFormat } from "@/lib/models/formats";
import { projectDuration } from "@/lib/models/timeline";
import { getAsset } from "@/lib/storage/db";
import { loadImages } from "@/lib/export/images";
import { friendlyExportError } from "@/lib/export/friendlyError";
import { exportProject, plannedSegments, DEFAULT_EXPORT_OPTIONS, outputFrame, type ExportOptions, type ExportProgress, type ExportResult } from "@/lib/ffmpeg/exporter";
import { requestDiskSink, supportsDiskStreaming, type OutputSink } from "@/lib/ffmpeg/sinks";
import { acquireWakeLock } from "@/lib/mobile/share";
import { setSingleThreadPreference, singleThreadPreferred, subscribeSingleThreadPreference, supportsMultithread, type FFmpegInfo } from "@/lib/ffmpeg/loader";
import { ffmpegEngine, RESOLUTION_PRESETS, type X264Preset } from "@/lib/ffmpegEngine";
import { GlTransitionRenderer } from "@/lib/gl/transitions";
import { needsCompositor } from "@/lib/playback/compositor";
import { safeFilename } from "@/lib/utils/download";
import { whileBusy } from "@/lib/utils/busy";
import { createFolderSink, exportFolderBridge, folderError, saveExportFile, useExportFolder, type ExportFolderInfo, type FolderSink, type SavedExport } from "@/lib/utils/exportFolder";
import { formatBytes, formatTime } from "@/lib/utils/time";
import { PanelHeader, PanelSection } from "@/components/ui/Panel";
import { phoneBridge } from "@/lib/phone/phoneBridge";
import { usePhone } from "@/lib/phone/phoneStore";
import { calmPrimary, calmSecondary, CalmRow } from "@/components/ui/Calm";
import { cx } from "@/lib/utils/cx";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Toggle } from "@/components/ui/Toggle";
import { Slider } from "@/components/ui/Slider";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ExportCheck, usePreflight } from "./ExportCheck";
import { ExportMore } from "./ExportMore";
import { ExportFolderRow } from "./ExportFolderRow";
import { TikTokReminders } from "@/components/chat/TikTokReminders";
import { usePublishProgress } from "@/lib/coach/publishProgress";

const PRESET_CHOICES: { id: X264Preset; label: string }[] = [
  { id: "ultrafast", label: "Fastest" },
  { id: "veryfast", label: "Fast" },
  { id: "medium", label: "Balanced" },
  { id: "slow", label: "Best quality (slow)" },
];

// Browser capabilities only exist on the client. Each is read through
// useSyncExternalStore with a server snapshot of false, so the pre-rendered
// HTML and the first client render agree (no hydration mismatch) and the real
// value appears right after hydration.
const noSubscribe = () => () => {};
let webglSupport: boolean | null = null;
const readWebgl = () => (webglSupport ??= GlTransitionRenderer.isSupported());
const no = () => false;

export function ExportPanel() {
  const project = useProject();
  const assetUrls = useEditor((s) => s.assetUrls);
  const [opts, setOpts] = useState<ExportOptions>(DEFAULT_EXPORT_OPTIONS);
  const disk = useSyncExternalStore(noSubscribe, supportsDiskStreaming, no);
  const multithread = useSyncExternalStore(noSubscribe, supportsMultithread, no);
  /** The threaded core stalled on this device before; every export is single-threaded now. */
  const singleThreadForced = useSyncExternalStore(subscribeSingleThreadPreference, singleThreadPreferred, no);
  const webgl = useSyncExternalStore(noSubscribe, readWebgl, no);
  const [toDiskChoice, setToDiskChoice] = useState<boolean | null>(null);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The video's file in the chosen folder, once it is fully written. */
  const [folderSaved, setFolderSaved] = useState<SavedExport | null>(null);
  /** The engine that actually ran (or is running) the latest export. */
  const [engine, setEngine] = useState<FFmpegInfo | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  /** An export is starting: the second half of a double click does nothing. */
  const runGuard = useRef(false);
  /** A GIF, transparent video or timeline is being made in the section below. */
  const [moreBusy, setMoreBusy] = useState(false);
  const [savingOpen, setSavingOpen] = useState(false);
  const preflight = usePreflight(project, { captionSource: opts.captionSource, includeCaptions: opts.includeCaptions, includeOverlays: opts.includeOverlays });
  const blocker = preflight.issues?.find((i) => i.severity === "error");
  const blocked = blocker ? `${blocker.title}. ${blocker.detail}` : null;
  const toDisk = toDiskChoice ?? disk;
  const setToDisk = setToDiskChoice;
  const folder = useExportFolder((s) => s.folder);
  // A missing folder opens the Saving row once, so the warning and its buttons are not hidden.
  const folderMissing = !!folder && !folder.ok;
  const [wasMissing, setWasMissing] = useState(false);
  if (folderMissing !== wasMissing) {
    setWasMissing(folderMissing);
    if (folderMissing) setSavingOpen(true);
  }

  const format = getFormat(project.formatId);
  const duration = projectDuration(project.clips, project.uppers ?? []);
  const frame = outputFrame(project, opts.resolution);
  const base = safeFilename(project.name);
  const hasTranslation = project.cues.some((c) => c.translatedText);
  const compositorNeeded = needsCompositor(project, 0, duration);
  const planned = useMemo(() => plannedSegments(project, { segmentSeconds: opts.segmentSeconds, fps: opts.fps }), [project, opts.segmentSeconds, opts.fps]);
  const segmentSummary = planned.length > 1 ? `${planned.length} segments` : "single pass";
  // planSegments() keeps a video in one pass while it is at most 1.5 segment
  // lengths (src/lib/ffmpeg/segments.ts); the panel starts at the default.
  const singlePassLimit = DEFAULT_EXPORT_OPTIONS.segmentSeconds * 1.5;
  const retryMultithread = () => {
    setSingleThreadPreference(false);
    ffmpegEngine.preferSingleThread = false;
    ffmpegEngine.cancel();
    setEngine(null);
  };

  const run = async () => {
    if (runGuard.current) return;
    runGuard.current = true;
    try {
      await whileBusy(async () => {
        setError(null);
        setResult(null);
        setFolderSaved(null);
        // The check above already read the media; an export that cannot finish is not started.
        if (blocked) {
          setError(blocked);
          return;
        }
        if (phoneBridge() && usePhone.getState().rendering) {
          setError("A video is already being made. Wait for it to finish.");
          return;
        }
        // With a folder chosen, the file goes straight there and no save window opens.
        const bridge = exportFolderBridge();
        let folderSink: FolderSink | null = null;
        if (bridge) {
          let chosen: ExportFolderInfo | null = null;
          try {
            chosen = await bridge.info();
          } catch {
            chosen = null;
          }
          if (chosen) {
            try {
              folderSink = await createFolderSink(bridge, `${base}.mp4`);
            } catch (e) {
              setError(folderError(e));
              return;
            }
          }
        }
        // No folder chosen: ask where to save, before the export starts.
        let sink: OutputSink | null = folderSink;
        if (!sink && toDisk) {
          try {
            sink = await requestDiskSink(`${base}.mp4`);
          } catch (e) {
            console.error("[export] save location failed", e);
            setError(friendlyExportError(e));
            return;
          }
          if (!sink) return;
        }
        /** Reads back an export saved straight to disk, for the Instagram panel. */
        const readBack = sink?.file?.bind(sink) ?? null;
        const controller = new AbortController();
        abortRef.current = controller;
        setProgress({ stage: "preparing", progress: 0, message: "Starting" });
        usePhone.getState().setRendering(true);
        setEngine(null);
        // A long export should not be interrupted by the screen going to sleep.
        const releaseLock = await acquireWakeLock();
        try {
          const imageIds = project.overlays.filter((o) => o.kind === "image").map((o) => (o as { assetId: string }).assetId);
          const images = await loadImages([...new Set(imageIds)]);
          const res = await exportProject(
            project,
            { getBlob: async (id) => (await getAsset(id))?.blob, getImage: (id) => images.get(id), urls: assetUrls },
            opts,
            (p) => {
              setProgress(p);
              if (p.engine) setEngine(p.engine);
            },
            controller.signal,
            sink ?? undefined,
          );
          setEngine(res.info);
          setResult(res);
          // The exporter closes a folder file itself; the sidecars are saved one after another.
          let videoSaved: SavedExport | null = folderSink?.saved() ?? null;
          if (res.video) videoSaved = await saveExportFile(res.video, res.fileName);
          if (res.srt) await saveExportFile(res.srt, `${base}.srt`);
          if (res.txt) await saveExportFile(res.txt, `${base}.txt`);
          if (res.vtt) await saveExportFile(res.vtt, `${base}.vtt`);
          if (videoSaved) setFolderSaved(videoSaved);
          // Desktop app: the finished video goes to the Instagram panel, which takes this panel's place.
          if (phoneBridge() && (res.video || readBack)) {
            usePhone.getState().setLastExport({
              video: res.video ?? null,
              loadVideo: res.video ? null : readBack,
              fileName: videoSaved?.name ?? res.fileName,
              savedTo: videoSaved?.folder ?? null,
              bytes: res.bytes,
              streamed: res.streamed,
              at: Date.now(),
              project,
            });
            useEditor.getState().setTool("instagram");
          }
        } catch (e) {
          console.error("[export] export failed", e);
          // No half-written file stays behind.
          if (folderSink) await folderSink.abort();
          setError(friendlyExportError(e));
          usePublishProgress.setState({ reelWanted: false });
        } finally {
          releaseLock();
          abortRef.current = null;
          setProgress(null);
          usePhone.getState().setRendering(false);
        }
      });
    } finally {
      runGuard.current = false;
    }
  };

  useEffect(() => {
    if (usePublishProgress.getState().takeExportRequest()) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const running = !!progress;
  const set = (patch: Partial<ExportOptions>) => setOpts((o) => ({ ...o, ...patch }));
  const rc = opts.rateControl;

  // The desktop app gets its own skin (globals.css); on the website the wrapper takes no part in layout.
  return (
    <div className={phoneBridge() ? "rf-skin" : "contents"}>
      <PanelHeader
        title="Export"
        body={
          <p className="rf-read-note" data-export-steps>Your video, made on this device.</p>
        }
      />
      <PanelSection className="rf-calm">
      <div>
      <ExportCheck state={preflight} />
      <CalmRow id="video" title="Video" summary={`${frame.width}×${frame.height} · ${opts.fps} fps · ${opts.codec === "h264" ? "H.264" : "H.265"}`}>
        <Field label="Resolution" right={`${frame.width}×${frame.height}`}>
          <Select value={opts.resolution} onChange={(e) => set({ resolution: e.target.value as ExportOptions["resolution"] })} disabled={running}>
            {RESOLUTION_PRESETS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id === "native" ? `${r.label} (${format.width}×${format.height})` : r.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="space-y-2.5">
          <Field label="Frame rate">
            <Select value={String(opts.fps)} onChange={(e) => set({ fps: Number(e.target.value) })} disabled={running}>
              <option value="24">24 fps</option>
              <option value="30">30 fps</option>
              <option value="60">60 fps</option>
            </Select>
          </Field>
          <Field label="Codec">
            <Select value={opts.codec} onChange={(e) => set({ codec: e.target.value as ExportOptions["codec"] })} disabled={running}>
              <option value="h264">H.264 (universal)</option>
              <option value="h265">H.265 / HEVC</option>
            </Select>
          </Field>
        </div>
        <Field label="Encoder speed">
          <Select value={opts.preset} onChange={(e) => set({ preset: e.target.value as X264Preset })} disabled={running}>
            {PRESET_CHOICES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Rate control">
          <Select value={rc.mode} onChange={(e) => set({ rateControl: e.target.value === "crf" ? { mode: "crf", crf: 23 } : { mode: "bitrate", kbps: 12000 } })} disabled={running}>
            <option value="crf">Constant quality (CRF)</option>
            <option value="bitrate">Target bitrate</option>
          </Select>
        </Field>
        {rc.mode === "crf" ? (
          <Slider label="Quality (lower = better)" value={rc.crf} min={14} max={32} step={1} format={(v) => `CRF ${v}`} onChange={(v) => set({ rateControl: { mode: "crf", crf: v } })} disabled={running} />
        ) : (
          <Slider label="Video bitrate" value={rc.kbps / 1000} min={2} max={80} step={0.5} format={(v) => `${v.toFixed(1)} Mbps`} onChange={(v) => set({ rateControl: { mode: "bitrate", kbps: Math.round(v * 1000) } })} disabled={running} />
        )}
        <Field label="HDR sources" hint="10-bit BT.2020 (PQ / HLG) clips are tone-mapped to SDR with zscale + tonemap so colours look right on every platform.">
          <Select value={opts.hdr} onChange={(e) => set({ hdr: e.target.value as ExportOptions["hdr"] })} disabled={running}>
            <option value="auto">Auto-detect and tone-map</option>
            <option value="tonemap">Always tone-map</option>
            <option value="passthrough">Never tone-map</option>
          </Select>
        </Field>
        <Toggle checked={opts.enhance} onChange={(v) => set({ enhance: v })} label="Enhance picture" description="Light denoise, sharper scaling and a touch of sharpening. Shows in the exported file only, not the preview. Slower." disabled={running} />
      </CalmRow>
      <CalmRow id="layers" title="Captions and text" summary={opts.includeCaptions && opts.includeOverlays ? "Captions, text, stickers" : opts.includeCaptions ? "Captions only" : opts.includeOverlays ? "Text and stickers only" : "None burned in"}>
        <Toggle checked={opts.includeCaptions} onChange={(v) => set({ includeCaptions: v })} label="Burn in captions" disabled={running} />
        {opts.includeCaptions && (
          <Field label="Caption language">
            <Select value={opts.captionSource} onChange={(e) => set({ captionSource: e.target.value as ExportOptions["captionSource"] })} disabled={running}>
              <option value="original">Original</option>
              <option value="translated" disabled={!hasTranslation}>
                Translated{hasTranslation ? "" : " (translate first)"}
              </option>
            </Select>
          </Field>
        )}
        <Toggle checked={opts.includeOverlays} onChange={(v) => set({ includeOverlays: v })} label="Include text and stickers" disabled={running} />
      </CalmRow>
      <CalmRow
        id="saving"
        title="Saving"
        summary={folder ? (folder.ok ? `Saves to ${folder.name}` : <span className="text-sys-red">Folder not found: {folder.name}</span>) : toDisk ? "You choose where to save" : "Downloads when done"}
        open={savingOpen}
        onToggle={setSavingOpen}
      >
        <ExportFolderRow disabled={running} />
        {!folder && (
          <Toggle
            checked={toDisk}
            onChange={setToDisk}
            label="Stream to a file on disk"
            description={disk ? "Uses the File System Access API; needed for long 4K renders" : "Not supported by this browser; the file downloads when done"}
            disabled={running || !disk}
          />
        )}
        <Toggle checked={opts.sidecars} onChange={(v) => set({ sidecars: v })} label="Also save .srt, .vtt and .txt" description="WebVTT includes word timings and speaker voices" disabled={running} />
      </CalmRow>
      <CalmRow id="advanced" title="Advanced" summary="Segments, render path">
        <Field
          label="Segment length"
          right={segmentSummary}
          hint={
            planned.length > 1
              ? `This export renders ${planned.length} segments; each is encoded, then written out before the next starts, so memory stays flat.`
              : opts.segmentSeconds > 0
                ? `This export is shorter than 1.5 segments, so it renders in a single pass (a short tail is merged into the previous segment).`
                : `The whole video is encoded in one pass; best for clips under ${singlePassLimit} s.`
          }
        >
          <Select value={String(opts.segmentSeconds)} onChange={(e) => set({ segmentSeconds: Number(e.target.value) })} disabled={running}>
            <option value="0">Single pass (best under {singlePassLimit} s)</option>
            <option value="10">10 s segments</option>
            <option value="20">20 s segments</option>
            <option value="40">40 s segments</option>
          </Select>
        </Field>
        <Field label="Render path">
          <Select value={opts.renderMode} onChange={(e) => set({ renderMode: e.target.value as ExportOptions["renderMode"] })} disabled={running}>
            <option value="auto">Auto ({compositorNeeded ? "compositor needed for GPU transitions / tracking" : "ffmpeg filters"})</option>
            <option value="filters">ffmpeg filters only</option>
            <option value="compositor">Canvas compositor (frame by frame)</option>
          </Select>
        </Field>
        {(opts.renderMode === "compositor" || (opts.renderMode === "auto" && compositorNeeded)) && (
          <Field label="Compositor frames" hint="Frames are handed to the encoder as images. JPEG is fast; PNG keeps every pixel exact at the cost of a slower, larger render.">
            <Select value={opts.intermediate} onChange={(e) => set({ intermediate: e.target.value as ExportOptions["intermediate"] })} disabled={running}>
              <option value="jpeg">JPEG (fast)</option>
              <option value="png">PNG, lossless (slower)</option>
            </Select>
          </Field>
        )}
        <div className="rf-read-note space-y-1">
          <p className="flex items-center gap-1.5">
            <Cpu size={12} />
            {engine
              ? `${running ? "Encoding with" : "Last export used"} ${engine.native ? "the Mac's ffmpeg" : `the ${engine.multithreaded ? "multi-threaded" : "single-threaded"} engine`}`
              : singleThreadForced
                ? "Single-threaded engine (the multi-threaded engine stalled on this device before)"
                : multithread
                  ? "Multi-threaded engine available"
                  : "Single-threaded engine (page is not cross-origin isolated)"}
          </p>
          <p className="flex items-center gap-1.5">
            <Sparkles size={12} /> {webgl ? "WebGL2 transitions available" : "WebGL2 unavailable: GPU transitions fall back to xfade"}
          </p>
        </div>
      </CalmRow>
      <ExportMore project={project} assetUrls={assetUrls} opts={opts} busy={running || moreBusy} setBusy={setMoreBusy} blocked={blocked} />
      </div>
      <div data-calm-bar className="sticky bottom-0 z-10 max-h-[70vh] space-y-2 overflow-y-auto border-t border-white/15 bg-sys-gray6 pb-1 pt-2">
        <div className="rf-read-note space-y-1">
          {singleThreadForced && (
            <p className="flex items-center gap-1.5 text-sys-orange">
              Multi-threaded engine is off after a stall.
              <button type="button" className="underline hover:text-white" onClick={retryMultithread} disabled={running}>
                Try it again
              </button>
            </p>
          )}
          <p className="flex items-center gap-1.5">
            <HardDrive size={12} /> {formatTime(duration)} of video · {frame.width}×{frame.height} @ {opts.fps} fps · {segmentSummary}
          </p>
        </div>
        {!running ? (
          <>
            <TikTokReminders />
            <button type="button" className={calmPrimary} onClick={run} disabled={!project.clips.length || moreBusy}>
              <Download size={16} /> Export MP4
            </button>
          </>
        ) : (
          <div className="space-y-2">
            <ProgressBar value={progress.stage === "loading" || progress.stage === "preparing" ? null : progress.progress} />
            <p className="rf-read-note">{progress.message}</p>
            {/* After the status line: the first <p> in this box is the live message. */}
            {progress.notice && <p className="rf-read-note rf-warn">{progress.notice}</p>}
            <button type="button" className={cx(calmSecondary, "w-full")} onClick={() => abortRef.current?.abort()}>
              <Square size={12} /> Cancel
            </button>
          </div>
        )}
        {error && <p className="rf-read-note rf-error whitespace-pre-wrap">{error}</p>}
        {result && (
          <div className="space-y-2">
            <p className="rf-read-note rf-ok flex items-center gap-1.5">
              <CheckCircle2 size={15} className="shrink-0" /> Rendered in {result.seconds.toFixed(0)} s · {formatBytes(result.bytes)} · {result.segments} segment{result.segments === 1 ? "" : "s"}
              {result.streamed ? " · saved to disk" : ""}
            </p>
            {folderSaved && (
              <p className="rf-read-note" data-export-saved>
                Saved in <b>{folderSaved.folder}</b> as <b>{folderSaved.name}</b>
              </p>
            )}
            <div className="flex flex-wrap gap-1.5">
              {folderSaved && (
                <button type="button" className={calmSecondary} onClick={() => void exportFolderBridge()?.reveal(folderSaved.id)} data-export-reveal>
                  <FolderOpen size={11} /> Show in Finder
                </button>
              )}
              {result.video && (
                <button type="button" className={calmSecondary} onClick={() => void saveExportFile(result.video!, result.fileName)}>
                  <Download size={11} /> MP4
                </button>
              )}
              {result.srt && (
                <button type="button" className={calmSecondary} onClick={() => void saveExportFile(result.srt!, `${base}.srt`)}>
                  <FileText size={11} /> SRT
                </button>
              )}
              {result.vtt && (
                <button type="button" className={calmSecondary} onClick={() => void saveExportFile(result.vtt!, `${base}.vtt`)}>
                  <FileText size={11} /> VTT
                </button>
              )}
              {result.txt && (
                <button type="button" className={calmSecondary} onClick={() => void saveExportFile(result.txt!, `${base}.txt`)}>
                  <FileText size={11} /> TXT
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      </PanelSection>
    </div>
  );
}
