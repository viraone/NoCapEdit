"use client";
import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { Smile, Play, Square, Pencil, ChevronDown, ChevronUp, Check, Plus } from "lucide-react";
import { cx } from "@/lib/utils/cx";
import { useRouter } from "next/navigation";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { useProject } from "./shared";
import { PanelHeader, PanelSection, EmptyState } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useRecap, recapKey } from "@/lib/recap/recapStore";
import { totalLength } from "@/lib/recap/trailerRanges";
import { layoutClips } from "@/lib/models/timeline";
import { findSets, setAt, oneEach } from "@/lib/recap/performers";
import { keptRanges, defaultEdit, playStep, editPieces, editLength, type MomentEdit } from "@/lib/recap/momentEdits";
import { openingId } from "@/lib/recap/hook";
import { formatTime as formatExact } from "@/lib/utils/time";
import type { Laugh } from "@/lib/recap/findLaughs";
import { MomentEditor } from "./MomentEditor";
import { HookStep } from "./HookStep";
import { TrailerSettings, TrailerCount } from "./TrailerSettings";
import { TrailerOrder } from "./TrailerOrder";
import { loadSession } from "@/lib/recap/recapSession";
import { useRecapHome, TrailerHome, SavedTrailers } from "./RecapSaved";

function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  }
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function StepHeading({ n, title }: { n: number; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-sys-blue text-[14px] font-bold text-white">{n}</span>
      <h3 className="text-[17px] font-bold text-white">{title}</h3>
    </div>
  );
}

function isOneEach(best: string[], kept: string[]): boolean {
  return best.length > 0 && best.length === kept.length && best.every((id) => kept.includes(id));
}

export function RecapPanel() {
  const project = useProject();
  const router = useRouter();
  const { key, laughs, job, error, run, cancel, kept, toggleKeep, making, trailerId, make, cancelMake, names, setName, closing, setClosing, keepOnly, opener, openerJob, openerError, loadOpener, addOpener, removeOpener, edits, titles, naming, namedBy, namingError, nameClips, editingId, openMoment, closeMoment, opensWith, setOpensWith, restore } = useRecap();
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playingEdit, setPlayingEdit] = useState<MomentEdit | null>(null);
  const [openerStart, setOpenerStart] = useState("0:00");
  const [openerSeconds, setOpenerSeconds] = useState(3.5);
  const [namesOpen, setNamesOpen] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);

  // The opening shot is shared by every project, so it is read once when the panel opens.
  useEffect(() => {
    void loadOpener();
  }, [loadOpener]);

  const handleOpenerFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void addOpener(file, openerStart, openerSeconds);
  };

  const clips = project?.clips ?? [];
  const currentKey = project ? recapKey(project.id, clips) : "";
  const showResults = key === currentKey && laughs !== null;
  const projectId = project?.id ?? null;
  const { show, trailers } = useRecapHome(projectId, project?.name ?? "", trailerId);
  const hasClips = clips.length > 0;
  const isMaking = !!making;
  // Puts back what was saved for this project, so nothing has to be found twice.
  useEffect(() => {
    if (projectId && hasClips) restore(projectId, currentKey);
  }, [projectId, currentKey, hasClips, isMaking, restore]);
  const savedSession = !showResults && projectId ? loadSession(projectId) : null;
  const outdated = !!savedSession && savedSession.key !== currentKey;
  // In a trailer the way back always shows; its own laugh search stays hidden unless asked for.
  const [anywayFor, setAnywayFor] = useState<string | null>(null);
  const anyway = anywayFor !== null && anywayFor === projectId;
  const trailerHome = show;
  const trailerOnly = !!show && !anyway && !job;
  const results = showResults && !trailerOnly;
  const trailerName = trailers.find((t) => t.id === trailerId)?.name;

  const duration = layoutClips(clips).reduce((max, l) => Math.max(max, l.end), 0);
  const keptLaughs = (laughs ?? []).filter((l) => kept.includes(l.id));
  const cues = useMemo(() => project?.cues ?? [], [project?.cues]);
  const hasCues = cues.length > 0;
  const keptSeconds = keptLaughs.length
    ? Math.round(totalLength(keptRanges(keptLaughs, edits, cues, duration)))
    : 0;
  const sets = useMemo(() => findSets(cues, duration), [cues, duration]);
  const openingMoment = openingId(laughs ?? [], kept, opensWith);

  const handlePlay = (laugh: Laugh) => {
    if (playingId === laugh.id) {
      engine.pause();
      setPlayingId(null);
      setPlayingEdit(null);
      return;
    }
    const edit = edits[laugh.id] ?? defaultEdit(laugh, cues, duration);
    const first = edit.pieces[0];
    if (!first) return;
    if (editingId && editingId !== laugh.id) closeMoment();
    useEditor.getState().seek(first.start);
    engine.play();
    setPlayingId(laugh.id);
    setPlayingEdit(edit);
  };

  useEffect(() => {
    if (!playingId || !playingEdit) return;

    // Pausing changes the store, which calls this listener again before React unsubscribes it:
    // the flag stops it from pausing itself forever.
    let done = false;
    const unsub = useEditor.subscribe(({ currentTime, isPlaying }) => {
      if (done) return;
      const step = playStep(playingEdit, currentTime);
      if (step === "pause") {
        done = true;
        engine.pause();
        setPlayingId(null);
        setPlayingEdit(null);
        return;
      }
      if (isPlaying && step && typeof step === "object") {
        useEditor.getState().seek(step.seek);
        return;
      }
      const firstStart = playingEdit.pieces[0]?.start ?? 0;
      const lastEnd = playingEdit.pieces[playingEdit.pieces.length - 1]?.end ?? 0;
      if (!isPlaying || currentTime < firstStart - 0.5 || currentTime > lastEnd + 0.5) {
        done = true;
        setPlayingId(null);
        setPlayingEdit(null);
      }
    });

    return () => unsub();
  }, [playingId, playingEdit]);

  return (
    <>
      <PanelHeader
        title="Recap Highlight Reel"
        body={<p className="rf-read rf-recap-intro">Finds the biggest laughs in your video, on this Mac.</p>}
      />
      <PanelSection className="rf-recap">
        {!project || !clips.length ? (
          <EmptyState icon={<Smile size={22} />} title="No video yet" description="Import a recording in Clips first." />
        ) : (
          <>
            {trailerHome && project && <TrailerHome show={trailerHome} name={project.name} />}
            {trailerOnly ? (
              <button type="button" className="text-[14px] text-label-2 underline" onClick={() => { setAnywayFor(projectId); if (!showResults) void run(); }} data-recap-find>
                Find laughs in this video anyway
              </button>
            ) : showResults && !job ? (
              <div className="flex items-center gap-2" data-recap-found>
                <p className="flex min-w-0 flex-1 items-center gap-2 text-[15px] text-white">
                  <Check size={16} className="shrink-0" /> {laughs.length} laughs found and saved
                </p>
                <Button variant="outline" size="bar" onClick={() => run()} data-recap-find>
                  Find again
                </Button>
              </div>
            ) : (
              <>
                <StepHeading n={1} title="Find the laughs" />
                {outdated && !job && (
                  <p className="rf-read-note">The video was changed after the laughs were found. Find them again.</p>
                )}
                {!job && (
                  <Button variant="primary" size="lg" className="w-full" onClick={() => run()} disabled={!clips.length} data-recap-find>
                    <Smile size={15} /> Find the laughs
                  </Button>
                )}
              </>
            )}
            {!job && !trailerHome && <SavedTrailers trailers={trailers} />}
            {job && (
              <div className="space-y-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2.5" data-recap-status>
                <p className="text-[15px] font-semibold text-white">{job.message}</p>
                <ProgressBar value={job.progress} />
                {job.progress !== null && (
                  <p className="text-[14px] text-label-2">{Math.round(job.progress * 100)}%</p>
                )}
                <Button variant="outline" size="bar" onClick={cancel}>
                  <Square size={14} /> Cancel
                </Button>
              </div>
            )}
            {error && <p className="rf-read-note rf-error">{error}</p>}
            {results && laughs && laughs.length === 0 && (
              <p className="rf-read-note">No laughs were found.</p>
            )}

            {results && laughs && laughs.length > 0 && (
              <>
                {/* In the scrolling list, not the pinned footer: opened, it is taller than a short window. */}
                <TrailerSettings />
                <TrailerOrder sets={sets} />
                {keptLaughs.length > 0 && <HookStep laughs={laughs} sets={sets} cues={cues} />}
                <div className="pt-3">
                  <StepHeading n={2} title="Pick your moments" />
                </div>
                <p className="text-[15px]">Play to listen. Add the ones you want: 6 or 7 makes about 30 seconds.</p>
                {!hasCues && (
                  <p className="rf-read-note">No captions yet. Make them in Subtitles first and the trailer will have captions and cleaner cuts.</p>
                )}
                {sets.length > 0 && (
                  <Button
                    variant="outline"
                    size="bar"
                    className="w-full"
                    onClick={() => keepOnly(oneEach(laughs ?? [], sets))}
                    aria-pressed={isOneEach(oneEach(laughs ?? [], sets), kept)}
                    data-recap-one-each
                  >
                    {isOneEach(oneEach(laughs ?? [], sets), kept) ? (
                      <>
                        <Check size={16} /> Best of each performer picked
                      </>
                    ) : (
                      "Pick the best of each performer"
                    )}
                  </Button>
                )}
                {sets.length > 0 && (
                  <>
                    <button
                      type="button"
                      data-recap-names-toggle
                      aria-expanded={namesOpen}
                      onClick={() => setNamesOpen((open) => !open)}
                      className="flex h-[40px] w-full items-center justify-between gap-2 rounded-[10px] border border-sys-gray4 bg-sys-gray5 px-3 text-[15px] font-semibold text-white"
                    >
                      <span>Performer names ({sets.length})</span>
                      {namesOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                    {namesOpen && (
                      <div className="space-y-2">
                        {sets.map((set, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <span className="w-[56px] shrink-0 text-[14px] text-label-2 tabular-nums">{formatTime(set.start)}</span>
                            <input
                              type="text"
                              data-recap-name
                              aria-label={`Name of performer ${i + 1}`}
                              placeholder="Name"
                              value={names[i] ?? set.name}
                              onChange={(e) => setName(i, e.target.value)}
                              className="h-[40px] w-full min-w-0 flex-1 rounded-[10px] border border-sys-gray4 bg-sys-gray5 px-3 text-[15px] text-white placeholder:text-label-2"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
                <button
                  type="button"
                  data-recap-extras-toggle
                  aria-expanded={extrasOpen}
                  onClick={() => setExtrasOpen((open) => !open)}
                  className="flex h-[40px] w-full items-center justify-between gap-2 rounded-[10px] border border-sys-gray4 bg-sys-gray5 px-3 text-[15px] font-semibold text-white"
                >
                  <span>Closing line and opening shot</span>
                  {extrasOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                {extrasOpen && (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-[14px] font-semibold text-white">Closing line</label>
                      <input
                        type="text"
                        data-recap-closing
                        value={closing}
                        onChange={(e) => setClosing(e.target.value)}
                        className="h-[40px] w-full rounded-[10px] border border-sys-gray4 bg-sys-gray5 px-3 text-[15px] text-white placeholder:text-label-2"
                      />
                    </div>
                    <div className="space-y-2" data-recap-opener>
                      <p className="text-[14px] font-semibold text-white">Opening shot</p>
                      {opener ? (
                        <div className="flex items-center gap-2">
                          <p className="min-w-0 flex-1 truncate text-[14px] text-label-2" data-recap-opener-saved>
                            Opening shot: {opener.name}, {opener.seconds} s
                          </p>
                          <Button variant="ghost" size="bar" onClick={() => void removeOpener()} data-recap-opener-remove>
                            Remove
                          </Button>
                        </div>
                      ) : (
                        <>
                          <input
                            type="file"
                            accept="video/*"
                            data-recap-opener-file
                            aria-label="Opening shot video"
                            disabled={!!openerJob}
                            onChange={handleOpenerFile}
                            className="block w-full text-[14px] text-label-2 file:mr-2 file:rounded-[10px] file:border-0 file:bg-sys-gray4 file:px-3 file:py-2 file:text-[14px] file:text-white"
                          />
                          <div className="flex items-center gap-2">
                            <label className="shrink-0 text-[14px] text-label-2" htmlFor="recap-opener-start">Start at</label>
                            <input
                              id="recap-opener-start"
                              type="text"
                              data-recap-opener-start
                              placeholder="0:00"
                              value={openerStart}
                              disabled={!!openerJob}
                              onChange={(e) => setOpenerStart(e.target.value)}
                              className="h-[40px] w-20 rounded-[10px] border border-sys-gray4 bg-sys-gray5 px-3 text-[15px] text-white placeholder:text-label-2"
                            />
                            <label className="shrink-0 text-[14px] text-label-2" htmlFor="recap-opener-seconds">Seconds</label>
                            <input
                              id="recap-opener-seconds"
                              type="number"
                              data-recap-opener-seconds
                              min={0.5}
                              max={10}
                              step={0.5}
                              value={openerSeconds}
                              disabled={!!openerJob}
                              onChange={(e) => setOpenerSeconds(Number(e.target.value))}
                              className="h-[40px] w-20 rounded-[10px] border border-sys-gray4 bg-sys-gray5 px-3 text-[15px] text-white"
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </>
                )}
                {openerJob && (
                  <div className="space-y-2" data-recap-opener-status>
                    <p className="text-[14px] text-label-2">{openerJob.message}</p>
                    <ProgressBar value={openerJob.progress} />
                  </div>
                )}
                {openerError && <p className="rf-read-note rf-error" data-recap-opener-error>{openerError}</p>}
                <p className="text-[14px] text-label-2">{laughs.length} moments, biggest first</p>
                {naming && (
                  <p className="text-[15px] font-semibold text-white" data-recap-naming>
                    Naming your moments… {naming.done} of {naming.total}
                  </p>
                )}
                {!naming && namedBy.length > 0 && (
                  <p className="text-[14px] text-label-2" data-recap-named-by>
                    Named by {namedBy.map((who) => (who === "Mac Studio" ? "the Mac Studio" : "DeepSeek")).join(" and ")}
                  </p>
                )}
                {namingError && (
                  <div className="space-y-2" data-recap-naming-error>
                    <p className="rf-read-note rf-error">Could not name the moments. {namingError}</p>
                    <Button variant="outline" size="bar" className="w-full" onClick={() => void nameClips()}>
                      Try naming again
                    </Button>
                  </div>
                )}
                <ul className="space-y-2.5">
                  {laughs.map((laugh, i) => {
                    const rank = i + 1;
                    const seconds = Math.max(1, Math.round(laugh.end - laugh.start));
                    const isPlaying = playingId === laugh.id;
                    const isKept = kept.includes(laugh.id);
                    const setIdx = setAt(sets, laugh.start);
                    const performerName = setIdx >= 0 ? (names[setIdx] ?? sets[setIdx].name) : "";
                    const title = titles[laugh.id] ?? "";
                    const hasEdit = edits[laugh.id] !== undefined;
                    const edit = edits[laugh.id] ?? defaultEdit(laugh, cues, duration);
                    const parts = editPieces(edit);
                    const end = parts.length > 0 ? parts[parts.length - 1].end : 0;
                    const length = editLength(edit);
                    const isOpen = editingId === laugh.id;
                    const toggleMoment = () => (isOpen ? closeMoment() : openMoment(laugh.id));
                    return (
                      <li
                        key={laugh.id}
                        data-recap-laugh
                        className={cx(
                          "space-y-2.5 rounded-xl border p-3",
                          isKept ? "border-sys-blue bg-sys-blue/10" : "border-sys-gray4 bg-sys-gray5/60",
                        )}
                      >
                        <button
                          type="button"
                          className="block w-full text-left"
                          onClick={toggleMoment}
                          data-recap-open-moment
                          aria-expanded={isOpen}
                        >
                          <span className="flex items-start justify-between gap-2">
                            <span className="min-w-0 break-words text-[17px] font-bold text-white" data-recap-title>
                              {title || performerName || "Laugh"}
                            </span>
                            <span className="shrink-0 text-[14px] font-semibold text-label-2 tabular-nums">#{rank}</span>
                          </span>
                          {title && performerName && <span className="mt-1 block text-[15px] text-white">{performerName}</span>}
                          <span className="mt-1 block text-[14px] text-label-2 tabular-nums">
                            {formatTime(laugh.start)} · {seconds} s laugh
                          </span>
                          <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1" data-recap-card-edit>
                            <span className={cx("rounded-md px-2 py-0.5 text-[14px] font-semibold", hasEdit ? "bg-sys-orange text-black" : "bg-sys-gray4 text-label-2")} data-recap-card-state>{hasEdit ? "Edited" : "Not edited"}</span>
                            {parts.length > 0 && (
                              <span className="text-[15px] text-white tabular-nums" data-recap-card-times>{formatExact(parts[0].start)} – {formatExact(end)} · {length.toFixed(1)} s{parts.length > 1 ? ` · ${parts.length} parts` : ""}</span>
                            )}
                          </span>
                        </button>
                        <div className="grid grid-cols-3 gap-2">
                          <Button
                            variant="secondary"
                            size="bar"
                            className="w-full !px-1"
                            onClick={() => handlePlay(laugh)}
                            data-recap-play
                            aria-label={`Play moment ${rank}`}
                          >
                            {isPlaying ? <Square size={14} /> : <Play size={14} />} {isPlaying ? "Stop" : "Play"}
                          </Button>
                          <Button
                            variant="secondary"
                            size="bar"
                            className="w-full !px-1"
                            onClick={toggleMoment}
                            data-recap-edit-moment
                            aria-expanded={isOpen}
                            aria-label={`${isOpen ? "Done" : "Edit"} moment ${rank}`}
                          >
                            <Pencil size={14} /> {isOpen ? "Done" : "Edit"}
                          </Button>
                          <Button
                            variant={isKept ? "primary" : "secondary"}
                            size="bar"
                            className="w-full !px-1"
                            onClick={() => toggleKeep(laugh.id)}
                            data-recap-keep
                            role="checkbox"
                            aria-checked={isKept}
                            aria-label={`Keep moment ${rank}`}
                          >
                            {isKept ? <Check size={14} /> : <Plus size={14} />} {isKept ? "Added" : "Add"}
                          </Button>
                        </div>
                        {isKept && (
                          <Button
                            variant={openingMoment === laugh.id ? "primary" : "secondary"}
                            size="bar"
                            className="w-full"
                            onClick={() => setOpensWith(laugh.id)}
                            data-recap-open-with
                            aria-pressed={openingMoment === laugh.id}
                          >
                            {openingMoment === laugh.id ? "Opens the trailer" : "Open with this"}
                          </Button>
                        )}
                        {isOpen && (
                          <MomentEditor laugh={laugh} cues={cues} duration={duration} />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </>
        )}
      </PanelSection>

      {results && laughs && laughs.length > 0 && (
        <div data-recap-footer className="rf-recap sticky bottom-0 z-10 mt-auto flex max-h-full shrink-0 flex-col gap-2 border-t border-sys-gray4 bg-sys-gray6 px-4 py-3">
          <TrailerCount kept={keptLaughs} edits={edits} cues={cues} duration={duration} openingMoment={openingMoment} fullSeconds={keptSeconds} />
          {!making && (
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => make()}
              disabled={kept.length === 0 || !!making || !!openerJob}
              data-recap-make
            >
              Make the trailer
            </Button>
          )}
          {making && (
            <div className="space-y-2" data-recap-making>
              <p className="text-[15px] font-semibold text-white">{making.message}</p>
              <ProgressBar value={making.progress} />
              {making.progress !== null && (
                <p className="text-[14px] text-label-2">{Math.round(making.progress * 100)}%</p>
              )}
              <Button variant="outline" size="bar" className="w-full" onClick={cancelMake}>
                <Square size={14} /> Cancel
              </Button>
            </div>
          )}
          {trailerId && (
            <>
              <p className="flex items-center gap-2 text-[15px] text-white" data-recap-made>
                <Check size={16} className="shrink-0" />
                {trailerName ? `Saved in Projects as "${trailerName}"` : "Trailer made and saved in Projects"}
              </p>
              <Button
                variant="primary"
                size="bar"
                className="w-full"
                onClick={() => {
                  engine.pause();
                  router.push(`/editor?id=${trailerId}&tool=recap`);
                }}
                data-recap-open
              >
                Open the trailer
              </Button>
            </>
          )}
        </div>
      )}
    </>
  );
}
