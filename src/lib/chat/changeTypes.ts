import type { Range } from "@/lib/chat/transcriptCuts";
import type { MoreChange } from "@/lib/chat/more";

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
  | { type: "tighten_pauses"; summary: string; ranges: Range[] }
  | { type: "keep_laughs"; summary: string; ranges: Range[] }
  | { type: "fit_length"; summary: string; ranges: Range[] }
  | { type: "open_with_laugh"; summary: string; from: number; to: number }
  | { type: "zoom_laugh"; summary: string; from: number; to: number }
  | { type: "caption_size"; summary: string; scale: number }
  | { type: "voice_loud"; summary: string }
  | MoreChange;

export interface Plan {
  changes: PlannedChange[];
  refused: string[];
}
