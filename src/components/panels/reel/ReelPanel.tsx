"use client";
import { useEffect, useState } from "react";
import { Smile } from "lucide-react";
import { useProject } from "../shared";
import { PanelHeader, PanelSection, EmptyState } from "@/components/ui/Panel";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useRecap, recapKey } from "@/lib/recap/recapStore";
import { loadSession } from "@/lib/recap/recapSession";
import { TrailerHome, SavedTrailers, useRecapHome } from "../RecapSaved";
import { MomentsStep } from "./MomentsStep";
import { StyleStep } from "./StyleStep";
import { ShareStep } from "./ShareStep";
import { engine } from "@/lib/playback/engine";
import { AiKeyNote } from "@/components/ai/AiKeyNote";

type Step = "moments" | "style" | "share";
const lastStep = new Map<string, Step>();
function rememberStep(id: string, step: Step) { lastStep.set(id, step); }

export function ReelPanel() {
  const project = useProject();
  const key = useRecap((s) => s.key);
  const laughs = useRecap((s) => s.laughs);
  const job = useRecap((s) => s.job);
  const error = useRecap((s) => s.error);
  const run = useRecap((s) => s.run);
  const cancel = useRecap((s) => s.cancel);
  const restore = useRecap((s) => s.restore);
  const making = useRecap((s) => s.making);
  const trailerId = useRecap((s) => s.trailerId);
  const make = useRecap((s) => s.make);
  const prepare = useRecap((s) => s.prepare);
  const loadOpener = useRecap((s) => s.loadOpener);
  const loadPhotos = useRecap((s) => s.loadPhotos);
  const loadSong = useRecap((s) => s.loadSong);
  const closeMoment = useRecap((s) => s.closeMoment);

  const clips = project?.clips ?? [];
  const currentKey = project ? recapKey(project.id, clips) : "";
  const showResults = key === currentKey && laughs !== null;
  const projectId = project?.id ?? null;
  const { show, trailers } = useRecapHome(projectId, project?.name ?? "", trailerId);
  const hasClips = clips.length > 0;
  const isMaking = !!making;

  useEffect(() => {
    if (projectId && hasClips) restore(projectId, currentKey);
  }, [projectId, currentKey, hasClips, isMaking, restore]);

  const savedSession = !showResults && projectId ? loadSession(projectId) : null;
  const outdated = !!savedSession && savedSession.key !== currentKey;
  const [anywayFor, setAnywayFor] = useState<string | null>(null);
  const anyway = anywayFor !== null && anywayFor === projectId;
  const trailerOnly = !!show && !anyway && !job;
  const results = showResults && !trailerOnly;

  const [step, setStep] = useState<Step>(() => (projectId ? lastStep.get(projectId) ?? "moments" : "moments"));
  const [pastOpen, setPastOpen] = useState(false);

  const go = (next: Step) => {
    engine.pause();
    closeMoment();
    if (projectId) rememberStep(projectId, next);
    setStep(next);
  };

  useEffect(() => {
    if (showResults) void Promise.all([loadOpener(), loadPhotos(), loadSong()]).then(() => prepare());
  }, [showResults, loadOpener, loadPhotos, loadSong, prepare]);

  return (
    <>
      <PanelHeader
        title="Highlight reel"
        body={<p className="rf-read rf-recap-intro">Your best moments, as a short video.</p>}
      />
      <PanelSection className="rf-recap rf-reel">
        <AiKeyNote />
        {!project || !clips.length ? (
          <EmptyState icon={<Smile size={22} />} title="No video yet" description="Import a recording in Clips first." />
        ) : trailerOnly && project ? (
          <>
            <TrailerHome show={show} name={project.name} />
            <button
              type="button"
              className="text-[14px] text-label-2 underline"
              onClick={() => { setAnywayFor(projectId); if (!showResults) void run(); }}
              data-recap-find
            >
              Find laughs in this video anyway
            </button>
          </>
        ) : !results ? (
          <>
            {!job && (
              <button
                type="button"
                data-recap-find
                className="h-[44px] w-full rounded-[10px] bg-white text-[15px] font-semibold text-black"
                onClick={() => run()}
              >
                Find the laughs
              </button>
            )}
            {job && (
              <div data-recap-status className="space-y-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2.5">
                <p className="text-[15px] font-semibold text-white">{job.message}</p>
                <ProgressBar value={job.progress} />
                <button type="button" className="text-[14px] text-label-2 underline" onClick={cancel}>Cancel</button>
              </div>
            )}
            {outdated && !job && (
              <p className="rf-read-note">The video was changed after the laughs were found. Find them again.</p>
            )}
            {error && <p className="rf-read-note rf-error">{error}</p>}
            {results && laughs && laughs.length === 0 && (
              <p className="rf-read-note">No laughs were found.</p>
            )}
          </>
        ) : (
          <>
            {trailers.length > 0 && (
              <>
                <button
                  type="button"
                  data-reel-past
                  className="h-[34px] px-3 text-[13px] text-white rounded-[8px] border border-sys-gray4"
                  onClick={() => setPastOpen((o) => !o)}
                >
                  Past reels ({trailers.length})
                </button>
                {pastOpen && <SavedTrailers trailers={trailers} />}
              </>
            )}
            <div className="flex gap-1 rounded-[10px] bg-white/10 p-1">
              {(["moments", "style", "share"] as const).map((s, i) => {
                const current = step === s;
                return (
                  <button
                    key={s}
                    type="button"
                    data-reel-step={s}
                    aria-current={current ? "step" : undefined}
                    onClick={() => go(s)}
                    className={`h-[34px] flex-1 rounded-[8px] text-[13px] ${current ? "bg-white font-semibold text-black" : "text-white"}`}
                  >
                    {i + 1} {s.charAt(0).toUpperCase() + s.slice(1)}
                  </button>
                );
              })}
            </div>
            {step === "moments" && <MomentsStep onNext={() => go("style")} />}
            {step === "style" && <StyleStep onMake={() => { go("share"); void make(); }} />}
            {step === "share" && <ShareStep onMoments={() => go("moments")} onStyle={() => go("style")} />}
          </>
        )}
      </PanelSection>
    </>
  );
}
