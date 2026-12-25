// Applies spelling fixes to all captions of a video at once by putting every word
// into one list, matching there, and writing the results back to the cues.

import type { CaptionCue } from "@/lib/models/project";
import { findTokenEdits, type TokenEdit, type WordFix } from "@/lib/captions/fixEverywhere";
import { clockEdits } from "@/lib/captions/clockTimes";
import { keyWordAfterEdit } from "@/lib/captions/keyWord";

export interface SpellOptions {
  exact?: boolean;
  clock?: boolean;
}

interface Slot {
  cue: number;
  text: string;
  start?: number;
  end?: number;
}

function isTimed(cue: CaptionCue): boolean {
  if (!cue.words || cue.words.length === 0) {
    return false;
  }
  const joined = cue.words.map((w) => w.text).join(" ");
  const collapsed = cue.text.trim().split(/\s+/).join(" ");
  return joined === collapsed;
}

function buildSlots(cues: CaptionCue[]): Slot[] {
  const slots: Slot[] = [];
  for (let ci = 0; ci < cues.length; ci++) {
    const cue = cues[ci];
    if (isTimed(cue)) {
      for (const w of cue.words!) {
        slots.push({ cue: ci, text: w.text, start: w.start, end: w.end });
      }
    } else {
      const tokens = cue.text.split(/\s+/).filter((t) => t.length > 0);
      for (const t of tokens) {
        slots.push({ cue: ci, text: t });
      }
    }
  }
  return slots;
}

function applyEdit(slots: Slot[], edit: TokenEdit): Slot[] {
  const { at, count, put } = edit;
  const n = put.length;
  const result: Slot[] = [];

  for (let i = 0; i < at; i++) {
    result.push(slots[i]);
  }

  if (n <= count) {
    for (let k = 0; k < n; k++) {
      const slot = slots[at + k];
      const newSlot: Slot = { ...slot, text: put[k] };
      if (
        k === n - 1 &&
        slot.end !== undefined &&
        count > 0
      ) {
        const lastMatched = slots[at + count - 1];
        if (
          lastMatched.end !== undefined &&
          lastMatched.cue === slot.cue
        ) {
          newSlot.end = lastMatched.end;
        }
      }
      result.push(newSlot);
    }
  } else {
    for (let k = 0; k < count - 1; k++) {
      const slot = slots[at + k];
      result.push({ ...slot, text: put[k] });
    }
    const lastMatched = slots[at + count - 1];
    const extraCount = n - count + 1;
    if (lastMatched.start !== undefined && lastMatched.end !== undefined) {
      const span = lastMatched.end - lastMatched.start;
      const part = span / extraCount;
      for (let k = 0; k < extraCount; k++) {
        result.push({
          cue: lastMatched.cue,
          text: put[count - 1 + k],
          start: lastMatched.start + part * k,
          end: lastMatched.start + part * (k + 1),
        });
      }
    } else {
      for (let k = 0; k < extraCount; k++) {
        result.push({
          cue: lastMatched.cue,
          text: put[count - 1 + k],
        });
      }
    }
  }

  for (let i = at + count; i < slots.length; i++) {
    result.push(slots[i]);
  }

  return result;
}

export function spellCues(
  cues: CaptionCue[],
  fixes: WordFix[],
  opts?: SpellOptions
): { cues: CaptionCue[]; changed: number } {
  let slots = buildSlots(cues);
  let changed = 0;
  const touched = new Set<number>();

  for (const fix of fixes) {
    const slotTexts = slots.map((s) => s.text);
    const edits = findTokenEdits(slotTexts, fix, opts?.exact);
    for (let e = edits.length - 1; e >= 0; e--) {
      const edit = edits[e];
      for (let k = 0; k < edit.count; k++) {
        touched.add(slots[edit.at + k].cue);
      }
      slots = applyEdit(slots, edit);
      changed++;
    }
  }

  if (opts?.clock) {
    const slotTexts = slots.map((s) => s.text);
    const edits = clockEdits(slotTexts);
    for (let e = edits.length - 1; e >= 0; e--) {
      const edit = edits[e];
      for (let k = 0; k < edit.count; k++) {
        touched.add(slots[edit.at + k].cue);
      }
      slots = applyEdit(slots, edit);
      changed++;
    }
  }

  const slotsByCue = new Map<number, Slot[]>();
  for (const slot of slots) {
    const list = slotsByCue.get(slot.cue) || [];
    list.push(slot);
    slotsByCue.set(slot.cue, list);
  }

  const result: CaptionCue[] = [];

  for (let ci = 0; ci < cues.length; ci++) {
    const cue = cues[ci];
    if (!touched.has(ci)) {
      result.push(cue);
      continue;
    }

    const cueSlots = slotsByCue.get(ci) || [];

    if (cueSlots.length === 0) {
      if (result.length > 0) {
        const prev = result[result.length - 1];
        result[result.length - 1] = {
          ...prev,
          end: Math.max(prev.end, cue.end),
        };
      }
      continue;
    }

    const newText = cueSlots.map((s) => s.text).join(" ");
    const newCue: CaptionCue = { ...cue, text: newText };

    if (cue.words) {
      const timed = isTimed(cue);
      if (timed) {
        newCue.words = cueSlots.map((s) => ({
          text: s.text,
          start: s.start!,
          end: s.end!,
        }));
      } else {
        newCue.words = cue.words;
      }
    }

    if (cue.keyWord) {
      newCue.keyWord = keyWordAfterEdit(cue.text, newText, cue.keyWord);
    }

    result.push(newCue);
  }

  return { cues: result, changed };
}
