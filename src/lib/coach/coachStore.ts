import { create } from "zustand";
import { useEditor } from "@/store/editorStore";
import { coachPrint } from "@/lib/coach/banner";
import { reelFacts } from "@/lib/chat/reelFacts";
import { soundAssetIds, type PeakData } from "@/lib/coach/timelineLoudness";
import { measureHook, type HookMeasures } from "@/lib/coach/hookMeasures";
import { hookVerdict, measureLines, type HookVerdict } from "@/lib/coach/hookVerdict";
import { grabFrames, type Still } from "@/lib/coach/grabFrames";
import { askCoach, coachAvailable, askWatch, watchAvailable, type CoachReply } from "@/lib/chat/chatBridge";
import { spreadTimes, transcriptText, betweenTimes, mergeScenes, type Watched } from "@/lib/coach/watchVideo";
import { listenVideo, clipsKey } from "@/lib/coach/listenVideo";
import { ensurePeaks } from "@/lib/media/peaksBackfill";
import { getPeaks } from "@/lib/storage/db";
import { findLaughs } from "@/lib/recap/findLaughs";
import { coachInput, videoLength } from "@/lib/coach/projectInput";
import { usePromise } from "@/lib/coach/promiseStore";
import { openingKey, promiseFacts } from "@/lib/coach/promise";
import { useResults } from "@/lib/coach/resultsStore";
import { openingPatternFacts } from "@/lib/coach/openingPattern";
import { isTikTok } from "@/lib/coach/audience";
import { blackStillTimes, snapToStills } from "@/lib/coach/openingFacts";
import { bakedMusicName } from "@/lib/phone/bakedMusic";
import { textOutsideBox } from "@/lib/coach/safeBox";
import type { TikTokFacts } from "@/lib/coach/tiktokChecks";
import { checkTitleCover } from "@/lib/coach/titleCoverCheck";
import { checkFaceSize } from "@/lib/coach/titleCoverCheck";

interface CoachState {
  projectId: string;
  print: string;
  status: "idle" | "measuring" | "asking" | "done" | "error";
  measures: HookMeasures | null;
  verdict: HookVerdict | null;
  stills: Still[];
  ai: CoachReply | null;
  aiBy: string;
  aiNote: string;
  error: string;
  peaks: Record<string, PeakData>;
  laughs: number[] | null;
  laughSpans: { start: number; end: number; score: number }[] | null;
  laughter: { assetId: string; start: number; end: number }[] | null;
  startedAt: number;
  watched: Watched | null;
  watchedPrint: string;
  watchedClips: string;
  watchStep: string | null;
  watchNote: string | null;
  run(): Promise<void>;
}

let runCounter = 0;

export const useCoach = create<CoachState>((set, get) => ({
  projectId: "",
  print: "",
  status: "idle",
  measures: null,
  verdict: null,
  stills: [],
  ai: null,
  aiBy: "",
  aiNote: "",
  error: "",
  peaks: {},
  laughs: null,
  laughSpans: null,
  laughter: null,
  startedAt: 0,
  watched: null,
  watchedPrint: "",
  watchedClips: "",
  watchStep: null,
  watchNote: null,

  async run(): Promise<void> {
    const editor = useEditor.getState();
    const project = editor.project;
    if (!project || project.clips.length === 0) return;
    const projectId = project.id;
    if (get().projectId === projectId && (get().status === "measuring" || get().status === "asking")) return;

    const runId = ++runCounter;
    const assetUrls = editor.assetUrls;
    const print = coachPrint(project);

    set({
      projectId,
      print,
      status: "measuring",
      measures: null,
      verdict: null,
      stills: [],
      ai: null,
      aiBy: "",
      aiNote: "",
      error: "",
      peaks: {},
      laughs: null,
      laughSpans: null,
      laughter: null,
      startedAt: Date.now(),
      watched: null,
      watchedPrint: "",
      watchedClips: "",
      watchStep: null,
      watchNote: null,
    });

    const checkAlive = (): boolean => {
      if (runId !== runCounter) return false;
      if (useEditor.getState().project?.id !== projectId) {
        set({ status: "idle", projectId: "" });
        return false;
      }
      return true;
    };

    try {
      const peaks: Record<string, PeakData> = {};
      for (const id of soundAssetIds(project)) {
        try {
          await ensurePeaks(id);
          const p = await getPeaks(id);
          if (p) peaks[id] = p;
        } catch {
          // ignore
        }
      }
      if (!checkAlive()) return;

      let laughs: number[] | null = null;
      let laughSpans: { start: number; end: number; score: number }[] | null = null;
      let laughter: { assetId: string; start: number; end: number }[] | null = null;
      try {
        const found = await findLaughs({
          clips: project.clips,
          onAll: (all) => {
            laughter = all;
          },
        });
        laughs = found.map((l) => l.start);
        laughSpans = found.map((l) => ({ start: l.start, end: l.end, score: l.score }));
      } catch {
        laughs = null;
        laughSpans = null;
        laughter = null;
      }
      if (!checkAlive()) return;

      const input = coachInput(project, peaks, laughs);
      const tiktok = isTikTok(project);
      let measures = { ...measureHook(input), tiktok };
      let verdict = hookVerdict(measures);
      if (!checkAlive()) return;
      set({ measures, verdict, peaks, laughs, laughSpans, laughter });

      let watched: Watched | null = null;
      let watchNote: string | null = null;
      let cues: { start: number; text: string }[] = [];
      if (tiktok && watchAvailable()) {
        try {
          const duration = videoLength(project);
          set({ watchStep: "Watching the whole video…" });
          const watchFrames = await grabFrames(project, assetUrls, spreadTimes(duration), undefined, 384);
          if (!checkAlive()) return;

          set({ watchStep: "Listening to what is said…" });
          try {
            cues = await listenVideo(project, {
              signal: undefined,
              onProgress: (m) => { if (checkAlive()) set({ watchStep: "Listening: " + m }); },
            });
          } catch (e) {
            if (e instanceof DOMException && e.name === "AbortError") {
              if (!checkAlive()) return;
              return;
            }
            cues = [];
            watchNote = "Could not hear the speech, so only the picture was watched.";
          }
          if (!checkAlive()) return;

          set({ watchStep: "Working out what it is about…" });
          try {
            const res = await askWatch({ duration, transcript: transcriptText(cues), frames: watchFrames });
            if (res.ok) {
              watched = res.reply;
              const more = betweenTimes(duration);
              if (more.length > 0) {
                try {
                  set({ watchStep: "Looking closer at the pictures…" });
                  const moreFrames = await grabFrames(project, assetUrls, more, undefined, 384);
                  if (!checkAlive()) return;
                  const res2 = await askWatch({ duration, transcript: transcriptText(cues), frames: moreFrames });
                  if (!checkAlive()) return;
                  if (res2.ok) {
                    watched = { ...res.reply, scenes: mergeScenes(res.reply.scenes ?? [], res2.reply.scenes ?? []) };
                  }
                } catch (e) {
                  if (e instanceof DOMException && e.name === "AbortError") {
                    if (!checkAlive()) return;
                    return;
                  }
                }
              }
            } else {
              watchNote = "Could not work out what the video is about.";
            }
          } catch (e) {
            if (e instanceof DOMException && e.name === "AbortError") {
              if (!checkAlive()) return;
              return;
            }
            watched = null;
            watchNote = "Could not work out what the video is about.";
          }
          if (!checkAlive()) return;
          set({ watchStep: null, watched, watchedPrint: watched ? print : "", watchedClips: watched ? clipsKey(project) : "", watchNote });
        } catch {
          set({ watchStep: null });
        }
      }

      const stills = await grabFrames(project, assetUrls, [0, 0.5, 1, 2, 3, 4, 5, 6, 8]);
      if (!checkAlive()) return;
      set({ stills });

      if (!tiktok) {
        try {
          const size = await checkFaceSize(project, assetUrls);
          if (!checkAlive()) return;
          measures = { ...measures, faceSize: size };
          verdict = hookVerdict(measures);
          set({ measures, verdict });
        } catch {
          /* the check is left out */
        }
        try {
          const cover = await checkTitleCover(project, assetUrls);
          if (!checkAlive()) return;
          measures = { ...measures, titleCover: cover };
          verdict = hookVerdict(measures);
          set({ measures, verdict });
        } catch {
          /* the check is left out */
        }
        if (!checkAlive()) return;
      }

      if (tiktok) {
        const duration = videoLength(project);
        const musicTrack = !!bakedMusicName(project, true);
        const textLines = [
          ...project.overlays
            .filter((o): o is Extract<typeof o, { kind: "text" }> => o.kind === "text")
            .map((o) => o.text),
          ...project.cues.map((c) => c.text),
        ];
        const stillTimes = stills.map((s) => s.time);
        const blackTimes = await blackStillTimes(stills);
        if (!checkAlive()) return;
        
        const hasText =
          project.overlays.some(
            (o) => o.kind === "text" && o.text.trim() !== "",
          ) || (project.captions.visible && project.cues.some((c) => c.text.trim() !== ""));
        const tiktokFacts: TikTokFacts = {
          duration,
          musicTrack,
          textLines,
          stillTimes,
          blackTimes,
          cardTimes: null,
          cutTimes: null,
          coveredTimes: null,
          outsideBox: hasText ? textOutsideBox(project) : null,
          kind: watched?.kind,
          spokenLines: cues.map((c) => c.text),
        };
        measures = { ...measures, tiktokFacts };
        verdict = hookVerdict(measures);
        set({ measures, verdict });
      }

      if (!coachAvailable()) {
        set({ aiNote: "The picture check needs the desktop app.", status: "done" });
        return;
      }

      set({ status: "asking" });
      const saved = usePromise.getState().byProject[project.id];
      let facts = reelFacts(project) + promiseFacts(saved?.promise, !!saved?.openingKey && saved.openingKey === openingKey(project));
      try {
        if (!useResults.getState().loaded) await useResults.getState().load();
        const pattern = openingPatternFacts(useResults.getState().posts);
        if (pattern) facts += "\n" + pattern;
      } catch {
        // ignore
      }
      if (watched) {
        const prefix = "WHAT THE VIDEO IS ABOUT: " + watched.about + " (" + (watched.kind === "cat" ? "cat clip" : "review or demo") + ")\n";
        facts = prefix + facts;
      }
      const answer = await askCoach({
        facts,
        measures: measureLines(measures).map((m) => `${m.label}: ${m.value}`).join("\n"),
        frames: stills,
      });
      if (!checkAlive()) return;

      if (answer.ok) {
        const moved = answer.reply.faces
          .map((f) => {
            let best = stills[0]?.time ?? 0;
            let bestDist = Infinity;
            for (const s of stills) {
              const d = Math.abs(s.time - f.time);
              if (d < bestDist) {
                bestDist = d;
                best = s.time;
              }
            }
            return { time: best, face: f.face, dist: bestDist };
          })
          .filter((f) => f.dist <= 0.3)
          .map((f) => ({ time: f.time, face: f.face }));
        
        const updatedInput = { ...input, faces: moved };
        // Rebuilding the measures drops the TikTok facts, so put them back.
        measures = { ...measureHook(updatedInput), tiktok, tiktokFacts: measures.tiktokFacts, titleCover: measures.titleCover, faceSize: measures.faceSize };
        if (tiktok && measures.tiktokFacts) {
          measures.tiktokFacts = {
            ...measures.tiktokFacts,
            kind: watched?.kind,
            spokenLines: cues.map((c) => c.text),
          };
        }
        
        if (tiktok && measures.tiktokFacts) {
          const reply = answer.reply as unknown as { cards?: unknown; cutoff?: unknown; covered?: unknown };
          const cards = reply.cards;
          if (Array.isArray(cards)) {
            measures.tiktokFacts = {
              ...measures.tiktokFacts,
              cardTimes: snapToStills(cards as number[], measures.tiktokFacts.stillTimes),
            };
          }
          const cutoff = reply.cutoff;
          if (Array.isArray(cutoff)) {
            measures.tiktokFacts = {
              ...measures.tiktokFacts,
              cutTimes: snapToStills(cutoff as number[], measures.tiktokFacts.stillTimes),
            };
          }
          const covered = reply.covered;
          if (Array.isArray(covered)) {
            measures.tiktokFacts = {
              ...measures.tiktokFacts,
              coveredTimes: snapToStills(covered as number[], measures.tiktokFacts.stillTimes),
            };
          }
        }
        
        verdict = hookVerdict(measures);
        if (!checkAlive()) return;
        set({ measures, verdict, ai: answer.reply, aiBy: answer.by });
      } else {
        set({ aiNote: answer.why });
      }

      if (!checkAlive()) return;
      set({ status: "done" });
    } catch (e) {
      if (!checkAlive()) return;
      set({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  },
}));
