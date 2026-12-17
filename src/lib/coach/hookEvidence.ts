import type { CheckId } from "@/lib/coach/hookDetail";

export type EvidenceKind = "data" | "advice" | "ours";
export type EvidencePoint = { kind: EvidenceKind; text: string; source: string };

export const KIND_LABEL: Record<EvidenceKind, string> = {
  data: "Data",
  advice: "Advice",
  ours: "Our rule of thumb",
};

export const CHECK_EVIDENCE: Record<CheckId, EvidencePoint[]> = {
  face: [
    {
      kind: "ours",
      source: "NoCap Edit",
      text: "We look for a face filling the frame in the first second because a close face shows who is talking right away. This is our own rule of thumb: none of the research we read measured it.",
    },
    {
      kind: "ours",
      source: "NoCap Edit",
      text: "A wide shot of the whole stage will not pass this check. That is a choice of shot, not a problem with the joke.",
    },
  ],
  captions: [
    {
      kind: "advice",
      source: "Reels captioning guides, 2026",
      text: "Many people watch Reels with the sound off, so captions let them follow from the first second.",
    },
    {
      kind: "ours",
      source: "NoCap Edit",
      text: "The 1.5 s target for the first word is our own rule of thumb.",
    },
  ],
  words: [
    {
      kind: "data",
      source: "Aubrium study of 500+ viral stand-up reels, Oct 2026",
      text: "Reels that opened with a separate on-screen title (not captions repeating the speech) travelled furthest: about 26 times the creator's follower count in views for the middle reel, against about 20 times for spoken-only hooks. These reels had already gone viral, so this shows a pattern, not a guarantee.",
    },
    {
      kind: "advice",
      source: "Working comedians' advice",
      text: "Viewers decide in about a second and a half, so the first words on screen should name something specific a viewer can picture, not a broad topic.",
    },
    {
      kind: "ours",
      source: "NoCap Edit",
      text: "The 0.5 s target is our own rule of thumb.",
    },
  ],
  sound: [
    {
      kind: "ours",
      source: "NoCap Edit",
      text: "A loud, clear start usually means the performer is already talking or the room is reacting. Our target is an opening at least as loud as the video's average. This is our own rule of thumb: none of the research we read measured it. A deliberate quiet start can still work.",
    },
  ],
  sentence: [
    {
      kind: "ours",
      source: "NoCap Edit",
      text: "We check that the video starts at the start of a sentence, because someone who lands mid-thought has to work out what you meant. This is our own rule of thumb.",
    },
  ],
  title: [
    {
      kind: "data",
      source: "Aubrium study of 500+ viral stand-up reels, Oct 2026",
      text: "Reels that opened with a separate on-screen title (not captions repeating the speech) travelled furthest: about 26 times the creator's follower count in views for the middle reel, against about 20 times for spoken-only hooks. These reels had already gone viral, so this shows a pattern, not a guarantee.",
    },
    {
      kind: "ours",
      source: "NoCap Edit",
      text: "Staying up for at least 3 seconds is our own rule of thumb, so there is time to read it.",
    },
  ],
  cover: [
    {
      kind: "ours",
      source: "NoCap Edit",
      text: "A title over the speaker's face hides the expression people stop to read.",
    },
  ],
  // TikTok checks come from the user's own brief; no outside research to cite.
  opening: [],
  framing: [],
  spoken: [],
  length: [],
  music: [],
  claims: [],
  safebox: [],
  spelling: [],
};

export const OPENING_EVIDENCE: {
  length: EvidencePoint[];
  pattern: EvidencePoint[];
  title: EvidencePoint[];
} = {
  length: [
    {
      kind: "data",
      source: "Aubrium study of 500+ viral stand-up reels, Oct 2026",
      text: "The middle hook in viral stand-up reels was 12 words. From 5 words up, every length travelled about the same (roughly 18 to 20 times the creator's followers), so a full spoken sentence is normal. Reels that had already gone viral: a pattern, not a guarantee.",
    },
  ],
  pattern: [
    {
      kind: "data",
      source: "Aubrium study of 500+ viral stand-up reels, Oct 2026",
      text: "Viral hooks most often start with \"I\" or \"my\" (the performer talking about themselves), then \"you\". Questions were 15% of hooks and travelled about 25 times followers. Lines spoken straight to one person were 7% (about 15 times). POV hooks were 2% (about 20 times). Reels that had already gone viral: a pattern, not a guarantee.",
    },
  ],
  title: [
    {
      kind: "data",
      source: "Aubrium study of 500+ viral stand-up reels, Oct 2026",
      text: "A separate on-screen title travelled furthest of the three ways to show a hook (about 26 times followers for the middle reel). Reels that had already gone viral: a pattern, not a guarantee.",
    },
    {
      kind: "advice",
      source: "Working comedians' advice",
      text: "A title that names one specific thing (a place, a person, an object) works better than a broad topic.",
    },
  ],
};
