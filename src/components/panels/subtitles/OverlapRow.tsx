"use client";
import { useMemo } from "react";
import { useEditor } from "@/store/editorStore";
import { useProject } from "../shared";
import { Button } from "@/components/ui/Button";
import { countOverlaps, fixOverlaps } from "@/lib/captions/fixOverlaps";

export function OverlapRow() {
  const project = useProject();
  const { update, setNotice } = useEditor.getState();

  const overlapCount = useMemo(() => countOverlaps(project.cues), [project.cues]);

  if (overlapCount === 0) return null;

  const handleClick = () => {
    update((p) => void (p.cues = fixOverlaps(p.cues)));
    setNotice(`Fixed ${overlapCount} overlap${overlapCount === 1 ? "" : "s"}. Undo brings ${overlapCount === 1 ? "it" : "them"} back.`);
  };

  return (
    <div data-testid="overlap-row" className="mt-2 space-y-1.5 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2">
      <p className="rf-read-note">
        {overlapCount === 1 ? "1 caption overlaps the next one." : `${overlapCount} captions overlap the next one.`}
      </p>
      <Button variant="secondary" size="xs" data-testid="fix-overlaps" onClick={handleClick}>
        Fix overlaps
      </Button>
    </div>
  );
}

