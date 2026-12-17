"use client";

import { useState } from "react";
import { useEditor } from "@/store/editorStore";
import { usePromise } from "@/lib/coach/promiseStore";
import { useCoach } from "@/lib/coach/coachStore";
import { promiseLine } from "@/lib/coach/promiseMatch";
import { isTikTok } from "@/lib/coach/audience";

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function PromiseCardInner({ projectId }: { projectId: string }) {
  const project = useEditor((s) => s.project);
  const tiktok = isTikTok(project);
  const savedPromise = usePromise((s) => s.byProject[projectId]?.promise);
  const setPromise = usePromise((s) => s.setPromise);
  
  const aiBanner = useCoach((s) => (s.projectId === projectId ? s.ai?.banners?.[0]?.text : undefined));
  const suggestion = aiBanner || "";

  const [draft, setDraft] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  const displayValue = draft !== null ? draft : (isEditing ? savedPromise || "" : suggestion);
  const canConfirm = displayValue.trim().length > 0;

  const handleConfirm = () => {
    if (!canConfirm) return;
    setPromise(projectId, displayValue);
    setDraft(null);
    setIsEditing(false);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDraft(e.target.value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleConfirm();
    }
  };

  const handleClear = () => {
    setPromise(projectId, "");
    setDraft(null);
    setIsEditing(false);
  };

  const handleChangeClick = () => {
    setIsEditing(true);
    setDraft(savedPromise || "");
  };

  if (!project) return null;

  const line = savedPromise ? promiseLine(project.cues, savedPromise) : null;

  if (!savedPromise || isEditing) {
    return (
      <div data-promise-card className="rounded-xl border border-coach-line bg-coach-card p-3">
        <div className="text-[16px] font-medium text-white mb-2">This reel is about</div>
        <div className="flex gap-2">
          <input
            type="text"
            aria-label="What this reel is about"
            placeholder={tiktok ? "e.g. how a filter change works" : "e.g. just got my US citizenship"}
            maxLength={80}
            value={displayValue}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            className="flex-1 rounded-lg border border-coach-edge bg-coach-bg px-3 py-2.5 text-[14px] text-white outline-none focus:border-[#8fb8ff]"
          />
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-bg px-3.5 py-2.5 text-[14px] text-white whitespace-nowrap disabled:opacity-50"
          >
            Confirm
          </button>
        </div>
        <p className="mt-2 text-[13px] text-coach-mute">Suggestions and banners will stick to this.</p>
      </div>
    );
  }

  return (
    <div data-promise-card className="rounded-xl border border-coach-line bg-coach-card p-3">
      <div className="text-[16px] font-medium text-white mb-2">This reel is about</div>
      <div className="text-[14px] text-white mb-2">{savedPromise}</div>
      
      {line ? (
        <p className="text-[13px] text-coach-mute mb-2">
          Said at {formatTime(line.start)}. Cuts past that line are refused.
        </p>
      ) : (
        <p className="text-[13px] text-coach-mute mb-2">
          I can&apos;t find those words in the captions, so the opening is not guarded.
        </p>
      )}
      
      <p className="text-[13px] text-coach-mute mb-3">
        Press Measure again so the suggestions follow it.
      </p>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleChangeClick}
          className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-bg px-3.5 py-2.5 text-[14px] text-white whitespace-nowrap"
        >
          Change
        </button>
        <button
          type="button"
          onClick={handleClear}
          className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-bg px-3.5 py-2.5 text-[14px] text-white whitespace-nowrap"
        >
          Clear
        </button>
      </div>
    </div>
  );
}

export function PromiseCard() {
  const project = useEditor((s) => s.project);
  
  if (!project) return null;

  return <PromiseCardInner key={project.id} projectId={project.id} />;
}
