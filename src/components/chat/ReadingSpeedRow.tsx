"use client";
import { useEditor } from "@/store/editorStore";
import { projectDuration } from "@/lib/models/timeline";
import {
  captionProblem,
  problemIds,
  suggestFix,
} from "@/lib/captions/readingSpeed";

export function ReadingSpeedRow({
  cueId,
  isTranslated,
  onFix,
  onFixAll,
}: {
  cueId: string;
  isTranslated: boolean;
  onFix: () => void;
  onFixAll: () => void;
}) {
  const project = useEditor((s) => s.project);
  if (!project) return null;

  const cue = project.cues.find((c) => c.id === cueId);
  if (!cue) return null;

  const field = isTranslated ? "translatedText" : "text";
  const duration = projectDuration(project.clips, project.uppers);
  const problem = captionProblem(cue, field);
  const ids = problemIds(project.cues, field);

  const fixable = ids.filter((id) => suggestFix(project.cues, id, field, duration) !== null);
  const fixableCount = fixable.length;
  const otherFixableCount = fixable.filter((id) => id !== cueId).length;

  if (!problem && ids.length === 0) return null;
  if (!problem && otherFixableCount === 0) return null;

  const label =
    problem === "fast"
      ? "Too fast to read"
      : problem === "long"
        ? "Too much text at once"
        : null;

  const fix = problem ? suggestFix(project.cues, cueId, field, duration) : null;
  const fixLabel =
    fix === "hold"
      ? "Keep it on screen longer"
      : fix === "joinNext"
        ? "Join with the next one"
        : fix === "joinPrevious"
          ? "Join with the one before"
          : fix === "split"
            ? "Split in two"
            : null;

  return (
    <div
      data-testid="caption-speed-row"
      className="mt-1 flex items-center gap-2 rounded-md bg-amber-500/15 px-2 py-1 text-[12px] text-amber-200"
    >
      {problem ? (
        <>
          <span>{label}</span>
          {fixLabel ? (
            <button
              type="button"
              data-testid="caption-speed-fix"
              className="rounded border border-amber-400/40 px-2 py-0.5 text-amber-100 hover:bg-amber-500/20"
              onClick={onFix}
            >
              {fixLabel}
            </button>
          ) : (
            <span className="text-amber-200/80">
              No room around it. Try fewer words.
            </span>
          )}
        </>
      ) : (
        <span>{otherFixableCount === 1 ? "1 other caption is" : `${otherFixableCount} other captions are`} hard to read</span>
      )}
      {otherFixableCount > 0 && (
        <button
          type="button"
          data-testid="caption-speed-fix-all"
          className="rounded border border-amber-400/40 px-2 py-0.5 text-amber-100 hover:bg-amber-500/20"
          onClick={onFixAll}
        >
          {fixableCount === 1 ? "Fix it" : `Fix all ${fixableCount}`}
        </button>
      )}
    </div>
  );
}
