"use client";
import { useEffect, useMemo, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { coachPrint } from "@/lib/coach/banner";
import { openingIdeas, laughsAfter } from "@/lib/coach/openings";
import { coachInput } from "@/lib/coach/projectInput";
import { cutRange, teaserToFront } from "@/lib/coach/edits";
import { measureHook } from "@/lib/coach/hookMeasures";
import { hookVerdict } from "@/lib/coach/hookVerdict";
import { grabFrames } from "@/lib/coach/grabFrames";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { isTikTok } from "@/lib/coach/audience";
import type { VideoProject } from "@/lib/models/project";
import { usePromise } from "@/lib/coach/promiseStore";
import { promiseLine } from "@/lib/coach/promiseMatch";
import { cutsPromise } from "@/lib/coach/promise";
import { pickOpening, type OpeningRow } from "@/lib/coach/pickOpening";
import { NoReportYet } from "@/components/chat/NoReportYet";

export function OpeningVersions() {
  const project = useEditor((s) => s.project);
  const assetUrls = useEditor((s) => s.assetUrls);
  const status = useCoach((s) => s.status);
  const projectId = useCoach((s) => s.projectId);
  const print = useCoach((s) => s.print);
  const peaks = useCoach((s) => s.peaks);
  const laughs = useCoach((s) => s.laughs);
  const laughSpans = useCoach((s) => s.laughSpans);

  const [previews, setPreviews] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);

  const promise = usePromise((s) => s.byProject[project?.id ?? ""]?.promise);

  const fresh = project ? coachPrint(project) === print : false;

  const ideas = useMemo(() => {
    if (!project || !fresh) return [];
    const input = coachInput(project, peaks, null);
    const tiktok = isTikTok(project);
    return openingIdeas({
      duration: input.duration,
      cues: input.cues,
      laughs: fresh && !tiktok ? laughSpans : null,
      loudness: input.loudness,
      step: 0.5,
      noLaughs: tiktok,
    });
  }, [project, peaks, fresh, laughSpans]);

  const ideaKey = useMemo(() => {
    return ideas.map((i) => `${i.id}:${i.from}:${i.to}`).join("|");
  }, [ideas]);

  useEffect(() => {
    let cancelled = false;
    if (!project || projectId !== project.id || status === "idle" || status === "measuring") {
      return;
    }
    
    const run = async () => {
      const versions: { id: string; proj: VideoProject }[] = [];
      
      // "As it is now"
      versions.push({ id: "now", proj: project });

      // Ideas
      for (const idea of ideas) {
        const copy = structuredClone(project);
        if (idea.kind === "cut") {
          cutRange(copy, idea.from, idea.to);
        } else if (idea.kind === "teaser") {
          teaserToFront(copy, idea.from, idea.to);
        }
        versions.push({ id: idea.id, proj: copy });
      }

      const newPreviews: Record<string, string[]> = {};
      for (const v of versions) {
        if (cancelled) return;
        try {
          const frames = await grabFrames(v.proj, assetUrls, [0, 1.5]);
          if (cancelled) return;
          const jpegs = frames.map((f) => f.jpeg).filter(Boolean) as string[];
          if (jpegs.length > 0) {
            newPreviews[v.id] = jpegs;
          }
        } catch {
          // ignore failures
        }
      }
      if (!cancelled) {
        setPreviews(newPreviews);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ideaKey, print, project, projectId, status, assetUrls]);

  if (project && (projectId !== project.id || status === "idle")) return <NoReportYet />;

  if (!project || projectId !== project.id || status === "idle" || status === "measuring") {
    return (
      <div className="mt-3 rounded-xl border border-sys-gray4 bg-sys-gray5 p-4" data-opening-versions>
        <p className="text-[18px] font-medium text-white">Openings to compare</p>
        <p className="mt-1 text-[13px] text-label-3">Measuring...</p>
      </div>
    );
  }

  const renderRow = (id: string, proj: VideoProject, name: string, why: string, isIdea: boolean, idea?: typeof ideas[number]) => {
    const laughStarts = idea ? laughsAfter(idea, fresh ? laughs : null) : (fresh ? laughs : null);
    const m = measureHook(coachInput(proj, peaks, laughStarts));
    const v = hookVerdict(m);
    
    const levelClass = 
      v.level === "strong" ? "bg-green-500/20 text-green-400" :
      v.level === "okay" ? "bg-amber-500/20 text-amber-400" :
      "bg-sys-red/20 text-sys-red";

    const firstWord = m.firstWordAt !== null ? `${m.firstWordAt.toFixed(1)} s` : "none";
    const firstText = m.firstTextAt !== null ? `${m.firstTextAt.toFixed(1)} s` : "none";
    const firstLaugh = !m.laughsChecked ? "?" : (m.firstLaughAt !== null ? `${m.firstLaughAt.toFixed(1)} s` : "none");
    
    const duration = coachInput(proj, peaks, null).duration;
    const lengthStr = `${duration.toFixed(1)} s long`;

    const apply = () => {
      if (activeMoment() !== null) {
        setError("Close the open moment first.");
        return;
      }
      setError(null);
      const s = useEditor.getState();
      if (!s.project || !idea) return;
      s.update((draft) => {
        if (idea.kind === "cut") {
          cutRange(draft, idea.from, idea.to);
        } else if (idea.kind === "teaser") {
          teaserToFront(draft, idea.from, idea.to);
        }
      });
      s.seek(0);
    };

    const imgs = previews[id] || [];
    const rowCutsPromise = idea && idea.kind === "cut"
      ? (promise ? cutsPromise(idea.to, promiseLine(project.cues, promise)) : false)
      : false;

    return (
      <div key={id} data-opening-row={id} className="flex gap-3 border-t border-sys-gray4 pt-3 mt-3 first:border-t-0 first:pt-0 first:mt-0">
        <div className="flex gap-1 shrink-0">
          {imgs[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img data-opening-still src={imgs[0]} alt="" className="h-[90px] w-auto rounded object-cover" />
          ) : (
            <div className="h-[90px] w-[50px] rounded bg-sys-gray4" />
          )}
          {imgs[1] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img data-opening-still src={imgs[1]} alt="" className="h-[90px] w-auto rounded object-cover" />
          ) : (
            <div className="h-[90px] w-[50px] rounded bg-sys-gray4" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-[15px] font-medium text-white">{name}</p>
            <span data-opening-verdict={v.level} className={`rounded-md px-2 py-0.5 text-[13px] font-medium ${levelClass}`}>
              {v.level === "strong" ? "Strong" : v.level === "okay" ? "Okay" : "Weak"}
            </span>
            {pick?.id === id && (
              <span data-opening-pick className="rounded-md px-2 py-0.5 text-[13px] font-medium bg-green-500/20 text-green-400">
                Recommended
              </span>
            )}
          </div>
          <p className="text-[13px] text-label-3">{why}</p>
          {pick?.id === id && (
            <p data-opening-pick-why className="text-[14px] text-green-400">{pick.why}</p>
          )}
          {rowCutsPromise && (
            <p data-opening-cuts-promise className="text-[13px] text-amber-400">This cuts the line your reel is about.</p>
          )}
          <p className="text-[13px] text-label-3 mt-1">
            {isTikTok(project)
              ? `First words ${firstWord} · on screen ${firstText}`
              : `First words ${firstWord} · on screen ${firstText} · laugh ${firstLaugh}`}
          </p>
          <p className="text-[13px] text-label-3">{lengthStr}</p>
          {isIdea && idea && (
            <div className="mt-1">
              <button
                type="button"
                data-opening-apply
                onMouseDown={(e) => e.preventDefault()}
                onClick={apply}
                className="w-full rounded-lg bg-sys-blue px-4 py-3 text-[14px] font-medium text-white hover:bg-sys-blue/90"
              >
                Use this opening
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  const rows: OpeningRow[] = [];
  {
    const m = measureHook(coachInput(project, peaks, fresh ? laughs : null));
    const v = hookVerdict(m);
    rows.push({ id: "now", level: v.level, good: v.good.length, bad: v.bad.length, cutsPromise: false });
  }
  for (const idea of ideas) {
    const copy = structuredClone(project);
    if (idea.kind === "cut") cutRange(copy, idea.from, idea.to);
    else if (idea.kind === "teaser") teaserToFront(copy, idea.from, idea.to);
    const laughStarts = laughsAfter(idea, fresh ? laughs : null);
    const m = measureHook(coachInput(copy, peaks, laughStarts));
    const v = hookVerdict(m);
    const cp = idea.kind === "cut"
      ? (promise ? cutsPromise(idea.to, promiseLine(project.cues, promise)) : false)
      : false;
    rows.push({ id: idea.id, level: v.level, good: v.good.length, bad: v.bad.length, cutsPromise: cp });
  }
  const pick = pickOpening(rows);

  return (
    <div className="mt-3 rounded-xl border border-sys-gray4 bg-sys-gray5 p-4" data-opening-versions>
      <p className="text-[18px] font-medium text-white">Openings to compare</p>
      
      {!fresh ? (
        <div className="mt-1 space-y-1">
          <p data-opening-stale className="text-[13px] text-label-3">The video changed since the report. Press Measure again on the Hook tab.</p>
        </div>
      ) : ideas.length === 0 ? (
        <div className="mt-1 space-y-1">
          <p className="text-[13px] text-label-3">The opening already starts on the first words, and no later moment stands out.</p>
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          {renderRow("now", project, "As it is now", "", false)}
          {ideas.map((idea) => renderRow(idea.id, (() => {
            const copy = structuredClone(project);
            if (idea.kind === "cut") cutRange(copy, idea.from, idea.to);
            else if (idea.kind === "teaser") teaserToFront(copy, idea.from, idea.to);
            return copy;
          })(), idea.name, idea.why, true, idea))}
        </div>
      )}

      {error && <p className="mt-1 text-[13px] text-sys-red">{error}</p>}
      
      <p className="mt-2 text-[13px] text-label-3">
        {isTikTok(project) ? "Use one, play it, and press Undo under the video if you do not like it." : "Faces are not compared here. Use one, play it, and press Undo under the video if you do not like it."}
      </p>
    </div>
  );
}
