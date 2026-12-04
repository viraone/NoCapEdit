import type { VideoProject, CaptionCue } from "@/lib/models/project";
import type { PostResult } from "@/lib/coach/postResults";
import { projectDuration } from "@/lib/models/timeline";

export interface ReelTileData {
  id: string;
  index: number;
  title: string;
  score: number | null;
  empty: boolean;
  length: number;
  sourceStart: number | null;
  sourceEnd: number | null;
  openingLine: string;
  wordsPerMinute: number | null;
  firstWordAt: number | null;
  cuts: number;
  hasCaptionText: boolean;
  hashtagCount: number;
  results: { views: number | null; likes: number | null } | null;
  editedAt: number;
}

interface Word {
  text: string;
  start: number;
}

function getWords(cues: CaptionCue[]): Word[] {
  const sorted = [...cues].sort((a, b) => a.start - b.start);
  const words: Word[] = [];
  for (const cue of sorted) {
    if (cue.words && cue.words.length > 0) {
      for (const w of cue.words) {
        if (w.text.trim()) {
          words.push({ text: w.text, start: w.start });
        }
      }
    } else {
      const parts = cue.text.split(/\s+/);
      for (const part of parts) {
        if (part.trim()) {
          words.push({ text: part, start: cue.start });
        }
      }
    }
  }
  return words;
}

export function reelTileData(p: VideoProject, posts: PostResult[]): ReelTileData {
  const id = p.id;
  const index = p.reel?.index ?? 0;
  const title = p.reel?.title && p.reel.title.trim() ? p.reel.title : p.name;
  const score = p.reel?.score ?? null;
  const empty = p.clips.length === 0;
  const length = projectDuration(p.clips);
  const sourceStart = p.reel ? p.reel.start : null;
  const sourceEnd = p.reel ? p.reel.end : null;

  const words = getWords(p.cues);
  const wordCount = words.length;

  let openingLine = "";
  if (wordCount > 0) {
    const firstTen = words.slice(0, 10).map((w) => w.text);
    openingLine = firstTen.join(" ");
    if (wordCount > 10) {
      openingLine += "…";
    }
  } else {
    openingLine = p.reel?.hook ? p.reel.hook.trim() : "";
  }

  let wordsPerMinute: number | null = null;
  if (wordCount > 0 && length > 0) {
    wordsPerMinute = Math.round(wordCount / (length / 60));
  }

  let firstWordAt: number | null = null;
  if (wordCount > 0) {
    const minStart = Math.min(...words.map((w) => w.start));
    firstWordAt = Math.max(0, minStart);
  }

  const cuts = Math.max(0, p.clips.length - 1);
  const hasCaptionText = !!(p.post?.caption && p.post.caption.trim());
  const hashtagCount = p.post?.hashtags?.length ?? 0;

  const matchingPosts = posts.filter((post) => post.projectId === p.id);
  let results: { views: number | null; likes: number | null } | null = null;
  if (matchingPosts.length > 0) {
    const latest = matchingPosts.reduce((prev, curr) => {
      return prev.savedAt >= curr.savedAt ? prev : curr;
    });
    results = {
      views: latest.views,
      likes: latest.likes,
    };
  }

  const editedAt = p.updatedAt;

  return {
    id,
    index,
    title,
    score,
    empty,
    length,
    sourceStart,
    sourceEnd,
    openingLine,
    wordsPerMinute,
    firstWordAt,
    cuts,
    hasCaptionText,
    hashtagCount,
    results,
    editedAt,
  };
}

export function reelsSummary(items: ReelTileData[]): {
  count: number;
  totalLength: number;
  averageScore: number | null;
  withResults: number;
} {
  const count = items.length;
  const totalLength = items.reduce((sum, item) => sum + item.length, 0);
  
  const scores = items.map((i) => i.score).filter((s): s is number => s !== null);
  let averageScore: number | null = null;
  if (scores.length > 0) {
    const sum = scores.reduce((a, b) => a + b, 0);
    averageScore = Math.round((sum / scores.length) * 10) / 10;
  }

  const withResults = items.filter((i) => i.results !== null).length;

  return { count, totalLength, averageScore, withResults };
}

export type ReelSort = "score" | "show" | "length";

export function sortTiles(
  items: ReelTileData[],
  sort: ReelSort,
  onlyWithoutResults: boolean
): ReelTileData[] {
  let filtered = items;
  if (onlyWithoutResults) {
    filtered = items.filter((i) => i.results === null);
  }

  const sorted = [...filtered];

  sorted.sort((a, b) => {
    if (sort === "score") {
      if (a.score === null && b.score === null) return a.index - b.index;
      if (a.score === null) return 1;
      if (b.score === null) return -1;
      if (b.score !== a.score) return b.score - a.score;
      return a.index - b.index;
    }

    if (sort === "show") {
      if (a.sourceStart === null && b.sourceStart === null) return a.index - b.index;
      if (a.sourceStart === null) return 1;
      if (b.sourceStart === null) return -1;
      if (a.sourceStart !== b.sourceStart) return a.sourceStart - b.sourceStart;
      return a.index - b.index;
    }

    if (sort === "length") {
      if (a.length !== b.length) return b.length - a.length;
      return a.index - b.index;
    }

    return 0;
  });

  return sorted;
}

export function editedAgo(then: number, now: number): string {
  const diffMs = now - then;
  
  if (diffMs < 0 || diffMs < 60000) {
    return "just now";
  }
  
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 60) {
    return `${diffMin} min ago`;
  }
  
  if (diffHr < 24) {
    return `${diffHr} h ago`;
  }
  
  if (diffHr < 48) {
    return "yesterday";
  }
  
  return `${diffDay} days ago`;
}

export function shortCount(n: number): string {
  if (n < 1000) {
    return String(n);
  }
  
  if (n < 1000000) {
    const k = Math.floor((n / 1000) * 10) / 10;
    const str = k.toFixed(1);
    return str.endsWith(".0") ? str.slice(0, -2) + "K" : str + "K";
  }
  
  const m = Math.floor((n / 1000000) * 10) / 10;
  const str = m.toFixed(1);
  return str.endsWith(".0") ? str.slice(0, -2) + "M" : str + "M";
}

export function showClock(seconds: number): string {
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
