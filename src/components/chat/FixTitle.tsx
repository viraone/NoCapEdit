"use client";

import { useState } from "react";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { titleSuggestion } from "@/lib/coach/fixPlans";
import { holdTitle } from "@/lib/coach/hookRules";
import { hookIdeas } from "@/lib/coach/hookIdeas";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { putBanner, currentBanner } from "@/lib/coach/banner";
import { clearTitleY, addTitleAt } from "@/lib/coach/titlePlace";
import { layoutClips } from "@/lib/models/timeline";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { FixConfirm } from "@/components/chat/FixConfirm";

export function FixTitle({ measures }: { measures: HookMeasures }) {
  const banners = useCoach((s) => s.ai?.banners);
  const ideas = hookIdeas(banners, measures.tiktok === true);
  const [typed, setTyped] = useState<string | null>(null);
  const words = typed ?? ideas[0] ?? titleSuggestion(measures);
  const project = useEditor((s) => s.project);
  const existingBanner = project ? currentBanner(project) : null;

  const kind = measures.titleAtStart?.kind;
  const isHoldCase = kind === "late" || kind === "short";

  const texts = project
    ? project.overlays
        .filter(
          (o): o is Extract<typeof o, { kind: "text" }> => o.kind === "text"
        )
        .map((o) => ({ id: o.id, start: o.start, end: o.end, text: o.text }))
    : [];

  const duration = project
    ? layoutClips(project.clips).reduce((max, l) => Math.max(max, l.end), 0)
    : 0;

  const holdChanges = isHoldCase ? holdTitle(texts, duration) : [];
  const hasHoldChanges = holdChanges.length > 0;

  const onYes = async (): Promise<string | null> => {
    if (words.trim() === "") return "Type the words for the title first.";
    if (activeMoment() !== null) return "Close the open moment first.";
    const s = useEditor.getState();
    if (!s.project) return "Open a project first.";
    const projectBefore = s.project;
    const dur = layoutClips(s.project.clips).reduce(
      (max, l) => Math.max(max, l.end),
      0,
    );
    const add = (d: typeof s.project) => putBanner(d!, words.trim(), false, dur, "chest");
    const y = await clearTitleY(s.project, s.assetUrls, add);
    const s2 = useEditor.getState();
    if (s2.project !== projectBefore) {
      return "The video changed while I was looking for the face. Try again.";
    }
    s2.update((draft) => addTitleAt(draft, add, y));
    s2.seek(0);
    return null;
  };

  const onYesHold = (): string | null => {
    if (activeMoment() !== null) return "Close the open moment first.";
    const s = useEditor.getState();
    if (!s.project) return "Open a project first.";
    if (holdChanges.length === 0) return null;
    s.update((draft) => {
      for (const change of holdChanges) {
        const overlay = draft.overlays.find((o) => o.id === change.id);
        if (overlay && overlay.kind === "text") {
          overlay.start = change.start;
          overlay.end = change.end;
        }
      }
    });
    s.seek(0);
    return null;
  };

  if (hasHoldChanges) {
    const summary = kind === "late" 
      ? "Move my title to the start of the video" 
      : "Keep my title on for the first 3 seconds";
      
    return (
      <FixConfirm
        summary={summary}
        onYes={onYesHold}
        doneText="Done. Your title now starts at the first moment and stays at least 3 s. Press Measure again to check."
      />
    );
  }

  return (
    <FixConfirm
      summary={`Add this title at the start of the video: "${words.trim()}"${existingBanner ? ` This replaces the banner you added earlier ("${existingBanner.text}").` : ""}`}
      onYes={onYes}
    >
      <div className="text-[13px] text-coach-mute">
        Words for the title (it shows in the first second):
      </div>
      <input
        type="text"
        value={words}
        onChange={(e) => setTyped(e.target.value)}
        maxLength={60}
        data-fix-title-input
        className="mt-1 w-full rounded-lg bg-[#0f1218] px-3.5 py-2.5 text-[14px] text-white"
      />
      {ideas.length > 0 && (
        <div className="mt-1" data-testid="coach-hook-ideas">
          <div className="text-[13px] text-coach-mute">
            The coach suggests (tap one):
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {ideas.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => setTyped(idea)}
                className={`rounded-lg bg-[#0f1218] px-3.5 py-2.5 text-[14px] text-white ${
                  idea === words ? "ring-1 ring-white" : ""
                }`}
              >
                {idea}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="mt-1 text-[13px] text-coach-mute">
        Name one specific thing a viewer can picture, not a broad topic.
      </div>
    </FixConfirm>
  );
}
