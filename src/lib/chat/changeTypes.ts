import type { Range } from "@/lib/chat/transcriptCuts";

export type PlannedChange =
  | { type: "remove_piece"; summary: string; clipId: string }
  | { type: "move_piece"; summary: string; clipId: string; to: number }
  | { type: "trim_piece"; summary: string; clipId: string; start: number; end: number }
  | { type: "set_text"; summary: string; overlayId: string; words: string }
  | { type: "music_volume"; summary: string; percent: number }
  | { type: "fix_caption"; summary: string; cueId: string; from: string; to: string }
  | { type: "add_title"; summary: string; words: string }
  | { type: "cut_start"; summary: string; seconds: number }
  | { type: "make_captions"; summary: string }
  | { type: "cut_words"; summary: string; ranges: Range[] }
  | { type: "cut_fillers"; summary: string; ranges: Range[] }
  | { type: "tighten_pauses"; summary: string; ranges: Range[] };

export interface Plan {
  changes: PlannedChange[];
  refused: string[];
}
