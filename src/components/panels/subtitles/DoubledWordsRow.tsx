"use client";
import { useMemo } from "react";
import { useEditor } from "@/store/editorStore";
import { useProject } from "../shared";
import { Button } from "@/components/ui/Button";
import { buildCues, CAPTION_RULES } from "@/lib/speech/captionBuilder";
import { buildSpeakerCues } from "@/lib/transcriptionEngine";
import { removeDoubledWords } from "@/lib/speech/doubledWords";
import type { WordTiming } from "@/lib/models/project";

export function DoubledWordsRow({ maxWords }: { maxWords: number }) {
  const project = useProject();
  const { update, setNotice } = useEditor.getState();

  const group = useMemo(() => {
    const rules = { ...CAPTION_RULES, maxWords };
    const hasSpeakers = project.cues.some((c) => c.speaker !== undefined);
    if (hasSpeakers) {
      const segments = project.cues
        .filter((c) => c.speaker !== undefined)
        .map((c) => ({ start: c.start, end: c.end, speaker: c.speaker! }));
      return (words: WordTiming[]) => buildSpeakerCues(words, segments, rules);
    }
    return (words: WordTiming[]) => buildCues(words, rules);
  }, [project.cues, maxWords]);

  const removedCount = useMemo(() => {
    const result = removeDoubledWords(project.cues, group);
    return result.removed;
  }, [project.cues, group]);

  if (removedCount === 0) return null;

  const handleClick = () => {
    update((p) => void (p.cues = removeDoubledWords(p.cues, group).cues));
    setNotice(`Removed ${removedCount} doubled word${removedCount === 1 ? "" : "s"}. Undo brings them back.`);
  };

  return (
    <div data-doubled-words className="mt-2 space-y-1.5 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2">
      <p className="rf-read-note">
        {removedCount === 1 ? "1 word is" : `${removedCount} words are`} in these captions twice (a fault when they were made).
      </p>
      <Button variant="secondary" size="xs" onClick={handleClick}>
        Remove doubled words
      </Button>
    </div>
  );
}
