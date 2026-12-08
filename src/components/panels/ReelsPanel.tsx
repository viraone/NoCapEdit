"use client";
/**
 * Reels: the local model reads the transcript, picks the best moments and each
 * becomes its own reel project (source's frame format, captions carried over).
 * Without captions there is no transcript to read, so Make reels generates the
 * subtitles right here first (default Whisper model, on this device) and then
 * cuts the reels, one press for both. The Subtitles tool still lets the user
 * pick the model, language or speakers before pressing it.
 */
import ProblemLogButton from "@/components/errors/ProblemLogButton";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cx } from "@/lib/utils/cx";
import { ArrowLeft, ArrowRight, Clapperboard, Copy, KeyRound, Square, Captions, RefreshCw, AlertTriangle, Loader2 } from "lucide-react";
import { ReelPreview } from "./ReelPreview";
import { ReelCard } from "./reels/ReelCard";
import { ReelTiles } from "./reels/ReelTiles";
import { ReelSubtitlesBar } from "./reels/ReelSubtitlesBar";
import { ReelRunTimes } from "./reels/ReelRunTimes";
import { StepStrip } from "./reels/StepStrip";
import { STALL_NOTICE_SECONDS, STRETCH_STEP } from "./reels/constants";
import { rememberTikTok } from "@/lib/coach/audience";
import { useEditor } from "@/store/editorStore";
import { useReelChat } from "@/lib/chat/chatStore";
import { phoneBridge } from "@/lib/phone/phoneBridge";
import { useProject, useReelSlack } from "./shared";
import { recaptionFromSource } from "@/lib/edit/reelStretch";
import { DEFAULT_REEL_SETTINGS, isEmptyReel, listReels, loadReelSettings, makeReels, recutReel, saveReelSettings, type ReelProgress, type ReelSettings } from "@/lib/edit/reelMaker";
import { reelsFor, reelsHref, reelsTool, type ReelPlatform } from "@/lib/edit/reelPlatform";
import { activeModel, listOllamaModels, loadAiSettings, localAiEnabled, saveAiSettings, type AiSettings } from "@/lib/edit/aiHighlights";
import { loadStudioModel, studioAiPatch, type StudioModel } from "@/lib/edit/studioModel";
import { AiModelFields } from "./AiModelFields";
import { useSharedKey } from "@/components/ai/useSharedKey";
import { AiKeyNote } from "@/components/ai/AiKeyNote";
import { withSharedKey, companyOfChoice, ownReelsKey, subscribeSharedKey } from "@/lib/ai/sharedKey";
import { useKeyUi } from "@/lib/ai/keyUiStore";
import { getFormat } from "@/lib/models/formats";
import { applyGeneratedCaptions, generateCaptions, hasSpeechTrack, type CaptionJobProgress } from "@/lib/speech/generateCaptions";
import { DEFAULT_WHISPER_MODEL } from "@/lib/speech/transcriber";
import { checkReelSubtitles } from "@/lib/edit/checkReelSubtitles";
import { useRunTimes, type ActiveRun } from "./reels/useRunTimes";
import { CAPTION_RULES } from "@/lib/speech/captionBuilder";
import { getPreset } from "@/lib/captions/presets";
import { resetMlWorker } from "@/lib/speech/mlClient";
import type { ReelFraming } from "@/lib/tracking/framing";
import type { VideoProject } from "@/lib/models/project";
import { deleteProject, getProject, getProjectThumb, saveProject } from "@/lib/storage/db";
import { formatTime, nowMs } from "@/lib/utils/time";
import { PanelHeader, EmptyState } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { CalmPanel, CalmGroup, CalmRow, calmPrimary } from "@/components/ui/Calm";

export function ReelsPanel({ platform }: { platform?: ReelPlatform } = {}) {
  const project = useProject();
  const times = useRunTimes();
  const router = useRouter();
  const format = getFormat(project.formatId);
  /** Inside a reel the panel lists its siblings from the source video instead of cutting more. */
  const isReel = !!(project.sourceProjectId && project.reel);
  const tiktok = platform === "tiktok";
  const listOwner = isReel ? project.sourceProjectId! : project.id;
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [aiAvailable, setAiAvailable] = useState(localAiEnabled);
  const [aiSettings, setAiSettings] = useState<AiSettings>(loadAiSettings);
  const { website, saved } = useSharedKey();
  const usedAi = website ? withSharedKey(aiSettings, saved) : aiSettings;
  const [settings, setSettings] = useState<ReelSettings>(loadReelSettings);
  const [models, setModels] = useState<string[] | null>(null);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [modelsPending, setModelsPending] = useState(false);
  const [studio, setStudio] = useState<StudioModel | null>(null);
  const isLocalPage = typeof location !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  /** On a public site Chrome gates requests to this computer behind a "local network" permission prompt. */
  const permissionHint = isLocalPage ? "" : " Chrome asks whether this site may reach Ollama on your computer: choose Allow in the prompt. If you dismissed it, click the icon left of the address bar, set Local network access to Allow, and reload.";
  const [reels, setReels] = useState<VideoProject[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [job, setJob] = useState<(ReelProgress & { started: number; /** When the last progress report arrived. */ at: number }) | null>(null);
  /** Seconds since the last progress report: a long quiet spell means the cut is stuck. */
  const [quiet, setQuiet] = useState(0);
  const lastReportRef = useRef(0);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const hasCues = project.cues.length > 0;
  /** Make reels pressed without captions: subtitles being generated right here, before the reels are cut. */
  const [captionJob, setCaptionJob] = useState<CaptionJobProgress | null>(null);
  /** True while a Make reels press is doing both steps (subtitles, then reels), so the reel card shows step 2 of 2. */
  const [twoStep, setTwoStep] = useState(false);
  const [captionError, setCaptionError] = useState<string | null>(null);
  const captionAbortRef = useRef<AbortController | null>(null);
  const [punchIns, setPunchIns] = useState(false);
  const [framing, setFraming] = useState<ReelFraming>(tiktok ? "wide" : "waist");
  const [preview, setPreview] = useState<VideoProject | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Inside a one-clip reel: how much of the source video its clip can still be dragged out to show.
  const slack = useReelSlack();
  const only = project.clips.length === 1 ? project.clips[0] : null;
  const canStretch = slack && only ? { before: only.inPoint + slack.before, after: only.duration - only.outPoint + slack.after } : null;

  const updateAi = (patch: Partial<AiSettings>) => {
    const next = { ...aiSettings, ...patch };
    setAiSettings(next);
    saveAiSettings(next);
  };
  const updateSettings = (patch: Partial<ReelSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveReelSettings(next);
  };
  const refreshModels = async () => {
    if (aiSettings.provider !== "ollama") return;
    setModelsError(null);
    setModelsPending(true);
    try {
      setModels(await listOllamaModels(aiSettings.endpoint, AbortSignal.timeout(30000)));
    } catch (e) {
      setModels(null);
      const timedOut = e instanceof DOMException && e.name === "TimeoutError";
      setModelsError((timedOut ? "Ollama didn't answer within 30 s." : "Couldn't list models: is Ollama running?") + permissionHint);
    } finally {
      setModelsPending(false);
    }
  };
  const refreshReels = async () => {
    const list = reelsFor(await listReels(listOwner), platform);
    setReels(list);
    if (isReel) setSourceName((await getProject(listOwner))?.name ?? null);
    const entries: Record<string, string> = {};
    for (const r of list) {
      const t = await getProjectThumb(r.id);
      if (t) entries[r.id] = URL.createObjectURL(t.blob);
    }
    setThumbs((old) => {
      for (const url of Object.values(old)) URL.revokeObjectURL(url);
      return entries;
    });
  };
  useEffect(() => {
    const id = setTimeout(() => {
      void refreshReels();
      if (aiAvailable) void refreshModels();
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);
  useEffect(() => {
    if (isReel) return;
    rememberTikTok(project.id, tiktok);
  }, [project.id, isReel, tiktok]);
  useEffect(() => {
    let alive = true;
    void loadStudioModel().then((s) => {
      if (alive) setStudio(s);
    });
    return () => {
      alive = false;
    };
  }, []);
  // Keyed on the start time, not the whole job: every progress update makes a new job object, and
  // a timer rebuilt on each one never got to fire while updates came faster than once a second.
  const jobStarted = job?.started ?? null;
  const jobAt = job?.at ?? null;
  useEffect(() => {
    lastReportRef.current = jobAt ?? 0;
  }, [jobAt]);
  useEffect(() => {
    if (jobStarted === null) return;
    const id = setInterval(() => {
      setElapsed(Math.round((nowMs() - jobStarted) / 1000));
      setQuiet(Math.round((nowMs() - lastReportRef.current) / 1000));
    }, 1000);
    return () => {
      clearInterval(id);
      setQuiet(0);
    };
  }, [jobStarted]);
  useEffect(() => () => abortRef.current?.abort(), []);
  // The run lives in this panel: while it goes, tools and links stay put and closing the tab asks first.
  const running = !!job || !!captionJob;
  useEffect(() => {
    if (!running) return;
    const { setReelRun } = useEditor.getState();
    setReelRun(true);
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => {
      setReelRun(false);
      window.removeEventListener("beforeunload", ask);
    };
  }, [running]);
  /** Opens another project, unless a run would stop. */
  const go = (href: string) => {
    if (!useEditor.getState().holdForReelRun()) router.push(href);
  };
  const cancelCaptions = () => {
    if (!captionAbortRef.current) return;
    captionAbortRef.current.abort();
    captionAbortRef.current = null;
    resetMlWorker();
    setCaptionJob(null);
    setTwoStep(false);
  };
  useEffect(() => cancelCaptions, []);
  // Reload the stored settings whenever the shared key changes (other tabs, add/remove) and once
  // after mount, so settings moved by useSharedKey's one-time step are picked up.
  useEffect(() => {
    const reload = () => {
      setAiSettings(loadAiSettings());
      setError((e) => (e === "Add your AI key first, then press Make reels again." ? null : e));
    };
    const id = setTimeout(reload, 0);
    const unsub = subscribeSharedKey(reload);
    return () => {
      clearTimeout(id);
      unsub();
    };
  }, []);

  const run = async (active?: ActiveRun) => {
    if (job || captionJob) return;
    if (website && companyOfChoice(usedAi) !== null && ownReelsKey(usedAi) === "") {
      useKeyUi.getState().openWindow();
      setError("Add your AI key first, then press Make reels again.");
      return;
    }
    if (!useEditor.getState().project?.cues.length) {
      // Nothing to read yet: make the subtitles first, then come back here.
      void makeSubtitlesThenReels();
      return;
    }
    const activeRun = active ?? times.begin(project.id);
    const { timer, end } = activeRun;
    setError(null);
    setNote(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setElapsed(0);
    setJob({ stage: "Starting", progress: null, started: nowMs(), at: nowMs() });
    try {
      setJob((j) => (j ? { ...j, stage: "Checking for subtitles on screen", at: nowMs() } : j));
      await timer.step("Checking for subtitles", () => checkReelSubtitles(useEditor.getState().project!, {
        signal: controller.signal,
        onProgress: (fraction) => setJob((j) => (j ? { ...j, progress: fraction, stage: "Checking for subtitles on screen", at: nowMs() } : j)),
      }));
      setJob((j) => (j ? { ...j, progress: null, stage: "Starting", at: nowMs() } : j));
      const result = await makeReels({
        project: useEditor.getState().project!,
        count: settings.count,
        targetSeconds: settings.targetSeconds,
        settings: usedAi,
        signal: controller.signal,
        timer,
        punchIns: tiktok ? false : punchIns,
        framing,
        platform,
        onProgress: (p) => setJob((j) => (j ? { ...p, started: j.started, at: nowMs() } : j)),
      });
      await refreshReels();
      const short = result.found < settings.count ? ` The model only found ${result.found} moment${result.found === 1 ? "" : "s"} that fit ${settings.targetSeconds} s.` : "";
      const dup = result.skipped ? ` ${result.skipped} already existed and ${result.skipped === 1 ? "was" : "were"} skipped.` : "";
      const past = (result.pastEnd ?? 0) > 0 ? ` ${result.pastEnd} moment${result.pastEnd === 1 ? "" : "s"} past the end of the video ${result.pastEnd === 1 ? "was" : "were"} left out.` : "";
      const unfollowed = result.unfollowed > 0 ? ` ${result.unfollowed} ${result.unfollowed === 1 ? "was" : "were"} made without face following: the person detector would not load.` : "";
      const punched = result.punchedIn > 0 ? ` ${result.punchedIn} ${result.punchedIn === 1 ? "has" : "have"} punch-ins on the laughs.` : "";
      const punchFail = result.punchInsFailed > 0 ? ` Punch-ins were skipped on ${result.punchInsFailed}: the laugh finder would not load.` : "";
      setNote(`${result.made.length} reel${result.made.length === 1 ? "" : "s"} ready.${short}${dup}${past}${unfollowed}${punched}${punchFail}`);
      end("done");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        await refreshReels();
        setNote("Stopped. The reels finished so far are in the list; press Make reels to add the rest.");
        end("cancelled");
      } else {
        setError((e instanceof Error ? e.message : String(e)) + (/reach Ollama/i.test(String(e)) ? permissionHint : ""));
        end("failed");
      }
    } finally {
      abortRef.current = null;
      setJob(null);
      setTwoStep(false);
    }
  };
  /**
   * Make reels on a video without captions: transcribes on this device with
   * the default model, right here in the panel, puts the captions on the
   * project and then cuts the reels, so one press does both.
   */
  const makeSubtitlesThenReels = async () => {
    if (captionJob || job) return;
    setCaptionError(null);
    setError(null);
    setNote(null);
    const current = useEditor.getState().project!;
    if (!hasSpeechTrack(current.clips)) {
      setCaptionError("None of the clips has an audio track, so there is nothing to transcribe.");
      return;
    }
    const controller = new AbortController();
    captionAbortRef.current = controller;
    const cuesAtStart = current.cues;
    // Same default as the Subtitles panel: English unless the project knows better.
    const saved = current.captions.sourceLanguage;
    const language = saved && saved !== "auto" ? saved : "en";
    setCaptionJob({ message: "Getting ready", progress: null });
    setTwoStep(true);
    useEditor.getState().setNotice("Step 1 of 2: making the subtitles. The reels come right after.");
    const activeRun = times.begin(project.id);
    const { timer, end } = activeRun;
    let ready = false;
    try {
      const g = await timer.step("Making subtitles", () => generateCaptions({
        clips: current.clips,
        model: DEFAULT_WHISPER_MODEL,
        language,
        device: "auto",
        diarize: false,
        maxSpeakers: 3,
        rules: { ...CAPTION_RULES, maxWords: getPreset(current.subtitleStyle.presetId).wordsPerCue ?? CAPTION_RULES.maxWords },
        signal: controller.signal,
        onProgress: setCaptionJob,
      }));
      // The user may have moved on to another project while it ran.
      if (useEditor.getState().project?.id !== current.id) {
        end("cancelled");
        return;
      }
      if (!g) {
        setCaptionError("No speech was found in the video, so there is no transcript to read.");
        end("failed");
        return;
      }
      useEditor.getState().update((p) => void applyGeneratedCaptions(p, cuesAtStart, g, language, false, current.clips));
      useEditor.getState().setNotice(`Step 2 of 2: subtitles done (${g.cues.length} captions). Finding the best moments and cutting the reels now.`);
      ready = true;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") end("cancelled");
      else {
        setCaptionError(e instanceof Error ? e.message : String(e));
        end("failed");
      }
    } finally {
      captionAbortRef.current = null;
      setCaptionJob(null);
    }
    if (ready) void run(activeRun);
    else setTwoStep(false);
  };
  // "Make reels" from the project menu lands here: with captions it runs, without them it asks
  // for subtitles. The request is cleared from the store as it is taken, so a later visit does
  // not run it again (a ref would not do: Strict Mode's second effect pass would see it as taken).
  const reelsRequest = useEditor((s) => s.reelsRequest);
  useEffect(() => {
    if (!reelsRequest) return;
    const id = setTimeout(() => {
      useEditor.setState({ reelsRequest: 0 });
      void run();
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reelsRequest]);

  /** Cuts an empty reel again from its remembered range (no model needed); reloads it if it's the one open. */
  const recut = async (r: VideoProject) => {
    if (job) return;
    setError(null);
    setNote(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setElapsed(0);
    setJob({ stage: "Starting", progress: null, started: nowMs(), at: nowMs() });
    try {
      const source = isReel ? await getProject(listOwner) : useEditor.getState().project!;
      if (!source) throw new Error("The source video is no longer on this device.");
      await recutReel({ source, reel: r, signal: controller.signal, punchIns: tiktok ? false : punchIns, framing, onProgress: (p) => setJob((j) => (j ? { ...p, started: j.started, at: nowMs() } : j)) });
      await refreshReels();
      if (r.id === project.id) {
        await useEditor.getState().loadProject(r.id);
        useEditor.getState().setTool(reelsTool(platform));
      }
      setNote(`Reel ${r.reel?.index} is cut again.`);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(e instanceof Error ? e.message : String(e));
    } finally {
      abortRef.current = null;
      setJob(null);
    }
  };
  /** Copies the source's captions onto the reel being edited, for the range it shows (one undo step). */
  const recaptionCurrent = async () => {
    setError(null);
    setNote(null);
    const source = await getProject(listOwner);
    if (!source) {
      setError("The source video is no longer on this device.");
      return;
    }
    let n: number | null = null;
    useEditor.getState().update((p) => void (n = recaptionFromSource(p, source)));
    if (n === null) setError("Only a one-clip reel can take its captions from the source.");
    else setNote(`${n} caption${n === 1 ? "" : "s"} copied from the source video. Undo puts the old ones back.`);
  };
  /** Copies this video's captions onto every reel cut from it. The reels are saved, so Undo doesn't cover it. */
  const recaptionAll = async () => {
    setError(null);
    setNote(null);
    let done = 0;
    for (const r of reels) {
      if (isEmptyReel(r)) continue;
      const next = structuredClone(r);
      if (recaptionFromSource(next, project) === null) continue;
      await saveProject(next);
      done++;
    }
    await refreshReels();
    setNote(`Captions copied from this video to ${done} reel${done === 1 ? "" : "s"}.`);
  };
  // The progress card reads top-down: which reel, what step, any detail, the bar, then time and Cancel.
  const jobBlock = job && (
    <div className={cx("space-y-2 rounded-lg border p-3", twoStep ? "border-sys-blue/60 bg-sys-blue/10" : "border-sys-gray4 bg-sys-gray5")} role="status" aria-live="polite" data-reel-job>
      {twoStep && <StepStrip step={2} />}
      <p className="flex items-center gap-2 text-[13px] font-semibold leading-snug text-white" data-job-headline>
        <Loader2 size={14} className="shrink-0 animate-spin text-sys-blue" aria-hidden />
        <span>{job.reel ? `Cutting reel ${job.reel.n} of ${job.reel.of}${job.reel.title ? ` · ${job.reel.title}` : ""}` : job.stage}</span>
      </p>
      {job.reel && <p className="text-[13px] text-white">{job.stage}</p>}
      {job.detail && <p className="text-[12px] leading-snug text-label-2">{job.detail}</p>}
      <ProgressBar value={job.progress} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] tabular-nums text-label-2">{formatTime(elapsed, false)} elapsed</span>
        <Button variant="outline" size="sm" onClick={() => abortRef.current?.abort()}>
          <Square size={12} /> Cancel
        </Button>
      </div>
      {quiet >= STALL_NOTICE_SECONDS && (
        <p className="rf-read-note rf-warn" data-job-stalled>
          <b>No progress for {formatTime(quiet, false)}.</b> It may be stuck. Press Cancel, then Make reels again. Reels already made are kept.
        </p>
      )}
    </div>
  );

  /** The reel rows: thumbnail previews here, open in the editor, export, delete. In a reel, the one being edited is marked and a single click opens a sibling. */
  const reelList = () => (
    <ul className="space-y-1.5" data-reel-list>
      {reels.map((r) => {
        const current = isReel && r.id === project.id;
        // The reel being edited reads its length and start from the live project, so a trim or stretch shows at once.
        const shown = current ? project : r;
        // Land on the Reels tool so the list of siblings and the way back stay in view.
        const open = () => !current && go(reelsHref(r.id, platform));
        return (
          <ReelCard
            key={r.id}
            reel={r}
            shown={shown}
            current={current}
            thumb={thumbs[r.id]}
            isReel={isReel}
            busy={!!job}
            onOpen={open}
            onExport={() => go(`/editor?id=${r.id}&tool=export`)}
            onPreview={() => setPreview(r)}
            onRecut={recut}
            onDelete={async () => {
              await deleteProject(r.id);
              void refreshReels();
            }}
          />
        );
      })}
    </ul>
  );

  const showTiles = !!phoneBridge() && reels.length > 0 && !settingsOpen && !job && !captionJob && !error && !captionError;
  const subtitlesBar = !isReel && reels.length > 0 ? (
    <ReelSubtitlesBar
      source={project}
      version={reels}
      disabled={!!job || !!captionJob}
      onChanged={() => void refreshReels()}
    />
  ) : null;
  /** The run times box sits right under the subtitles bar wherever it shows, and never while a job runs. */
  const runTimes = !isReel && !job && !captionJob ? (
    <div className="mt-2">
      <ReelRunTimes runs={times.runs} projectId={project.id} />
    </div>
  ) : null;
  const banner = subtitlesBar || runTimes ? (
    <>
      {subtitlesBar}
      {runTimes}
    </>
  ) : null;
  const tiles = showTiles ? (
    <ReelTiles
      banner={banner}
      reels={reels}
      project={project}
      thumbs={thumbs}
      isReel={isReel}
      sourceName={sourceName}
      note={note}
      busy={!!job}
      onCoach={(r) => {
        if (isReel && r.id === project.id) {
          useEditor.getState().setTool("clips");
          useReelChat.getState().setOpen(true);
        } else {
          go(`/editor?id=${r.id}&coach=1`);
        }
      }}
      onEdit={(r) => {
        if (isReel && r.id === project.id) {
          useEditor.getState().setTool("clips");
        } else {
          go(`/editor?id=${r.id}&tool=clips`);
        }
      }}
      onExport={(r) => {
        if (isReel && r.id === project.id) {
          useEditor.getState().setTool("export");
        } else {
          go(`/editor?id=${r.id}&tool=export`);
        }
      }}
      onRecut={recut}
      onDelete={async (r) => {
        await deleteProject(r.id);
        await refreshReels();
      }}
      onSource={() => go(reelsHref(listOwner, platform))}
      onSettings={() => setSettingsOpen(true)}
      onClose={() => useEditor.getState().setPanelOpen(false)}
    />
  ) : null;
  const showTilesButton =
    phoneBridge() && reels.length > 0 && !showTiles && !job && !captionJob ? (
      <button
        type="button"
        data-reels-show-tiles
        className="mb-2 ml-1 self-start rounded px-2 py-1 text-[11px] text-sys-blue hover:bg-sys-gray6"
        onClick={() => {
          setSettingsOpen(false);
          setError(null);
          setCaptionError(null);
        }}
      >
        Show reel tiles
      </button>
    ) : null;

  if (isReel) {
    const backHref = reelsHref(project.sourceProjectId!, platform);
    return (
      <>
        {tiles}
        {showTilesButton}
        <PanelHeader
          title={platform === "tiktok" ? "TikTok Reels" : "Reels"}
          body={
            <>
              <p className="rf-read" data-reel-intro>
                <b>Reel {project.reel?.index}</b> of {reels.length || "?"}
                {project.reel?.title ? ` · ${project.reel.title}` : ""}
              </p>
              <button
                type="button"
                className="mt-1.5 flex max-w-full items-center gap-1 text-[12px] text-sys-blue hover:underline"
                onClick={() => go(backHref)}
                data-all-reels
                title={`Back to ${sourceName ? `"${sourceName}"` : "the source video"} and the list of all its reels. The source keeps the full transcript; Make reels there adds to this list.`}
              >
                <ArrowLeft size={12} className="shrink-0" />
                {/* A long source name ellipsizes instead of running past the end of the link. */}
                <span className="min-w-0 truncate">All reels{sourceName ? ` · ${sourceName}` : ""}</span>
              </button>
            </>
          }
        />
        <CalmPanel>
          {(isEmptyReel(project) || job || error || note) && (
            <CalmGroup title={isEmptyReel(project) ? "This reel is empty" : undefined}>
              {isEmptyReel(project) && !job && (
                <>
                  <p className="rf-read flex items-start gap-2" data-empty-reel>
                    <AlertTriangle size={15} className="mt-[3px] shrink-0 text-sys-orange" />
                    <span>
                      <b>The cut didn&apos;t finish</b>, so there&apos;s no video here. Cut it again (no model needed), or delete it from the source&apos;s list.
                    </span>
                  </p>
                  <Button variant="primary" size="sm" className="w-full" onClick={() => void recut(project)} data-recut-current>
                    <RefreshCw size={13} /> Cut this reel again
                  </Button>
                </>
              )}
              {jobBlock}
              {error && <p className="whitespace-pre-wrap text-[11px] text-sys-red">{error}</p>}
              {(error || captionError) && <ProblemLogButton />}
              {note && <p className="text-[11px] text-sys-green">{note}</p>}
            </CalmGroup>
          )}
          <CalmRow id="reels-all" title={`All reels (${reels.length})`} defaultOpen>
            {reels.length ? reelList() : <p className="rf-read-note">Loading…</p>}
          </CalmRow>
          {!isEmptyReel(project) && (
            <CalmRow id="reels-captions" title="Captions" summary="Make them again from the source">
              <p className="rf-read-note">
                Captions out of step with the speech? <b>Copy them again</b> from the source video&apos;s transcript, for the part this reel shows.
              </p>
              <Button variant="secondary" size="sm" className="w-full" onClick={() => void recaptionCurrent()} disabled={!!job} data-recaption>
                <Captions size={13} /> Captions again from the source
              </Button>
            </CalmRow>
          )}
          {canStretch && (canStretch.before > 0.05 || canStretch.after > 0.05) && (
            <CalmRow id="reels-more" title="More video" summary="Add a little before or after">
              <p className="rf-read-note" data-reel-stretch-hint>
                The source still has <b className="rf-mono">{formatTime(canStretch.before)}</b> before this reel and <b className="rf-mono">{formatTime(canStretch.after)}</b> after. <b>Add some</b> here, or drag either end of the clip on the timeline.
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" className="flex-1" disabled={!!job || canStretch.before < 0.5} onClick={() => useEditor.getState().requestStretch("before", Math.min(STRETCH_STEP, canStretch.before))} data-stretch-before>
                  <ArrowLeft size={13} /> +{Math.round(Math.min(STRETCH_STEP, canStretch.before))} s before
                </Button>
                <Button variant="secondary" size="sm" className="flex-1" disabled={!!job || canStretch.after < 0.5} onClick={() => useEditor.getState().requestStretch("after", Math.min(STRETCH_STEP, canStretch.after))} data-stretch-after>
                  +{Math.round(Math.min(STRETCH_STEP, canStretch.after))} s after <ArrowRight size={13} />
                </Button>
              </div>
              <p className="rf-read-note">The captions for the new part come from the source. Past the spare video the reel carries, it is cut again from the source; the timeline header shows the progress.</p>
            </CalmRow>
          )}
        </CalmPanel>
        {preview && <ReelPreview reel={preview} onClose={() => setPreview(null)} />}
      </>
    );
  }

  if (!aiAvailable && !(website && saved)) {
    const origin = typeof location !== "undefined" ? location.origin : "https://nocapedit.com";
    const command = `OLLAMA_ORIGINS=${origin} ollama serve`;
    /** Turns the Reels tool on in this browser; `provider` also picks who reads the transcript (Ollama stays the default otherwise). */
    const enable = (provider?: AiSettings["provider"]) => {
      try {
        localStorage.setItem("reelflow.localAi", "1");
      } catch {
        /* storage unavailable */
      }
      if (provider) updateAi({ provider });
      setAiAvailable(true);
    };
    const useStudio = () => {
      if (!studio) return;
      try {
        localStorage.setItem("reelflow.localAi", "1");
      } catch {
        /* storage unavailable */
      }
      updateAi(studioAiPatch(studio, origin));
      setAiAvailable(true);
    };
    return (
      <>
        {tiles}
        {showTilesButton}
        <PanelHeader
          title={platform === "tiktok" ? "TikTok Reels" : "Reels"}
          body={
            <p className="rf-read" data-reels-choose>
              A model <b>reads your transcript</b> and picks the best moments. <b>Choose how it runs.</b>
            </p>
          }
        />
        <CalmPanel
          bar={
            studio ? (
              <button type="button" className={calmPrimary} onClick={useStudio} data-use-studio>
                <Clapperboard size={14} /> Use {studio.name}
              </button>
            ) : (
              <button type="button" className={calmPrimary} onClick={() => enable()} data-use-ollama>
                <Clapperboard size={14} /> Use Ollama
              </button>
            )
          }
        >
          <AiKeyNote />
          {studio && (
            <div className="space-y-2.5 rounded-xl border border-sys-gray4 bg-sys-gray5/40 p-3" data-reels-option="studio">
              <p className="flex items-center justify-between gap-2 text-[13px] font-semibold text-white">
                <span>{studio.name}</span>
                <span className="shrink-0 rounded bg-sys-green/15 px-1.5 py-0.5 text-[11px] text-sys-green">Free · private</span>
              </p>
              <p className="rf-read-note">
                The model <b className="[overflow-wrap:anywhere]">{studio.model}</b> on your {studio.name}. Only the <b>transcript</b> is sent, over your own network. Nothing to install.
              </p>
            </div>
          )}
          <div className="space-y-2.5 rounded-xl border border-sys-gray4 bg-sys-gray5/40 p-3" data-reels-option="ollama">
            <p className="flex items-center justify-between gap-2 text-[13px] font-semibold text-white">
              <span>Ollama on this computer</span>
              <span className="shrink-0 rounded bg-sys-green/15 px-1.5 py-0.5 text-[11px] text-sys-green">Free · private</span>
            </p>
            <ol className="rf-read-note rf-steps">
              <li>
                <span>
                  <b>Install</b> Ollama from ollama.com
                </span>
              </li>
              <li>
                <span>
                  <b>Pull</b> a model: <span className="rf-mono whitespace-nowrap">ollama pull qwen3.8:27b</span>
                </span>
              </li>
              <li>
                <span>
                  <b>Start</b> it so this site may call it:
                </span>
              </li>
            </ol>
            <code className="rf-mono block whitespace-pre-wrap rounded-lg border border-sys-gray4 bg-sys-gray5 px-2.5 py-2 text-[12px] leading-snug text-white/85 [overflow-wrap:anywhere]" data-ollama-command>
              {/* A line break may fall after the "=", so the address stays whole; the copied text has none. */}
              {command.replace("=", "=\u200b")}
            </code>
            <Button variant="secondary" size="sm" className="w-full" onClick={() => navigator.clipboard?.writeText(command).then(() => setNote("Copied the command."))} title="Copy the command">
              <Copy size={13} /> Copy the command
            </Button>
            {studio && (
              <Button variant="secondary" size="md" className="w-full" onClick={() => enable()} data-use-ollama>
                <Clapperboard size={14} /> Use Ollama
              </Button>
            )}
          </div>
          <div className="space-y-2.5 rounded-xl border border-sys-gray4 bg-sys-gray5/40 p-3" data-reels-option="key">
            <p className="flex items-center justify-between gap-2 text-[13px] font-semibold text-white">
              <span>Your own API key</span>
              <span className="shrink-0 rounded bg-sys-orange/15 px-1.5 py-0.5 text-[11px] text-sys-orange">Billed to you</span>
            </p>
            <p className="rf-read-note">
              <b>Claude, Gemini, Grok</b> or any OpenAI-compatible API. Only the <b>transcript</b> is sent, never the video. Your key <b>stays in this browser</b>.
            </p>
            <Button variant="secondary" size="md" className="w-full" onClick={() => (website ? useKeyUi.getState().openWindow() : enable("anthropic"))} data-use-own-key>
              <KeyRound size={14} /> Use my own key
            </Button>
          </div>
          {note && <p className="rf-read-note rf-ok">{note}</p>}
        </CalmPanel>
      </>
    );
  }

  return (
    <>
      {tiles}
      {showTilesButton}
      <PanelHeader
        title={platform === "tiktok" ? "TikTok Reels" : "Reels"}
        body={
          <>
            <p className="rf-read" data-reels-steps>
              <b>Reads</b> your transcript <span className="whitespace-nowrap">with <span className="rf-mono">{activeModel(usedAi)}</span></span>, <b>picks</b> the best moments and <b>cuts</b> each into its own {format.ratio} reel{tiktok ? ", captions included." : ", captions included and the picture following the face."}
            </p>
            <p className="rf-read-note mt-2.5">Every reel opens and exports on its own. Reframe is done for you; no need to visit it.</p>
          </>
        }
      />
      <CalmPanel
        bar={
          <>
            {captionJob ? (
              // Step 1 of 2: the subtitles, made right here. The reel card takes over when they are done.
              <div className="space-y-2.5 rounded-lg border border-sys-blue/60 bg-sys-blue/10 p-3" role="status" aria-live="polite" data-caption-job>
                <StepStrip step={1} />
                <p className="flex items-center gap-2 text-[15px] font-bold leading-snug text-white" data-job-headline>
                  <Loader2 size={16} className="shrink-0 animate-spin text-sys-blue" aria-hidden />
                  <span>Making the subtitles first</span>
                </p>
                <p className="text-[12px] leading-snug text-white/85">
                  The video has no subtitles yet, so they are being made now. <b className="text-white">The reels are cut right after, on their own.</b>
                </p>
                <div className="flex items-start justify-between gap-2 text-[12px]">
                  <span className="min-w-0 text-white [overflow-wrap:anywhere]">{captionJob.message}</span>
                  {captionJob.progress !== null && <span className="shrink-0 tabular-nums text-label-2">{Math.round(captionJob.progress * 100)}%</span>}
                </div>
                <ProgressBar value={captionJob.progress} />
                {captionJob.partial && <p className="rf-read-note line-clamp-2 italic">{captionJob.partial}</p>}
                <Button variant="outline" size="sm" onClick={cancelCaptions}>
                  <Square size={12} /> Cancel
                </Button>
              </div>
            ) : !job ? (
              <button type="button" className={calmPrimary} onClick={() => void run()} disabled={!project.clips.length} title={hasCues ? "Find the best moments and cut them into reels" : "Makes the subtitles first, then finds the best moments and cuts them into reels"}>
                <Clapperboard size={14} /> Make reels
              </button>
            ) : (
              jobBlock
            )}
            {captionError && <p className="whitespace-pre-wrap text-[11px] text-sys-red">{captionError}</p>}
            {error && <p className="whitespace-pre-wrap text-[11px] text-sys-red">{error}</p>}
            {(error || captionError) && <ProblemLogButton />}
            {note && <p className="text-[11px] text-sys-green">{note}</p>}
          </>
        }
      >
        <AiKeyNote />
        <CalmGroup title="Cut reels">
          <div className="grid grid-cols-2 gap-2">
            <Field label="How many">
              <Select value={String(settings.count)} onChange={(e) => updateSettings({ count: Number(e.target.value) as ReelSettings["count"] })} disabled={!!job} aria-label="Number of reels">
                <option value="3">3 reels</option>
                <option value="5">5 reels</option>
                <option value="8">8 reels</option>
                <option value="12">12 reels</option>
                <option value="15">15 reels</option>
                <option value="20">20 reels</option>
              </Select>
            </Field>
            <Field label="Length">
              <Select value={String(settings.targetSeconds)} onChange={(e) => updateSettings({ targetSeconds: Number(e.target.value) as ReelSettings["targetSeconds"] })} disabled={!!job} aria-label="Reel length">
                <option value="15">about 15 s</option>
                <option value="30">about 30 s</option>
                <option value="60">about 60 s</option>
              </Select>
            </Field>
          </div>
          <Field label="Framing">
            <Select value={framing} onChange={(e) => setFraming(e.target.value as ReelFraming)} disabled={!!job} aria-label="Framing" data-framing>
              {tiktok ? (
                <>
                  <option value="waist">Waist-up (a person talking)</option>
                  <option value="full">Full body</option>
                  <option value="wide">Wide (best for demos)</option>
                </>
              ) : (
                <>
                  <option value="waist">Waist-up (best for Reels)</option>
                  <option value="full">Full body (physical bits)</option>
                  <option value="wide">Wide (no zoom)</option>
                </>
              )}
            </Select>
          </Field>
          <p className="rf-read-note">
            {tiktok
              ? framing === "waist"
                ? "Follows the person's face and upper body."
                : framing === "full"
                  ? "Follows the whole person."
                  : "Keeps the most of the picture, so the product and your hands stay in view."
              : framing === "waist"
                ? "The comic fills about two thirds of the frame, eyes in the top third. A 1080p video can only be zoomed so far before it goes soft; 4K keeps it sharp."
                : framing === "full"
                  ? "Keeps the whole body in frame, for bits where the comic moves."
                  : "No extra zoom: the camera only follows the comic."}
          </p>
          {!tiktok && (
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={punchIns} onChange={(e) => setPunchIns(e.target.checked)} disabled={!!job} data-punch-ins />
              <span>
                <b>Punch in on punchlines</b>
                <span className="rf-read-note block">Cuts in closer on the laughs. Reels made this way can&apos;t use More video or Captions again from the source.</span>
              </span>
            </label>
          )}
          {!hasCues && !captionJob && project.clips.length > 0 && (
            <p className="rf-read-note flex items-start gap-2" data-reels-no-captions>
              <Captions size={14} className="mt-[2px] shrink-0" />
              <span>
                <b>No subtitles yet.</b> Make reels will make them first, then cut the reels. To pick the model, language or speakers yourself, use the Subtitles tool before pressing it.
              </span>
            </p>
          )}
        </CalmGroup>
        <CalmRow id="reels-model" title="Model" summary="Which AI picks the moments">
          <AiModelFields settings={usedAi} onChange={updateAi} disabled={!!job} permissionHint={permissionHint} models={models} modelsError={modelsError} modelsPending={modelsPending} onRefresh={() => void refreshModels()} />
          <p className="rf-read-note">
            Default: <b>{DEFAULT_REEL_SETTINGS.count} reels</b> of about <b>{DEFAULT_REEL_SETTINGS.targetSeconds} s</b> each.
          </p>
        </CalmRow>
        <CalmRow id="reels-list" title={`Reels${reels.length ? ` (${reels.length})` : ""}`} defaultOpen>
          {reels.length === 0 ? (
            <>
              <EmptyState icon={<Clapperboard size={20} />} title="No reels yet" description="Press Make reels; each one shows up here and on the start screen. Double-click a reel to edit it, press its thumbnail to preview." />
              {runTimes}
            </>
          ) : (
            <>
              {showTiles ? null : subtitlesBar}
              {showTiles ? null : runTimes}
              {reelList()}
              <Button variant="secondary" size="sm" className="w-full" onClick={() => void recaptionAll()} disabled={!!job || !!captionJob} title="Replaces every reel's captions with this video's, for the part each reel shows" data-recaption-all>
                <Captions size={13} /> Captions again on all reels
              </Button>
            </>
          )}
        </CalmRow>
      </CalmPanel>
      {preview && <ReelPreview reel={preview} onClose={() => setPreview(null)} />}
    </>
  );
}
