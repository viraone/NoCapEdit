"use client";
import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { sourceWords } from "@/lib/coach/pickMemory";
import { leftoverShots } from "@/lib/coach/leftovers";
import { lookLeftovers } from "@/lib/coach/lookLeftovers";
import { toAdditions, stillToFix, type Addition } from "@/lib/coach/suggestItems";

export type SuggestState =
  | { phase: "looking"; done: number; total: number }
  | { phase: "thinking" }
  | { phase: "failed"; why: string }
  | { phase: "ready"; intro: string; items: Addition[]; words: { text: string; why: string } | null; fix: { at: number; from: string; to: string }[]; by: string };

export function useSuggest(): SuggestState {
  const [state, setState] = useState<SuggestState>({ phase: "thinking" });

  useEffect(() => {
    const ctrl = new AbortController();
    const aborted = () => ctrl.signal.aborted;
    const set = (s: SuggestState) => { if (!aborted()) setState(s); };

    (async () => {
      try {
        const { project, assetUrls } = useEditor.getState();
        if (!project) {
          set({ phase: "failed", why: "I no longer have the words of your original video." });
          return;
        }
        const src = sourceWords(project);
        const url = src && assetUrls[src.assetId];
        if (!src || !url) {
          set({ phase: "failed", why: "I no longer have the words of your original video." });
          return;
        }

        const pieces = project.clips.map((c) => ({ inPoint: c.inPoint, outPoint: c.outPoint }));
        let shots = leftoverShots(src.words, pieces, src.videoSeconds);
        shots = shots.filter((s) => !/\$\s?\d|\b\d+\s?(dollars|bucks)\b/i.test(s.text));
        if (shots.length === 0) {
          set({ phase: "failed", why: "Everything in your video is already in the reel." });
          return;
        }

        const looked = await lookLeftovers(src.assetId, url, shots, (done, total) => set({ phase: "looking", done, total }), ctrl.signal);
        if (!looked) {
          set({ phase: "failed", why: "The Mac Studio did not answer, so I could not look at the unused parts." });
          return;
        }

        set({ phase: "thinking" });

        type AskReply = { intro: string; add: { ids: number[]; after: number; title: string; why: string }[]; words: { text: string; why: string } | null };
        type AskResult = { ok: boolean; why?: string; by?: string; reply?: AskReply };
        type Bridge = { nocapDesktop?: { caption?: { suggest?: (ask: unknown) => Promise<AskResult> } } };
        const bridge = (window as unknown as Bridge);
        const suggest = bridge.nocapDesktop?.caption?.suggest;
        if (!suggest) {
          set({ phase: "failed", why: "This works in the desktop app." });
          return;
        }

        const seen = await lookLeftovers(src.assetId, url, project.clips.map((c, i) => ({ id: i + 1, start: c.inPoint, end: c.outPoint, text: "" })), () => {}, ctrl.signal);
        if (aborted()) return;
        const reel = project.clips.map((c, i) => ({
          n: i + 1,
          seconds: Math.round((c.outPoint - c.inPoint) / c.speed),
          kind: seen?.[i]?.kind,
          what: seen?.[i]?.what,
          text: src.words
            .filter((w) => {
              const mid = (w.start + w.end) / 2;
              return mid >= c.inPoint && mid <= c.outPoint;
            })
            .map((w) => w.text)
            .join(" "),
        }));

        const renumbered = looked.map((s, i) => ({ ...s, id: i + 1 }));
        const ask = {
          reel,
          shots: renumbered.map((s) => ({ id: s.id, seconds: Math.round(s.end - s.start), text: s.text, kind: s.kind, what: s.what })),
        };

        const r = await suggest(ask);
        if (!r.ok || !r.reply) {
          set({ phase: "failed", why: r.why ?? "The coach could not answer. Try again." });
          return;
        }

        const items = toAdditions(renumbered, project.clips, r.reply.add);
        set({
          phase: "ready",
          intro: r.reply.intro,
          items,
          words: r.reply.words,
          fix: stillToFix(project.cues),
          by: r.by ?? "",
        });
      } catch {
        set({ phase: "failed", why: "Something went wrong while looking through your video." });
      }
    })();

    return () => ctrl.abort();
  }, []);

  return state;
}
