export type Span = { start: number; end: number };

export type NumbersInput = {
  duration: number;
  vertical: boolean;
  pieces: { start: number; end: number }[];
  cues: { start: number; end: number; text: string }[];
  captionsShown: boolean;
  captionsY: number;
  texts: { text: string; x: number; y: number; fontSize: number }[];
  loudness: number[] | null;
  step: number;
};

export type VideoNumbers = {
  length: number;
  pieceCount: number;
  averagePiece: number;
  longestPiece: number;
  quiet: Span[];
  captionPercent: number | null;
  wordsPerMinute: number | null;
  hidden: string[];
  soundMeasured: boolean;
};

function round(n: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(n * factor) / factor;
}

function clipSpan(span: Span, min: number, max: number): Span | null {
  const start = Math.max(span.start, min);
  const end = Math.min(span.end, max);
  if (end <= start) return null;
  return { start, end };
}

function unionSpans(spans: Span[]): Span[] {
  if (spans.length === 0) return [];
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  const result: Span[] = [];
  let current = { ...sorted[0] };
  for (let i = 1; i < sorted.length; i++) {
    const next = sorted[i];
    if (next.start <= current.end) {
      current.end = Math.max(current.end, next.end);
    } else {
      result.push(current);
      current = { ...next };
    }
  }
  result.push(current);
  return result;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen);
}

export function videoNumbers(i: NumbersInput): VideoNumbers {
  const length = round(i.duration, 1);
  const pieceCount = i.pieces.length;

  let averagePiece = 0;
  let longestPiece = 0;
  if (pieceCount > 0) {
    let total = 0;
    for (const p of i.pieces) {
      const dur = p.end - p.start;
      total += dur;
      if (dur > longestPiece) longestPiece = dur;
    }
    averagePiece = round(total / pieceCount, 1);
    longestPiece = round(longestPiece, 1);
  }

  let quiet: Span[] = [];
  if (i.loudness && i.loudness.length > 0 && i.step > 0) {
    const bins = i.loudness;
    const sum = bins.reduce((a, b) => a + b, 0);
    const mean = sum / bins.length;
    const threshold = 0.3 * mean;

    const quietBins: boolean[] = bins.map((v) => v < threshold);

    const rawQuiet: Span[] = [];
    let start = -1;
    for (let idx = 0; idx < quietBins.length; idx++) {
      if (quietBins[idx]) {
        if (start === -1) start = idx;
      } else {
        if (start !== -1) {
          rawQuiet.push({ start: start * i.step, end: idx * i.step });
          start = -1;
        }
      }
    }
    if (start !== -1) {
      rawQuiet.push({ start: start * i.step, end: quietBins.length * i.step });
    }

    quiet = rawQuiet
      .map((s) => clipSpan(s, 0, i.duration))
      .filter((s): s is Span => s !== null)
      .filter((s) => s.end - s.start >= 1.5);
  }

  let captionPercent: number | null = null;
  let wordsPerMinute: number | null = null;

  if (i.cues.length > 0) {
    const clippedCues = i.cues
      .map((c) => clipSpan({ start: c.start, end: c.end }, 0, i.duration))
      .filter((s): s is Span => s !== null);

    const union = unionSpans(clippedCues);
    const coveredSeconds = union.reduce((acc, s) => acc + (s.end - s.start), 0);

    if (i.duration > 0) {
      captionPercent = Math.round((coveredSeconds / i.duration) * 100);
    } else {
      captionPercent = 0;
    }

    let totalWords = 0;
    for (const cue of i.cues) {
      totalWords += countWords(cue.text);
    }

    if (coveredSeconds > 0) {
      wordsPerMinute = Math.round((totalWords / coveredSeconds) * 60);
    } else {
      wordsPerMinute = 0;
    }
  }

  const hidden: string[] = [];
  const seenHidden = new Set<string>();

  if (i.vertical) {
    for (const t of i.texts) {
      const topEdge = t.y - t.fontSize / 2;
      const bottomEdge = t.y + t.fontSize / 2;
      const displayText = truncateText(t.text, 30);

      if (topEdge < 0.148) {
        const sentence = `"${displayText}" sits under Instagram's top bar`;
        if (!seenHidden.has(sentence)) {
          hidden.push(sentence);
          seenHidden.add(sentence);
        }
      }

      if (bottomEdge > 0.78) {
        const sentence = `"${displayText}" sits behind Instagram's caption and buttons at the bottom`;
        if (!seenHidden.has(sentence)) {
          hidden.push(sentence);
          seenHidden.add(sentence);
        }
      }
    }

    if (i.captionsShown && i.cues.length > 0 && i.captionsY + 0.03 > 0.78) {
      const sentence = "The captions sit behind Instagram's caption and buttons at the bottom";
      if (!seenHidden.has(sentence)) {
        hidden.push(sentence);
        seenHidden.add(sentence);
      }
    }
  }

  const soundMeasured = i.loudness !== null && i.loudness.length > 0;

  return {
    length,
    pieceCount,
    averagePiece,
    longestPiece,
    quiet,
    captionPercent,
    wordsPerMinute,
    hidden,
    soundMeasured,
  };
}

export function numberLines(n: VideoNumbers): { label: string; value: string }[] {
  const lines: { label: string; value: string }[] = [];

  lines.push({ label: "Length", value: `${n.length.toFixed(1)} s` });
  lines.push({ label: "Pieces", value: `${n.pieceCount}` });
  lines.push({ label: "Average piece", value: `${n.averagePiece.toFixed(1)} s` });
  lines.push({ label: "Longest piece", value: `${n.longestPiece.toFixed(1)} s` });

  if (!n.soundMeasured) {
    lines.push({ label: "Quiet stretches", value: "not measured" });
  } else if (n.quiet.length === 0) {
    lines.push({ label: "Quiet stretches", value: "none" });
  } else {
    const totalQuiet = n.quiet.reduce((acc, s) => acc + (s.end - s.start), 0);
    lines.push({
      label: "Quiet stretches",
      value: `${n.quiet.length} (${totalQuiet.toFixed(1)} s)`,
    });
  }

  if (n.captionPercent === null) {
    lines.push({ label: "Captions cover", value: "no captions" });
  } else {
    lines.push({ label: "Captions cover", value: `${n.captionPercent}%` });
  }

  if (n.wordsPerMinute === null) {
    lines.push({ label: "Speaking pace", value: "no captions" });
  } else {
    lines.push({ label: "Speaking pace", value: `${n.wordsPerMinute} words a minute` });
  }

  if (n.hidden.length === 0) {
    lines.push({ label: "Hidden text", value: "none" });
  } else {
    lines.push({ label: "Hidden text", value: `${n.hidden.length}` });
  }

  return lines;
}
