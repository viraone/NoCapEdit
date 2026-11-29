import { wordTimingsFor } from "@/lib/captions/renderer";
import type { CaptionCue } from "@/lib/models/project";

export function currentWords(cues: CaptionCue[]): CaptionCue[] {
  return cues.map((cue) => ({
    ...cue,
    words: wordTimingsFor(cue, cue.text.split(/\s+/).filter(Boolean)),
  }));
}
