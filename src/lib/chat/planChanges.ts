import type { VideoProject } from "@/lib/models/project";
import { screenTexts } from "@/lib/chat/reelFacts";
import { isCleanTitle } from "@/lib/recap/clipTitles";
import type { Plan, PlannedChange } from "@/lib/chat/changeTypes";
import { overlaysInside } from "@/lib/chat/applyChanges";
import { findWords } from "@/lib/chat/findWords";
import { layoutClips } from "@/lib/models/timeline";
import { findPhraseRanges, fillerRanges, pauseRanges, mergeRanges, totalLength, type Range } from "@/lib/chat/transcriptCuts";
import { cutsPromise } from "@/lib/coach/promise";
import { promiseLine } from "@/lib/coach/promiseMatch";
import { planExtra } from "@/lib/chat/planExtra";
import { planMore } from "@/lib/chat/more";
import { guardPromise } from "@/lib/chat/promiseGuard";
import { settleTeaser } from "@/lib/chat/settleTeaser";
import { nearLaugh } from "@/lib/coach/nearLaugh";
import type { LaughSpan } from "@/lib/chat/reelRanges";
import { planKeepTime } from "@/lib/chat/keepTime";
import { planTrimToWords } from "@/lib/chat/trimToWords";
import { planCutPart } from "@/lib/chat/cutPart";
import { fixAcrossTwo, captionsNear } from "@/lib/chat/captionAcross";
import { allWords } from "@/lib/coach/editPiece";

const MAX_ENTRIES = 20;
const MIN_CUT_LEN = 0.1999;

function filterShortRanges(ranges: Range[]): Range[] {
  const merged = mergeRanges(ranges);
  return merged.filter((r) => r.to - r.from >= MIN_CUT_LEN);
}

function pieceLen(clip: { inPoint: number; outPoint: number; speed: number }): number {
  return (clip.outPoint - clip.inPoint) / clip.speed;
}

function fmtSec(n: number): string {
  return n.toFixed(1);
}

function parseTime(s: string): number | null {
  const m = /^(\d+):(\d{1,2})(?:\.(\d+))?$/.exec(s);
  if (!m) return null;
  const min = parseInt(m[1], 10);
  const sec = parseInt(m[2], 10);
  const frac = m[3] ? parseFloat("0." + m[3]) : 0;
  return min * 60 + sec + frac;
}

function toSec(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const t = parseTime(v);
    if (t !== null) return t;
    if (v.trim().length > 0) {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function fmtTime(s: number): string {
  const min = Math.floor(s / 60);
  const sec = s - min * 60;
  return `${min}:${sec.toFixed(1)}`;
}

function clock(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${m}:${sec.toFixed(2).padStart(5, "0")}`;
}

function planOnce(project: VideoProject, raw: unknown[], opts: { promise?: string; laughs?: LaughSpan[] | null; laughter?: { start: number; end: number }[] | null } = {}): Plan {
  const changes: PlannedChange[] = [];
  const refused: string[] = [];
  const removedIds = new Set<string>();
  const trimmedIds = new Set<string>();
  const simulatedCueTexts = new Map<string, string>();
  const entries = raw.slice(0, MAX_ENTRIES);

  const layouts = layoutClips(project.clips);
  const total = layouts.length ? Math.max(...layouts.map((l) => l.end)) : 0;
  const hasOpenWithLaugh = entries.some((e) => e && typeof e === "object" && (e as Record<string, unknown>).type === "open_with_laugh");
  const reserve = hasOpenWithLaugh ? 4.7 : 0;
  const must = opts.promise?.trim() ? promiseLine(project.cues, opts.promise) : null;
  
  let acceptedKeepLaughs = false;
  let acceptedFitLength = false;

  for (const entry of entries) {
    if (!entry || typeof entry !== "object") {
      refused.push("It suggested something that is not possible here yet.");
      continue;
    }
    const e = entry as Record<string, unknown>;
    let type = e.type;

    if (type === "set_text" && screenTexts(project).length === 0 && typeof e.words === "string") {
      type = "add_title";
    }

    if (type === "keep_laughs" || type === "fit_length" || type === "open_with_laugh" || type === "zoom_laugh" || type === "caption_size") {
      if (type === "keep_laughs" && acceptedFitLength) {
        refused.push("I can keep the biggest laughs or cut to a length, not both at once.");
        continue;
      }
      if (type === "fit_length" && acceptedKeepLaughs) {
        refused.push("I can keep the biggest laughs or cut to a length, not both at once.");
        continue;
      }

      const ctx = {
        total,
        laughs: opts.laughs ?? null,
        cues: project.cues,
        must,
        sizeScale: project.subtitleStyle.sizeScale,
        reserve,
      };
      const res = planExtra(e, ctx);
      if (res) {
        if ("change" in res) {
          changes.push(res.change);
          if (type === "keep_laughs") acceptedKeepLaughs = true;
          if (type === "fit_length") acceptedFitLength = true;
        } else if ("refused" in res) {
          refused.push(res.refused);
        }
      }
      continue;
    }

    if (type === "remove_piece") {
      const piece = e.piece;
      if (typeof piece !== "number" || !Number.isInteger(piece) || piece < 1 || piece > project.clips.length) {
        refused.push("No such piece.");
        continue;
      }
      const clip = project.clips[piece - 1];
      if (removedIds.has(clip.id)) {
        refused.push("That piece is already being removed.");
        continue;
      }
      if (removedIds.size + 1 >= project.clips.length) {
        refused.push("That would remove every piece.");
        continue;
      }
      removedIds.add(clip.id);
      const len = pieceLen(clip);
      const inside = overlaysInside(project, clip.id);
      const textWords = inside
        .filter((o) => o.kind === "text" && o.text.trim().length > 0)
        .map((o) => `"${o.text.replace(/\n/g, " ")}"`);
      
      let summary = `Remove piece ${piece} "${clip.name}" (${fmtSec(len)} s)`;
      if (textWords.length > 0) {
        summary += ` and its words on screen: ${textWords.join(", ")}`;
      }

      changes.push({
        type: "remove_piece",
        summary,
        clipId: clip.id,
      });
    } else if (type === "move_piece") {
      const piece = e.piece;
      const to = e.to;
      if (typeof piece !== "number" || !Number.isInteger(piece) || piece < 1 || piece > project.clips.length) {
        refused.push("Piece number out of range.");
        continue;
      }
      if (typeof to !== "number" || !Number.isInteger(to) || to < 1 || to > project.clips.length) {
        refused.push("Target place out of range.");
        continue;
      }
      if (to === piece) {
        refused.push("The piece is already there.");
        continue;
      }
      const clip = project.clips[piece - 1];
      if (removedIds.has(clip.id)) {
        refused.push("That piece is being removed.");
        continue;
      }
      changes.push({
        type: "move_piece",
        summary: `Move "${clip.name}" from place ${piece} to place ${to}`,
        clipId: clip.id,
        to,
      });
    } else if (type === "trim_piece") {
      const piece = e.piece;
      if (typeof piece !== "number" || !Number.isInteger(piece) || piece < 1 || piece > project.clips.length) {
        refused.push("No such piece.");
        continue;
      }
      const clip = project.clips[piece - 1];
      if (trimmedIds.has(clip.id)) {
        refused.push("That piece is already being trimmed.");
        continue;
      }
      const start = e.start === undefined ? 0 : e.start;
      const end = e.end === undefined ? 0 : e.end;
      if (typeof start !== "number" || typeof end !== "number" || start < 0 || end < 0) {
        refused.push("Trim amounts must be non-negative numbers.");
        continue;
      }
      if (start === 0 && end === 0) {
        refused.push("Nothing to trim.");
        continue;
      }
      const len = pieceLen(clip);
      if (len - start - end < 0.5) {
        refused.push("Too little of the piece would remain.");
        continue;
      }
      trimmedIds.add(clip.id);
      const parts: string[] = [];
      if (start > 0) parts.push(`${fmtSec(start)} s off the start`);
      if (end > 0) parts.push(`${fmtSec(end)} s off the end`);
      changes.push({
        type: "trim_piece",
        summary: `Shorten "${clip.name}": ${parts.join(" and ")}`,
        clipId: clip.id,
        start,
        end,
      });
    } else if (type === "set_text") {
      const textRef = e.text;
      const words = e.words;
      if (typeof textRef !== "string" || !/^T\d+$/.test(textRef)) {
        refused.push("Unknown text reference.");
        continue;
      }
      const idx = parseInt(textRef.slice(1), 10) - 1;
      const texts = screenTexts(project);
      if (idx < 0 || idx >= texts.length) {
        refused.push("Unknown text reference.");
        continue;
      }
      if (typeof words !== "string") {
        refused.push("Words must be a string.");
        continue;
      }
      const trimmed = words.trim();
      if (trimmed.length === 0 || trimmed.length > 120) {
        refused.push("Words are empty or too long.");
        continue;
      }
      if (!isCleanTitle(trimmed)) {
        refused.push("Words are not clean.");
        continue;
      }
      const overlay = texts[idx];
      changes.push({
        type: "set_text",
        summary: `Words on screen: "${overlay.text}" becomes "${trimmed}"`,
        overlayId: overlay.id,
        words: trimmed,
      });
    } else if (type === "music_volume") {
      const percent = e.percent;
      if (!project.music) {
        refused.push("No music.");
        continue;
      }
      if (typeof percent !== "number" || percent < 0 || percent > 100) {
        refused.push("Volume must be a number from 0 to 100.");
        continue;
      }
      const current = Math.round(project.music.volume * 100);
      changes.push({
        type: "music_volume",
        summary: `Music volume ${current}% to ${percent}%`,
        percent,
      });
    } else if (type === "voice_loud") {
      const withSound = project.clips.filter((c) => c.hasAudio);
      if (withSound.length === 0) {
        refused.push("No clip has sound.");
        continue;
      }
      if (withSound.every((c) => c.audioFx === "loud")) {
        refused.push("The sound is already set to Loud on every clip.");
        continue;
      }
      if (changes.some((c) => c.type === "voice_loud")) {
        continue;
      }
      const n = withSound.length;
      changes.push({
        type: "voice_loud",
        summary: `Louder, even sound: the Loud setting on ${n} clip${n === 1 ? "" : "s"}`,
      });
    } else if (type === "fix_caption") {
      const at = e.at;
      const from = e.from;
      const to = e.to;
      if (typeof at !== "string" || typeof from !== "string" || typeof to !== "string") {
        refused.push("Bad caption fields.");
        continue;
      }
      const atSec = parseTime(at);
      if (atSec === null) {
        refused.push("Bad time format.");
        continue;
      }
      const trimmedTo = to.trim();
      if (trimmedTo.length === 0 || trimmedTo.length > 120) {
        refused.push("Replacement text is empty or too long.");
        continue;
      }
      if (isCleanTitle(from) && !isCleanTitle(trimmedTo)) {
        refused.push("Replacement text is not clean.");
        continue;
      }
      if (from.trim().length === 0) {
        refused.push("Search text is empty.");
        continue;
      }
      const candidates = project.cues.filter((c) => {
        const simulatedText = simulatedCueTexts.get(c.id) ?? c.text;
        return findWords(simulatedText, from) !== -1;
      });
      if (candidates.length === 0) {
        const texts = project.cues.map((c) => ({ id: c.id, start: c.start, text: simulatedCueTexts.get(c.id) ?? c.text }));
        const across = fixAcrossTwo(texts, from, trimmedTo, atSec);
        if (across) {
          for (const fix of across) {
            const before = simulatedCueTexts.get(fix.cueId) ?? project.cues.find((c) => c.id === fix.cueId)?.text ?? "";
            const at2 = findWords(before, fix.from);
            if (at2 !== -1) {
              simulatedCueTexts.set(fix.cueId, before.slice(0, at2) + fix.to + before.slice(at2 + fix.from.length));
            }
            changes.push({
              type: "fix_caption",
              summary: `Caption at ${at}: "${fix.from}" becomes "${fix.to}"`,
              cueId: fix.cueId,
              from: fix.from,
              to: fix.to,
            });
          }
          continue;
        }
        const near = captionsNear(texts, atSec);
        refused.push(
          near
            ? `No caption says "${from.trim()}". Around ${at} the captions say: ${near}.`
            : "No matching caption found.",
        );
        continue;
      }
      let best = candidates[0];
      let bestDist = Math.abs(best.start - atSec);
      for (let i = 1; i < candidates.length; i++) {
        const d = Math.abs(candidates[i].start - atSec);
        if (d < bestDist) {
          best = candidates[i];
          bestDist = d;
        }
      }
      if (bestDist > 15) {
        refused.push("No matching caption near that time.");
        continue;
      }
      const currentText = simulatedCueTexts.get(best.id) ?? best.text;
      const idx = findWords(currentText, from);
      if (idx !== -1) {
        const newText = currentText.slice(0, idx) + trimmedTo + currentText.slice(idx + from.length);
        simulatedCueTexts.set(best.id, newText);
      }
      changes.push({
        type: "fix_caption",
        summary: `Caption at ${at}: "${from}" becomes "${trimmedTo}"`,
        cueId: best.id,
        from,
        to: trimmedTo,
      });
    } else if (type === "add_title") {
      const words = e.words;
      if (typeof words !== "string") {
        refused.push("Words must be a string.");
        continue;
      }
      const trimmed = words.trim();
      if (trimmed.length === 0 || trimmed.length > 60) {
        refused.push("Words are empty or too long.");
        continue;
      }
      if (!isCleanTitle(trimmed)) {
        refused.push("Words are not clean.");
        continue;
      }
      changes.push({
        type: "add_title",
        words: trimmed,
        summary: `Put the words "${trimmed}" on screen for the first 5 seconds`,
      });
    } else if (type === "cut_start") {
      const seconds = e.seconds;
      if (typeof seconds !== "number" || !Number.isFinite(seconds)) {
        refused.push("Cut length must be between 0.2 and 60 seconds.");
        continue;
      }
      const rounded = Math.round(seconds * 10) / 10;
      if (rounded < 0.2 || rounded > 60) {
        refused.push("Cut length must be between 0.2 and 60 seconds.");
        continue;
      }
      const layouts = layoutClips(project.clips);
      const total = layouts.length ? Math.max(...layouts.map((l) => l.end)) : 0;
      if (rounded > total - 1) {
        refused.push("That would cut almost the whole video.");
        continue;
      }
      if (opts.promise && opts.promise.trim().length > 0) {
        const line = promiseLine(project.cues, opts.promise);
        if (line && cutsPromise(rounded, line)) {
          refused.push(`That would cut the line your reel is about (said at ${fmtTime(line.start)}). Change the promise card first if you want that.`);
          continue;
        }
      }
      const baseSummary = `Cut the first ${rounded} second${rounded === 1 ? "" : "s"}. Everything after it moves earlier`;
      const summary = project.music ? `${baseSummary}; music does not move with the cut` : baseSummary;
      changes.push({
        type: "cut_start",
        seconds: rounded,
        summary,
      });
    } else if (type === "make_captions") {
      if (project.cues.length > 0) {
        refused.push("This video already has captions.");
        continue;
      }
      changes.push({
        type: "make_captions",
        summary: "Make captions from what is said in the video (takes a minute or two)",
      });
    } else if (type === "cut_words") {
      if (project.cues.length === 0) {
        refused.push("There are no captions to search yet.");
        continue;
      }
      const words = e.words;
      if (typeof words !== "string") {
        refused.push("Words must be a string.");
        continue;
      }
      const trimmedWords = words.trim();
      if (trimmedWords.length === 0 || trimmedWords.length > 200) {
        refused.push("Words are empty or too long.");
        continue;
      }
      const matches = findPhraseRanges(project, trimmedWords);
      if (matches.length === 0) {
        refused.push(`I could not find "${trimmedWords}" in the captions.`);
        continue;
      }
      let match: Range;
      if (matches.length > 1) {
        const at = e.at;
        if (typeof at === "string") {
          const atSec = parseTime(at);
          if (atSec !== null) {
            let best = matches[0];
            let bestDist = Math.abs(best.from - atSec);
            for (let i = 1; i < matches.length; i++) {
              const d = Math.abs(matches[i].from - atSec);
              if (d < bestDist) {
                best = matches[i];
                bestDist = d;
              }
            }
            match = best;
          } else {
            refused.push(`"${trimmedWords}" is said ${matches.length} times. Say where, for example at 0:34.`);
            continue;
          }
        } else {
          refused.push(`"${trimmedWords}" is said ${matches.length} times. Say where, for example at 0:34.`);
          continue;
        }
      } else {
        match = matches[0];
      }
      const filtered = filterShortRanges([match]);
      if (filtered.length === 0) {
        refused.push("Those cuts are too short to make (under 0.2 seconds each).");
        continue;
      }
      if (must && Math.min(match.to, must.end) - Math.max(match.from, must.start) > 0.05) {
        refused.push(`That would cut the line your reel is about (said from ${fmtTime(must.start)} to ${fmtTime(must.end)}). Change the promise card first if you want that.`);
        continue;
      }
      const len = filtered[0].to - filtered[0].from;
      const fromStr = fmtTime(filtered[0].from);
      changes.push({
        type: "cut_words",
        ranges: filtered,
        summary: `Cut "${trimmedWords}" (${fromStr}, ${len.toFixed(1)} s)`,
      });
    } else if (type === "cut_time") {
      let from = toSec(e.from);
      let to = toSec(e.to);
      if (from === null || to === null) {
        refused.push("Give the cut as two times, for example from 0:52.2 to 0:52.8.");
        continue;
      }
      from = Math.round(from * 100) / 100;
      to = Math.round(to * 100) / 100;
      if (from < 0) from = 0;
      if (to <= from) {
        refused.push("The end of the cut must be after its start.");
        continue;
      }
      const total = layouts.length ? Math.max(...layouts.map((l) => l.end)) : 0;
      if (from >= total) {
        refused.push(`That is after the end of the video (${clock(total)}).`);
        continue;
      }
      if (to > total) to = total;
      const filtered = filterShortRanges([{ from, to }]);
      if (filtered.length === 0) {
        refused.push("Those cuts are too short to make (under 0.2 seconds each).");
        continue;
      }
      if (must && Math.min(to, must.end) - Math.max(from, must.start) > 0.05) {
        let msg = `That would cut the line your reel is about (said from ${fmtTime(must.start)} to ${fmtTime(must.end)}). Change the promise card first if you want that.`;
        if (from < must.end && to - must.end >= 0.2) {
          msg += ` You can cut what comes after it instead: ${fmtTime(must.end)} to ${fmtTime(to)}.`;
        }
        refused.push(msg);
        continue;
      }
      const len = filtered[0].to - filtered[0].from;
      const baseSummary = `Cut ${clock(from)} to ${clock(to)} (${len.toFixed(1)} s). Everything after it moves earlier`;
      const summary = project.music ? `${baseSummary}; music does not move with the cut` : baseSummary;
      changes.push({
        type: "cut_words",
        ranges: filtered,
        summary,
      });
    } else if (type === "keep_time") {
      const total = layouts.length ? Math.max(...layouts.map((l) => l.end)) : 0;
      const res = planKeepTime(e, { total, must, hasMusic: !!project.music, toSec, clock, words: allWords(project.cues) });
      if ("refused" in res) {
        refused.push(res.refused);
        continue;
      }
      changes.push(res.change);
    } else if (type === "cut_part") {
      const part = planCutPart(e, { project, must: must ? { start: must.start, end: must.end } : null, toSec, clock });
      refused.push(...part.refused);
      changes.push(...part.changes);
    } else if (type === "trim_to_words") {
      const trimmed = planTrimToWords(e, { project, must: must ? { start: must.start, end: must.end } : null, toSec, clock });
      refused.push(...trimmed.refused);
      changes.push(...trimmed.changes);
    } else if (type === "cut_fillers") {
      if (project.cues.length === 0) {
        refused.push("There are no captions to search yet.");
        continue;
      }
      const rawRanges = fillerRanges(project);
      if (rawRanges.length === 0) {
        refused.push("I found no ums or uhs in the captions.");
        continue;
      }
      const ranges = filterShortRanges(rawRanges);
      if (ranges.length === 0) {
        refused.push("Those cuts are too short to make (under 0.2 seconds each).");
        continue;
      }
      const n = ranges.length;
      const total = totalLength(ranges);
      changes.push({
        type: "cut_fillers",
        ranges,
        summary: `Cut ${n} um${n === 1 ? "" : "s"} and uh${n === 1 ? "" : "s"} (${total.toFixed(1)} s in total)`,
      });
    } else if (type === "tighten_pauses") {
      if (project.cues.length === 0) {
        refused.push("There are no captions to search yet.");
        continue;
      }
      let longerThan = 0.8;
      if (e.longerThan !== undefined) {
        if (typeof e.longerThan !== "number" || !Number.isFinite(e.longerThan)) {
          refused.push("longerThan must be a number.");
          continue;
        }
        longerThan = Math.min(3, Math.max(0.5, e.longerThan));
      }
      const rawRanges = pauseRanges(project, longerThan);
      if (rawRanges.length === 0) {
        refused.push("I found no long pauses.");
        continue;
      }
      const keptRanges: Range[] = [];
      let droppedCount = 0;
      for (const range of rawRanges) {
        if (nearLaugh(range.from, range.to, opts.laughter)) {
          droppedCount++;
        } else {
          keptRanges.push(range);
        }
      }
      if (keptRanges.length === 0) {
        refused.push("Every long pause there has people laughing, so I left them.");
        continue;
      }
      const ranges = filterShortRanges(keptRanges);
      if (ranges.length === 0) {
        refused.push("Those cuts are too short to make (under 0.2 seconds each).");
        continue;
      }
      const n = ranges.length;
      const total = totalLength(ranges);
      let summary = `Shorten ${n} long pause${n === 1 ? "" : "s"} (saves ${total.toFixed(1)} s`;
      if (droppedCount > 0) {
        summary += `, left ${droppedCount} where people are laughing`;
      }
      summary += ")";
      changes.push({
        type: "tighten_pauses",
        ranges,
        summary,
      });
    } else {
      const more = planMore(project, e);
      if (more && "change" in more) {
        changes.push(more.change);
      } else {
        refused.push(more && "refused" in more ? more.refused : "It suggested something that is not possible here yet.");
      }
    }
  }

  if (changes.some((c) => c.type === "make_captions")) {
    const kept = changes.filter((c) => c.type === "make_captions");
    if (kept.length < changes.length) {
      refused.push("Other changes wait until the captions are ready. Ask again then.");
    }
    changes.length = 0;
    changes.push(...kept);
  }

  const timeCutTypes = new Set(["cut_words", "cut_fillers", "tighten_pauses", "keep_laughs", "fit_length", "open_with_laugh", "zoom_laugh"]);
  const hasTimeCuts = changes.some((c) => timeCutTypes.has(c.type));
  const hasPieceChanges = changes.some((c) => c.type === "remove_piece" || c.type === "move_piece" || c.type === "trim_piece");
  if (hasTimeCuts && hasPieceChanges) {
    const kept = changes.filter((c) => c.type !== "remove_piece" && c.type !== "move_piece" && c.type !== "trim_piece");
    if (kept.length < changes.length) {
      refused.push("Piece changes wait: they would move the words that are being cut. Ask again after the cuts.");
    }
    changes.length = 0;
    changes.push(...kept);
  }

  const cutTypes = new Set(["cut_words", "cut_fillers", "tighten_pauses", "cut_start"]);
  const hasTimeCutsForLength = changes.some((c) => cutTypes.has(c.type));
  if (hasTimeCutsForLength) {
    const allRanges: Range[] = [];
    for (const c of changes) {
      if (c.type === "cut_words" || c.type === "cut_fillers" || c.type === "tighten_pauses") {
        allRanges.push(...c.ranges);
      } else if (c.type === "cut_start") {
        allRanges.push({ from: 0, to: c.seconds });
      }
    }
    const merged = mergeRanges(allRanges);
    const totalCut = totalLength(merged);
    const layouts = layoutClips(project.clips);
    const videoLength = layouts.length ? Math.max(...layouts.map((l) => l.end)) : 0;
    if (videoLength > 0 && totalCut > 0.7 * videoLength) {
      const kept = changes.filter((c) => !cutTypes.has(c.type));
      if (kept.length < changes.length) {
        refused.push("That would cut most of the video.");
      }
      changes.length = 0;
      changes.push(...kept);
    }
  }

  const guarded = guardPromise(changes, layouts.map((l) => ({ id: l.clip.id, start: l.start, end: l.end })), must);
  const settled = settleTeaser(guarded.changes, opts.laughs ?? []);
  return { changes: settled.changes, refused: [...refused, ...guarded.refused, ...settled.refused] };
}

export function planChanges(project: VideoProject, raw: unknown[], opts: { promise?: string; laughs?: LaughSpan[] | null; laughter?: { start: number; end: number }[] | null } = {}): Plan {
  const first = planOnce(project, raw, opts);

  const hasFitLength = raw.some((e) => e && typeof e === "object" && (e as Record<string, unknown>).type === "fit_length");
  const hasOpenWithLaugh = raw.some((e) => e && typeof e === "object" && (e as Record<string, unknown>).type === "open_with_laugh");
  const firstHasOpenWithLaugh = first.changes.some((c) => c.type === "open_with_laugh");

  if (hasFitLength && hasOpenWithLaugh && !firstHasOpenWithLaugh) {
    const rawWithoutLaugh = raw.filter((e) => !(e && typeof e === "object" && (e as Record<string, unknown>).type === "open_with_laugh"));
    const second = planOnce(project, rawWithoutLaugh, opts);
    const secondRefusedSet = new Set(second.refused);
    const extraRefused = first.refused.filter((r) => !secondRefusedSet.has(r));
    const filteredExtraRefused = extraRefused.filter((r) => r !== "Your promise line alone is longer than that.");
    return { changes: second.changes, refused: [...second.refused, ...filteredExtraRefused] };
  }

  return first;
}

export function videoPrint(project: VideoProject): string {
  return JSON.stringify({
    clips: project.clips.map((c) => [c.id, c.inPoint, c.outPoint, c.speed, c.audioFx ?? "none", c.transition.type, c.volume, c.zoom, c.pan.x, c.pan.y, c.reframe ? 1 : 0]),
    uppers: project.uppers?.length ? project.uppers.map((u) => [u.clip.id, u.start, u.clip.inPoint, u.clip.outPoint]) : undefined,
    overlays: project.overlays.map((o) => JSON.stringify(o)),
    cues: project.cues.map((c) => [c.id, c.text, c.start, c.end]),
    music: project.music
      ? [project.music.assetId, project.music.volume, project.music.fadeIn, project.music.fadeOut, project.music.duck ?? false, project.music.startOffset, project.music.endTrim ?? 0]
      : null,
    style: project.subtitleStyle,
    format: project.formatId,
    shown: [project.captions.showTranslated, project.captions.targetLanguage],
  });
}
