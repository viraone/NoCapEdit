"use client";
import { useMemo } from "react";
import { useEditor } from "@/store/editorStore";
import { useProject } from "../shared";
import { Button } from "@/components/ui/Button";
import { findOutsideWords, removeOutsideWords } from "@/lib/captions/outsideWords";

export function CutWordsRow() {
  const project = useProject();
  const { update, setNotice } = useEditor.getState();

  const fixes = useMemo(() => findOutsideWords(project), [project]);

  if (fixes.length === 0) return null;

  const handleClick = () => {
    update((p) => void removeOutsideWords(p));
    setNotice(`Removed cut-off words from ${fixes.length} caption${fixes.length === 1 ? "" : "s"}. Undo brings them back.`);
  };

  return (
    <div data-cut-words className="mt-2 space-y-1.5 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2">
      <p className="rf-read-note">
        {fixes.length === 1
          ? "1 caption shows words that were cut out of this video."
          : `${fixes.length} captions show words that were cut out of this video.`}
      </p>
      <div className="max-h-32 overflow-y-auto space-y-1">
        {fixes.map((fix) => (
          <p key={fix.id} className="text-xs break-words">
            {fix.before}
            {" → "}
            {fix.after === null ? "(caption removed)" : fix.after}
          </p>
        ))}
      </div>
      <Button variant="secondary" size="xs" onClick={handleClick}>
        Remove cut-off words
      </Button>
    </div>
  );
}
