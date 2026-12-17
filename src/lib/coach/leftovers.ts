export type Leftover = { id: number; start: number; end: number; text: string };

export function leftoverShots(
  words: { text: string; start: number; end: number }[],
  used: { inPoint: number; outPoint: number }[],
  videoSeconds: number,
): Leftover[] {
  const isUsed = (w: { start: number; end: number }) => {
    const mid = (w.start + w.end) / 2;
    return used.some((u) => mid >= u.inPoint && mid <= u.outPoint);
  };

  const shots: { start: number; end: number; text: string }[] = [];

  let group: { text: string; start: number; end: number }[] = [];
  const flushGroup = () => {
    if (group.length === 0) return;
    const sentences: { text: string; start: number; end: number; words: { text: string; start: number; end: number }[] }[] = [];
    let cur: { text: string; start: number; end: number }[] = [];
    for (let i = 0; i < group.length; i++) {
      const w = group[i];
      cur.push(w);
      const next = group[i + 1];
      const endsSentence = /[.!?]$/.test(w.text) || (next && next.start - w.end > 0.5);
      if (endsSentence) {
        sentences.push({
          text: cur.map((x) => x.text).join(" "),
          start: cur[0].start,
          end: cur[cur.length - 1].end,
          words: [...cur],
        });
        cur = [];
      }
    }
    if (cur.length) {
      sentences.push({
        text: cur.map((x) => x.text).join(" "),
        start: cur[0].start,
        end: cur[cur.length - 1].end,
        words: [...cur],
      });
    }
    const merged: { text: string; start: number; end: number; words: { text: string; start: number; end: number }[] }[] = [];
    for (const s of sentences) {
      if (merged.length === 0) {
        merged.push(s);
        continue;
      }
      const last = merged[merged.length - 1];
      const pause = s.start - last.end;
      const joinedLen = s.end - last.start;
      const short = last.end - last.start < 2 || s.end - s.start < 2;
      if (short && pause <= 1.0 && joinedLen <= 6) {
        last.text += " " + s.text;
        last.end = s.end;
        last.words.push(...s.words);
      } else {
        merged.push(s);
      }
    }
    for (const m of merged) {
      if (m.end - m.start > 12) {
        let curText: string[] = [];
        let curStart = m.start;
        let curEnd = m.start;
        for (const w of m.words) {
          if (curText.length && w.end - curStart > 12) {
            shots.push({ text: curText.join(" "), start: curStart, end: curEnd });
            curText = [];
            curStart = w.start;
          }
          curText.push(w.text);
          curEnd = w.end;
        }
        if (curText.length) shots.push({ text: curText.join(" "), start: curStart, end: curEnd });
      } else {
        shots.push({ text: m.text, start: m.start, end: m.end });
      }
    }
    group = [];
  };

  for (const w of words) {
    if (isUsed(w)) {
      flushGroup();
    } else {
      group.push(w);
    }
  }
  flushGroup();

  const spoken = shots.filter((s) => s.end - s.start >= 0.8);

  const silent: { start: number; end: number; text: string }[] = [];
  const gaps: [number, number][] = [];
  if (words.length === 0) {
    gaps.push([0, videoSeconds]);
  } else {
    if (words[0].start > 0) gaps.push([0, words[0].start]);
    for (let i = 0; i < words.length - 1; i++) {
      if (words[i + 1].start > words[i].end) gaps.push([words[i].end, words[i + 1].start]);
    }
    if (words[words.length - 1].end < videoSeconds) gaps.push([words[words.length - 1].end, videoSeconds]);
  }
  for (const [gs, ge] of gaps) {
    if (ge - gs < 2) continue;
    if (used.some((u) => u.inPoint < ge && u.outPoint > gs)) continue;
    const s = gs + 0.1;
    let e = ge - 0.1;
    if (e - s > 4) e = s + 4;
    if (e - s > 0) silent.push({ start: s, end: e, text: "" });
  }

  const all = [...spoken, ...silent].sort((a, b) => a.start - b.start);
  return all.map((s, i) => ({ id: i + 1, start: s.start, end: s.end, text: s.text }));
}
