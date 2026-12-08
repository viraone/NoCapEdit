import type { AiAsk, AiPart } from "@/lib/ai/keyProviders";
import { assignJobs } from "./pictureReport";
import { fixList, nextShowTips, planRows, type PlanInput } from "./plan";
import { laughText, voiceText, volumeText } from "./words";

// Everything the coach is sent is built here: measurements and, only if allowed,
// one small picture per clip. File names are replaced by "Clip 1", "Clip 2"...

const RULES = `You are a friendly coach for a stand-up comedian who filmed one set on several cameras.
You get measurements made on their computer, and sometimes one still from each clip.
Write to them as "you", in plain English, at most 130 words, in 3 short paragraphs, no headings or lists:
1. Whether they are in good shape, and the most important thing for their tape.
2. If there are pictures: one thing about framing, light or things in the way that the measurements miss.
3. One thing to do at the next show.
The tape is always the whole set: never suggest cutting or shortening it, and do not judge the jokes.
Never comment on anyone's body, face or clothes. Do not invent numbers. Call the clips "Clip 1", "Clip 2".`;

export function buildCoachAsk(input: PlanInput, withPictures: boolean) {
  const { report, pictures, names } = input;
  const matched = new Set(report.recordings.flatMap((r) => r.clipIds));
  const ids = Object.keys(names).filter((id) => matched.has(id));
  const labels: Record<string, string> = Object.fromEntries(ids.map((id, i) => [id, `Clip ${i + 1}`]));
  const anon: PlanInput = { report, pictures: pictures.filter((p) => matched.has(p.picture.id)), names: labels };
  const best = Math.max(...report.recordings.map((r) => r.laughDb));
  const minutes = (report.end - report.start) / 60;
  const facts = {
    plan: planRows(anon),
    sound: report.recordings.map((r) => ({
      clips: r.clipIds.map((id) => labels[id]),
      notes: [voiceText(r), laughText(r, best), volumeText(r)],
    })),
    angles: assignJobs(anon.pictures.map((p) => p.picture)).map((a) => ({ clip: labels[a.id], job: a.job, note: a.why })),
    laughs: { count: report.moments.length, perMinute: Number((report.moments.length / minutes).toFixed(1)) },
    setMinutes: Math.round(minutes),
    fixes: fixList(anon),
    nextShow: nextShowTips(anon),
  };
  const parts: AiPart[] = [{ type: "text", text: JSON.stringify(facts) }];
  let sent = 0;
  for (const p of withPictures ? anon.pictures : []) {
    if (!p.frame.startsWith("data:image/jpeg;base64,")) continue;
    parts.push({ type: "text", text: `Still from ${labels[p.picture.id]}` });
    parts.push({ type: "image_url", image_url: { url: p.frame } });
    sent++;
  }
  const ask: AiAsk = { messages: [{ role: "system", content: RULES }, { role: "user", content: parts }], temperature: 0.4, maxTokens: 1500 };
  return { ask, labels, sent };
}

/** Puts the real clip names back into the coach's reply, on this computer. */
export function nameClips(text: string, labels: Record<string, string>, names: Record<string, string>): string {
  const idOf = new Map(Object.entries(labels).map(([id, label]) => [label, id]));
  return text.replace(/Clip \d+/g, (label) => names[idOf.get(label) ?? ""] ?? label);
}
