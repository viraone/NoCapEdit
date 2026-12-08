import type { HookMeasures } from "@/lib/coach/hookMeasures";
import type { HookVerdict } from "@/lib/coach/hookVerdict";

export type Tone = "good" | "bad" | "warn" | "none";

export function hookSummary(verdict: HookVerdict): {
  passed: number;
  total: number;
  title: string;
  headline: string;
  rest: string[];
  good: string[];
} {
  const passed = verdict.good.length;
  const total = verdict.good.length + verdict.bad.length;
  const title =
    verdict.level === "weak" ? "Weak hook" : verdict.level === "okay" ? "Okay hook" : "Strong hook";
  const headline = verdict.bad.length > 0 ? verdict.bad[0] : verdict.good.length > 0 ? verdict.good[0] : "";
  const rest = verdict.bad.slice(1);
  const good = verdict.bad.length > 0 ? [...verdict.good] : verdict.good.slice(1);
  return { passed, total, title, headline, rest, good };
}

export function lineTone(label: string, m: HookMeasures): Tone {
  switch (label) {
    case "First close face": {
      if (!m.facesChecked) return "none";
      if (m.firstFaceAt !== null && m.firstFaceAt <= 1) return "good";
      if (m.firstFaceAt !== null && m.firstFaceAt > 3) return "bad";
      if (m.firstFaceAt === null) return "bad";
      return "none";
    }
    case "First spoken word": {
      if (!m.hasCaptions) return "none";
      if (m.firstWordAt !== null && m.firstWordAt <= 1.5) return "good";
      if (m.firstWordAt !== null && m.firstWordAt > 3) return "bad";
      return "none";
    }
    case "First words on screen": {
      if (m.firstTextAt !== null && m.firstTextAt <= 0.5) return "good";
      if (m.firstTextAt === null || m.firstTextAt > 3) return "bad";
      return "none";
    }
    case "First laugh": {
      if (m.laughsChecked && m.firstLaughAt !== null && m.firstLaughAt <= 6) return "good";
      if (m.laughsChecked && m.firstLaughAt !== null && m.firstLaughAt > 6) return "warn";
      return "none";
    }
    case "Opening sound": {
      if (m.openingLoudness !== null) {
        if (m.openingLoudness < 50) return "bad";
        if (m.openingLoudness >= 100) return "good";
      }
      return "none";
    }
    case "Opens on a still":
      return m.stillSeconds > 1.5 ? "bad" : "none";
    default:
      return "none";
  }
}

export function openingTrack(
  m: HookMeasures,
  lastStillAt: number,
): {
  span: number;
  stillTo: number;
  marks: { id: "words" | "speech" | "face" | "laugh"; text: string; at: number; tone: Tone; row: 0 | 1 }[];
} {
  const candidates: { id: "words" | "speech" | "face" | "laugh"; text: string; at: number; tone: Tone }[] = [];

  if (m.firstTextAt !== null) {
    candidates.push({
      id: "words",
      text: `Words ${m.firstTextAt.toFixed(1)}`,
      at: m.firstTextAt,
      tone: lineTone("First words on screen", m),
    });
  }
  if (m.firstWordAt !== null) {
    candidates.push({
      id: "speech",
      text: `First word ${m.firstWordAt.toFixed(1)}`,
      at: m.firstWordAt,
      tone: lineTone("First spoken word", m),
    });
  }
  if (!m.tiktok && m.facesChecked && m.firstFaceAt !== null) {
    candidates.push({
      id: "face",
      text: `Face ${m.firstFaceAt.toFixed(1)}`,
      at: m.firstFaceAt,
      tone: lineTone("First close face", m),
    });
  }
  if (!m.tiktok && m.laughsChecked && m.firstLaughAt !== null) {
    candidates.push({
      id: "laugh",
      text: `Laugh ${m.firstLaughAt.toFixed(1)}`,
      at: m.firstLaughAt,
      tone: lineTone("First laugh", m),
    });
  }

  const included = candidates.filter(c => c.at <= 30);
  let span = Math.max(8, lastStillAt);
  span = Math.ceil(span);

  const marks = included
    .sort((a, b) => a.at - b.at)
    .map((c, i) => ({ ...c, row: (i % 2) as 0 | 1 }));

  const stillTo = Math.min(m.stillSeconds, span);

  return { span, stillTo, marks };
}

export function laterLine(id: "words" | "speech" | "face" | "laugh", at: number): string {
  const t = at.toFixed(1);
  switch (id) {
    case "words":
      return `First words on screen at ${t} s, after this strip`;
    case "speech":
      return `First spoken word at ${t} s, after this strip`;
    case "face":
      return `First close face at ${t} s, after this strip`;
    case "laugh":
      return `First laugh at ${t} s, after this strip`;
  }
}
