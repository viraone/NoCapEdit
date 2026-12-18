"use client";
import { useEffect, useRef, useState } from "react";
import { useCoachCaption } from "@/lib/coach/coachCaption";
import { useEditor } from "@/store/editorStore";
import { formatTime } from "@/lib/utils/time";
import { CaptionStyleTabs } from "@/components/chat/CaptionStyleTabs";
import { FixEverywhereRow } from "@/components/chat/FixEverywhereRow";
import { ReadingSpeedRow } from "@/components/chat/ReadingSpeedRow";
import { KeyWordRow } from "@/components/chat/KeyWordRow";
import { applyFixHits, type FixHit } from "@/lib/captions/fixEverywhere";
import { applyFix, fixAll } from "@/lib/captions/readingSpeed";
import { keyWordAfterEdit } from "@/lib/captions/keyWord";
import { projectDuration } from "@/lib/models/timeline";

function CaptionEditInner({ cueId, shownText, isTranslated, cueStart, cueEnd }: { cueId: string; shownText: string; isTranslated: boolean; cueStart: number; cueEnd: number }) {
  const [draft, setDraft] = useState(shownText);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  const save = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== shownText) {
      useEditor.getState().update((p) => {
        const c = p.cues.find((c) => c.id === cueId);
        if (c) {
          if (c.keyWord) c.keyWord = keyWordAfterEdit(shownText, trimmed, c.keyWord);
          if (isTranslated) c.translatedText = trimmed;
          else c.text = trimmed;
        }
      });
    }
  };

  const close = useCoachCaption((s) => s.close);
  const edit = useCoachCaption((s) => s.edit);
  const project = useEditor((s) => s.project);

  const sorted = project ? [...project.cues].sort((a, b) => a.start - b.start) : [];
  const index = sorted.findIndex((c) => c.id === cueId);
  const prev = index > 0 ? sorted[index - 1] : null;
  const next = index >= 0 && index < sorted.length - 1 ? sorted[index + 1] : null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      save();
      close();
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  };

  const handlePrev = () => {
    if (prev) {
      save();
      edit(prev.id);
    }
  };

  const handleNext = () => {
    if (next) {
      save();
      edit(next.id);
    }
  };

  const handleCancel = () => {
    close();
  };

  const handleSave = () => {
    save();
    close();
  };

  const handleFixAll = (hits: FixHit[]) => {
    const field = isTranslated ? "translatedText" : "text";
    useEditor.getState().beginTransaction();
    save();
    useEditor.getState().update((p) => applyFixHits(p.cues, hits, field));
    useEditor.getState().endTransaction();
    close();
  };

  const handleSpeedFix = () => {
    const field = isTranslated ? "translatedText" : "text";
    useEditor.getState().beginTransaction();
    save();
    useEditor.getState().update((p) => {
      p.cues = applyFix(p.cues, cueId, field, projectDuration(p.clips, p.uppers));
    });
    useEditor.getState().endTransaction();
  };

  const handleSpeedFixAll = () => {
    const field = isTranslated ? "translatedText" : "text";
    useEditor.getState().beginTransaction();
    save();
    useEditor.getState().update((p) => {
      p.cues = fixAll(p.cues, field, projectDuration(p.clips, p.uppers));
    });
    useEditor.getState().endTransaction();
  };

  return (
    <div data-testid="coach-caption-edit" className="px-3 py-2">
      <div className="mb-1 flex items-center justify-between text-[12px]">
        <span className="text-white">Edit caption</span>
        <span className="text-coach-mute tabular-nums">
          {formatTime(cueStart)} – {formatTime(cueEnd)}
        </span>
      </div>
      <textarea
        ref={ref}
        data-testid="coach-caption-text"
        className="w-full rounded-md border border-coach-edge bg-coach-raise p-2 text-[14px] text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
        rows={2}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
      />
      <p className="mt-1 text-[10px] text-coach-mute">Enter saves. Esc cancels.</p>
      <KeyWordRow
        cueId={cueId}
        draft={draft}
        isTranslated={isTranslated}
        onBeforeChange={save}
      />
      <ReadingSpeedRow
        cueId={cueId}
        isTranslated={isTranslated}
        onFix={handleSpeedFix}
        onFixAll={handleSpeedFixAll}
      />
      <FixEverywhereRow
        cueId={cueId}
        before={shownText}
        draft={draft}
        isTranslated={isTranslated}
        onFixAll={handleFixAll}
      />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          data-testid="coach-caption-prev"
          className="rounded-lg border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[12px] text-white disabled:opacity-50"
          disabled={!prev}
          onClick={handlePrev}
        >
          Previous
        </button>
        <button
          type="button"
          data-testid="coach-caption-next"
          className="rounded-lg border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[12px] text-white disabled:opacity-50"
          disabled={!next}
          onClick={handleNext}
        >
          Next
        </button>
        <button
          type="button"
          data-testid="coach-caption-cancel"
          className="rounded-lg border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[12px] text-white"
          onClick={handleCancel}
        >
          Cancel
        </button>
        <button
          type="button"
          data-testid="coach-caption-save"
          className="rounded-lg border border-coach-edge bg-brand-500 px-2.5 py-1.5 text-[12px] text-white"
          onClick={handleSave}
        >
          Save
        </button>
      </div>
    </div>
  );
}

function SeekOnMount({ cueId, cueStart }: { cueId: string; cueStart: number }) {
  useEffect(() => {
    useEditor.getState().seek(cueStart);
  }, [cueId, cueStart]);
  return null;
}

export function CaptionEditBox() {
  const cueId = useCoachCaption((s) => s.cueId);
  const project = useEditor((s) => s.project);

  if (!cueId || !project) return null;

  const cue = project.cues.find((c) => c.id === cueId);
  if (!cue) return null;

  const showTranslated = project.captions.showTranslated && !!cue.translatedText;
  const shownText = showTranslated ? cue.translatedText! : cue.text;

  return (
    <>
      <SeekOnMount cueId={cue.id} cueStart={cue.start} />
      <div data-caption-box className="min-h-0 max-h-[80%] overflow-y-auto border-b border-coach-line bg-coach-raise">
      <CaptionEditInner key={`${cue.id}:${shownText}`} cueId={cue.id} shownText={shownText} isTranslated={showTranslated} cueStart={cue.start} cueEnd={cue.end} />
      <CaptionStyleTabs />
      </div>
    </>
  );
}
