"use client";
import { useEditor } from "@/store/editorStore";
import { formatTime } from "@/lib/utils/time";
import { wordFixes, findFixHits, type FixHit } from "@/lib/captions/fixEverywhere";

interface FixEverywhereRowProps {
  cueId: string;
  before: string;
  draft: string;
  isTranslated: boolean;
  onFixAll: (hits: FixHit[]) => void;
}

export function FixEverywhereRow({ cueId, before, draft, isTranslated, onFixAll }: FixEverywhereRowProps) {
  const project = useEditor((s) => s.project);
  const field = isTranslated ? "translatedText" : "text";
  const fixes = wordFixes(before, draft);
  const hits = project ? findFixHits(project.cues, cueId, fixes, field) : [];

  if (!project || hits.length === 0) {
    return null;
  }

  const fixLabel = fixes
    .map((f) => `Change "${f.from}" to "${f.to}"`)
    .join(", ");
  const captionCount = hits.length;
  const captionLabel = captionCount === 1 ? "1 other caption" : `${captionCount} other captions`;
  const shown = hits.slice(0, 3);
  const remaining = hits.length - shown.length;

  return (
    <div
      data-testid="caption-fix-row"
      className="mt-2 rounded-md border border-coach-edge bg-coach-raise p-2 text-[12px] text-white"
    >
      <p className="mb-1">
        {fixLabel} in {captionLabel} too?
      </p>
      <ul className="mb-2 space-y-0.5 text-coach-mute">
        {shown.map((hit) => (
          <li key={hit.cueId}>
            <span className="tabular-nums">{formatTime(hit.start)}</span> {hit.fixed}
          </li>
        ))}
        {remaining > 0 && <li>and {remaining} more</li>}
      </ul>
      <button
        type="button"
        data-testid="caption-fix-all"
        className="rounded-lg border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[12px] text-white"
        onClick={() => onFixAll(hits)}
      >
        Save and fix all
      </button>
    </div>
  );
}
