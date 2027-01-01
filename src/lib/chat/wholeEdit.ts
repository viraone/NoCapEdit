import type { VideoProject } from "@/lib/models/project";
import { settleKeepTime } from "@/lib/chat/oneClock";
import { settleMends } from "@/lib/chat/mendSettle";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import { planChanges } from "@/lib/chat/planChanges";
import type { LaughSpan } from "@/lib/chat/reelRanges";
import type { BestPart } from "@/lib/chat/chatBridge";
import { guardOutbound } from "@/lib/chat/outboundGuard";
import { applyPointerToRaw, type PointedTarget } from "@/lib/chat/pointer";
import { keepListFromAsk } from "@/lib/chat/keepListAsk";
import { layoutClips } from "@/lib/models/timeline";
import { isTikTok } from "@/lib/coach/audience";
import { LANGUAGES } from "@/lib/speech/languages";
import { rawsForChanges } from "@/lib/chat/stepRaws";
import { withProducerWords } from "@/lib/chat/producerQuotes";
import { fixFromAsk } from "@/lib/chat/askFixes";
import { fixFromQuotes } from "@/lib/chat/askQuotes";
import { fixNudges } from "@/lib/chat/askNudges";
import { fillFromClipList } from "@/lib/chat/clipFill";
import { contractionVariants } from "@/lib/chat/trimToWords";
import { findPhraseRanges } from "@/lib/chat/transcriptCuts";
import type { LengthClash } from "@/lib/chat/lengthClash";
import { askedLengthOf, keptAfter, lengthClash } from "@/lib/chat/lengthClash";
import { spellingSummary } from "@/lib/chat/areas/captionsArea";

export const NEEDS_WORDS_TYPES: ReadonlySet<string> = new Set([
  "fit_length",
  "cut_words",
  "cut_fillers",
  "tighten_pauses",
  "fix_caption",
  "fix_overlaps",
  "delete_caption",
  "regroup_captions",
  "translate_captions",
  "keep_laughs",
  "trim_to_words",
  "cut_part",
  "respell",
  "fix_spelling",
]);

export const NEEDS_MUSIC_TYPES: ReadonlySet<string> = new Set([
  "music_volume",
  "music_fade",
  "music_duck",
  "music_start",
]);

export type PlanStep =
  | { kind: "change"; summary: string; change: PlannedChange; raw: Record<string, unknown> }
  | { kind: "deferred"; type: string; summary: string; raw: Record<string, unknown> }
  | { kind: "coach_pick"; summary: string; pick: BestPart; raw: Record<string, unknown> };

export interface WholeEditOpts {
  askText?: string;
  spoken?: boolean;
  pointer?: PointedTarget | null;
  promise?: string;
  laughs?: LaughSpan[] | null;
  laughter?: { start: number; end: number }[] | null;
  coachPick?: BestPart | null;
}

export interface WholeEditPlan {
  steps: PlanStep[];
  changes: PlannedChange[];
  refused: string[];
  needsCaptionsFirst: boolean;
  lengthClash?: LengthClash;
}

function buildKeepList(
  pointed: unknown[],
  fromAsk: { type: "keep_parts"; parts: string[]; leave_out: string[]; asked_length?: number },
): unknown[] {
  const filtered = pointed.filter(
    (item) =>
      !(item && typeof item === "object" && (item as Record<string, unknown>).type === "keep_time"),
  );
  const hasKeepParts = filtered.some(
    (item) =>
      item && typeof item === "object" && (item as Record<string, unknown>).type === "keep_parts",
  );
  if (hasKeepParts) {
    return filtered;
  }
  return [fromAsk, ...filtered];
}

function coachPickSummary(pick: BestPart): string {
  const secs = Math.round(
    pick.pieces.reduce((sum, p) => sum + Math.max(0, p.end - p.start), 0),
  );
  return `Use the TikTok coach's short video (${pick.pieces.length} piece${pick.pieces.length === 1 ? "" : "s"}, about ${secs} s)`;
}

function validateDeferredWordStep(
  e: Record<string, unknown>,
  total: number,
): { summary: string } | { refused: string } {
  const type = String(e.type);
  if (type === "fit_length") {
    const seconds = e.seconds;
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 5 || seconds > 180) {
      return { refused: "A length must be between 5 and 180 seconds." };
    }
    if (total <= seconds) {
      return { refused: `Your video is already ${seconds} seconds or shorter.` };
    }
    return { summary: `Cut to the best ${seconds} seconds` };
  }
  if (type === "cut_fillers") {
    return { summary: "Cut ums and uhs" };
  }
  if (type === "tighten_pauses") {
    if (e.longerThan !== undefined && (typeof e.longerThan !== "number" || !Number.isFinite(e.longerThan))) {
      return { refused: "longerThan must be a number." };
    }
    return { summary: "Shorten long pauses" };
  }
  if (type === "cut_words") {
    if (typeof e.words !== "string" || e.words.trim().length < 1 || e.words.trim().length > 200) {
      return { refused: "Words are empty or too long." };
    }
    return { summary: `Cut "${e.words.trim()}"` };
  }
  if (type === "fix_caption") {
    if (typeof e.at !== "string" || typeof e.from !== "string" || typeof e.to !== "string") {
      return { refused: "Bad caption fields." };
    }
    return { summary: `Fix caption "${e.from}" to "${e.to}"` };
  }
  if (type === "fix_overlaps") {
    return { summary: "Fix overlapping captions" };
  }
  if (type === "delete_caption") {
    return { summary: "Delete caption" };
  }
  if (type === "regroup_captions") {
    const w = e.words;
    if (typeof w !== "number" || !Number.isInteger(w) || w < 1 || w > 8) {
      return { refused: "Captions can have 1 to 8 words each." };
    }
    return { summary: `Captions of ${w} word${w === 1 ? "" : "s"}` };
  }
  if (type === "translate_captions") {
    if (typeof e.to !== "string") {
      return { refused: "That language is not available." };
    }
    const target = e.to.trim().toLowerCase();
    const lang = LANGUAGES.find(
      (l) => l.code.toLowerCase() === target || l.name.toLowerCase() === target,
    );
    if (!lang) {
      return { refused: "That language is not available." };
    }
    return { summary: `Translate the captions to ${lang.name}` };
  }
  if (type === "keep_laughs") {
    return { summary: "Keep only the biggest laughs" };
  }
  if (type === "cut_part") {
    const first = typeof e.start_on === "string" ? e.start_on.trim() : "";
    const last = typeof e.end_after === "string" ? e.end_after.trim() : "";
    if (first.length === 0 || last.length === 0) {
      return { refused: "Say the first and the last words of the part to cut." };
    }
    const about = typeof e.about === "string" ? e.about.trim().slice(0, 60).trim() : "";
    return { summary: about.length > 0 ? `Cut the part about ${about}` : `Cut from "${first}" to "${last}"` };
  }
  if (type === "trim_to_words") {
    const startOn = typeof e.start_on === "string" ? e.start_on.trim() : "";
    const endAfter = typeof e.end_after === "string" ? e.end_after.trim() : "";
    if (startOn.length === 0 && endAfter.length === 0) {
      return { refused: "Say the words the clip should start on or end after." };
    }
    const parts: string[] = [];
    if (startOn.length > 0) parts.push(`Start the clip on "${startOn}"`);
    if (endAfter.length > 0) parts.push(`${parts.length > 0 ? "end it" : "End the clip"} after "${endAfter}"`);
    return { summary: parts.join(" and ") };
  }
  if (type === "respell" || type === "fix_spelling") {
    const from = e.from;
    const to = e.to;
    if (typeof from !== "string" || typeof to !== "string" || from.trim().length === 0 || to.trim().length === 0) {
      return { refused: "Say the wrong spelling and the right one." };
    }
    return { summary: spellingSummary(from.trim(), to.trim(), e.remember === true) };
  }
  return { refused: "It suggested something that is not possible here yet." };
}

function validateDeferredMusicStep(e: Record<string, unknown>): { summary: string } | { refused: string } {
  const type = String(e.type);
  if (type === "music_volume") {
    const v = e.percent ?? e.volume;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 100) {
      return { refused: "Volume must be a number from 0 to 100." };
    }
    return { summary: `Music volume ${Math.round(v)}%` };
  }
  if (type === "music_fade") {
    const inVal = e.in;
    const outVal = e.out;
    if (inVal === undefined && outVal === undefined) {
      return { refused: "It suggested something that is not possible here yet." };
    }
    if (inVal !== undefined && (typeof inVal !== "number" || !Number.isFinite(inVal) || inVal < 0 || inVal > 10)) {
      return { refused: "A music fade can be from 0 to 10 seconds." };
    }
    if (outVal !== undefined && (typeof outVal !== "number" || !Number.isFinite(outVal) || outVal < 0 || outVal > 10)) {
      return { refused: "A music fade can be from 0 to 10 seconds." };
    }
    const fades = [inVal ? `in over the first ${inVal} s` : "", outVal ? `out over the last ${outVal} s` : ""].filter(Boolean);
    return { summary: fades.length ? `Fade the music ${fades.join(" and ")}` : "Fade the music" };
  }
  if (type === "music_duck") {
    if (typeof e.on !== "boolean") {
      return { refused: "It suggested something that is not possible here yet." };
    }
    return { summary: e.on ? "Duck the music under speech" : "Stop ducking the music" };
  }
  if (type === "music_start") {
    const s = e.seconds;
    if (typeof s !== "number" || !Number.isFinite(s) || s < 0) {
      return { refused: "That is past the end of the song." };
    }
    return { summary: `Start the music at ${s}s` };
  }
  return { refused: "It suggested something that is not possible here yet." };
}

export function planWholeEdit(
  project: VideoProject,
  raw: unknown[],
  opts: WholeEditOpts = {},
): WholeEditPlan {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { steps: [], changes: [], refused: [], needsCaptionsFirst: false };
  }

  const inCaptions = (phrase: string): boolean =>
    [phrase, ...contractionVariants(phrase)].some((v) => findPhraseRanges(project, v).length > 0);
  const rangesOf = (phrase: string) =>
    [phrase, ...contractionVariants(phrase)].flatMap((v) => findPhraseRanges(project, v));
  // The model's words and the producer's quoted words said at the same place in the video.
  const overlapInVideo = (a: string, b: string): boolean =>
    rangesOf(a).some((ra) => rangesOf(b).some((rb) => ra.from < rb.to && rb.from < ra.to));
  const videoLen = layoutClips(project.clips).reduce((m, l) => Math.max(m, l.end), 0);
  const entries = fixNudges(fixFromQuotes(fixFromAsk(fillFromClipList(withProducerWords(raw, opts.askText ?? "", inCaptions, overlapInVideo), opts.askText ?? "", videoLen), opts.askText ?? ""), opts.askText ?? ""), opts.askText ?? "", layoutClips(project.clips));

  const guarded = guardOutbound(entries, opts.askText ?? "", { spoken: opts.spoken });
  const allowed = guarded.allowed;
  const refused = [...guarded.refused];

  if (allowed.length === 0) {
    return { steps: [], changes: [], refused, needsCaptionsFirst: false };
  }

  const pointed = applyPointerToRaw(allowed, opts.pointer ?? null);
  const fromAsk = keepListFromAsk(opts.askText ?? "");
  const withKeepList = fromAsk ? buildKeepList(pointed, fromAsk) : pointed;
  const settledKeep = settleKeepTime(withKeepList);
  const resolved = settledKeep.raw;
  refused.push(...settledKeep.refused);

  const layouts = layoutClips(project.clips);
  const total = layouts.length ? Math.max(...layouts.map((l) => l.end)) : 0;
  const usablePick =
    isTikTok(project) && opts.coachPick && opts.coachPick.pieces.length > 0
      ? opts.coachPick
      : null;

  const willAddMusic =
    !project.music &&
    resolved.some(
      (e) => e && typeof e === "object" && (e as Record<string, unknown>).type === "add_music",
    );

  const steps: PlanStep[] = [];
  let needsCaptionsFirst = false;

  if (project.cues.length === 0) {
    const explicitMakeCaptions = resolved.some(
      (e) => e && typeof e === "object" && (e as Record<string, unknown>).type === "make_captions",
    );
    let coachPickAdded = false;
    let makeCaptionsSkipped = false;

    for (const item of resolved) {
      if (!item || typeof item !== "object") {
        refused.push("It suggested something that is not possible here yet.");
        continue;
      }
      const e = item as Record<string, unknown>;
      const type = String(e.type);

      if (type === "make_captions") {
        if (!makeCaptionsSkipped) {
          makeCaptionsSkipped = true;
        }
        continue;
      }

      if (type === "fit_length" && usablePick) {
        if (!coachPickAdded) {
          coachPickAdded = true;
          steps.push({
            kind: "coach_pick",
            summary: coachPickSummary(usablePick),
            pick: usablePick,
            raw: e,
          });
        }
        continue;
      }

      if (NEEDS_WORDS_TYPES.has(type)) {
        const result = validateDeferredWordStep(e, total);
        if ("refused" in result) {
          refused.push(result.refused);
        } else {
          steps.push({ kind: "deferred", type, summary: result.summary, raw: e });
        }
        continue;
      }

      if (willAddMusic && NEEDS_MUSIC_TYPES.has(type)) {
        const result = validateDeferredMusicStep(e);
        if ("refused" in result) {
          refused.push(result.refused);
        } else {
          steps.push({ kind: "deferred", type, summary: result.summary, raw: e });
        }
        continue;
      }

      const plan = planChanges(project, [e], {
        promise: opts.promise,
        laughs: opts.laughs,
        laughter: opts.laughter,
      });
      for (const c of plan.changes) {
        steps.push({ kind: "change", summary: c.summary, change: c, raw: e });
      }
      for (const r of plan.refused) {
        refused.push(r);
      }
    }

    const hasDeferredWordStep = steps.some(
      (s) => s.kind === "deferred" && NEEDS_WORDS_TYPES.has(s.type),
    );

    const hasKeepPartsChange = steps.some(
      (s) => s.kind === "change" && s.change.type === "keep_parts",
    );

    const hasQuotedKeep = steps.some(
      (s) =>
        s.kind === "change" &&
        s.raw.type === "keep_time" &&
        Array.isArray(s.raw.keep) &&
        (s.raw.keep as unknown[]).some(
          (k) => !!(k as { quote?: unknown } | null)?.quote,
        ),
    );

    if (explicitMakeCaptions || hasDeferredWordStep || hasKeepPartsChange || hasQuotedKeep) {
      const mcPlan = planChanges(project, [{ type: "make_captions" }]);
      const mc = mcPlan.changes[0];
      if (mc) {
        steps.unshift({
          kind: "change",
          summary: mc.summary,
          change: mc,
          raw: { type: "make_captions" },
        });
      }
      needsCaptionsFirst = steps.length > 1;
    }
  } else {
    const normalEntries: unknown[] = [];
    const deferredMusicSteps: PlanStep[] = [];
    let coachPickAdded = false;

    for (const item of resolved) {
      if (!item || typeof item !== "object") {
        refused.push("It suggested something that is not possible here yet.");
        continue;
      }
      const e = item as Record<string, unknown>;
      const type = String(e.type);

      if (type === "fit_length" && usablePick) {
        if (!coachPickAdded) {
          coachPickAdded = true;
          steps.push({
            kind: "coach_pick",
            summary: coachPickSummary(usablePick),
            pick: usablePick,
            raw: e,
          });
        }
        continue;
      }

      if (willAddMusic && NEEDS_MUSIC_TYPES.has(type)) {
        const result = validateDeferredMusicStep(e);
        if ("refused" in result) {
          refused.push(result.refused);
        } else {
          deferredMusicSteps.push({ kind: "deferred", type, summary: result.summary, raw: e });
        }
        continue;
      }

      normalEntries.push(e);
    }

    if (normalEntries.length > 0) {
      const plan = planChanges(project, normalEntries, {
        promise: opts.promise,
        laughs: opts.laughs,
        laughter: opts.laughter,
      });
      const raws = rawsForChanges(
        plan.changes,
        normalEntries,
        (entry) =>
          planChanges(project, [entry], {
            promise: opts.promise,
            laughs: opts.laughs,
            laughter: opts.laughter,
          }).changes,
      );
      plan.changes.forEach((c, i) => {
        steps.push({ kind: "change", summary: c.summary, change: c, raw: raws[i] });
      });
      for (const r of plan.refused) {
        refused.push(r);
      }
    }

    for (const ds of deferredMusicSteps) {
      steps.push(ds);
    }
  }

  const keepPartsIndex = steps.findIndex(
    (s) => s.kind === "change" && s.change.type === "keep_parts",
  );
  if (keepPartsIndex !== -1) {
    const keepPartsStep = steps.splice(keepPartsIndex, 1)[0];
    const makeCaptionsIndex = steps.findIndex(
      (s) => s.kind === "change" && s.change.type === "make_captions",
    );
    if (makeCaptionsIndex !== -1) {
      steps.splice(makeCaptionsIndex + 1, 0, keepPartsStep);
    } else {
      steps.unshift(keepPartsStep);
    }
  }

  const firstFit = steps.findIndex(
    (s) =>
      (s.kind === "change" && s.change.type === "frame_fit") ||
      (s.kind === "deferred" && s.type === "frame_fit"),
  );
  const formatAt = steps.findIndex(
    (s) => s.kind === "change" && s.change.type === "format",
  );
  if (firstFit !== -1 && formatAt !== -1 && formatAt > firstFit) {
    const formatStep = steps.splice(formatAt, 1)[0];
    steps.splice(firstFit, 0, formatStep);
  }

  const settledRaw = settleMends(project, steps);

  // On-screen words go on last: their times are on the finished video, after every cut and speed step.
  const isScreenText = (s: PlanStep): boolean => s.kind === "change" && s.change.type === "add_text";
  const isCaptionTime = (s: PlanStep): boolean => s.kind === "change" && s.change.type === "caption_time";
  const hasCaptionFrom = (s: PlanStep): boolean =>
    s.kind === "change" && s.change.type === "caption_time" && (s.change as { from?: number }).from !== undefined;

  // Caption times are times on the finished video, so they go after cuts and moves; a caption that is
  // moved away goes first, so another caption can then be made longer into its place.
  const others = settledRaw.filter((s) => !isScreenText(s) && !isCaptionTime(s));
  const addTexts = settledRaw.filter(isScreenText);
  const captionTimesWithFrom = settledRaw.filter((s) => isCaptionTime(s) && hasCaptionFrom(s));
  const captionTimesWithoutFrom = settledRaw.filter((s) => isCaptionTime(s) && !hasCaptionFrom(s));

  const settled = [...others, ...addTexts, ...captionTimesWithFrom, ...captionTimesWithoutFrom];

  const changes: PlannedChange[] = settled
    .filter((s): s is Extract<PlanStep, { kind: "change" }> => s.kind === "change")
    .map((s) => s.change);

  const plan: WholeEditPlan = { steps: settled, changes, refused, needsCaptionsFirst };
  const clash = findLengthClash(settled, total, project);
  if (clash) {
    plan.lengthClash = clash;
  }
  return plan;
}

function findLengthClash(steps: PlanStep[], total: number, project: VideoProject): LengthClash | null {
  let speedMultiplier = 1;
  const currentSpeed = project.clips[0]?.speed ?? 1;
  for (const step of steps) {
    if (step.kind === "change" && step.change.type === "speed") {
      const speedChange = step.change as { clipIds: string[]; speed: number };
      if (speedChange.clipIds.length === project.clips.length) {
        speedMultiplier = currentSpeed / speedChange.speed;
      }
    }
  }

  for (const step of steps) {
    if (step.kind !== "change") {
      continue;
    }
    if (step.raw.type !== "keep_time") {
      continue;
    }
    if (step.change.type !== "fit_length") {
      continue;
    }
    const ranges = (step.change as { ranges?: { from: number; to: number }[] }).ranges;
    if (!ranges) {
      continue;
    }
    const kept = keptAfter(total, ranges) * speedMultiplier;
    const clash = lengthClash(askedLengthOf(step.raw), kept);
    if (clash) {
      return clash;
    }
  }
  return null;
}
