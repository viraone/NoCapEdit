import { useCoach } from "@/lib/coach/coachStore";
import { coachPrint } from "@/lib/coach/banner";
import { findLaughs } from "@/lib/recap/findLaughs";
import type { VideoProject } from "@/lib/models/project";
import type { LaughSpan } from "@/lib/chat/reelRanges";
import { laughterOnTimeline } from "@/lib/coach/nearLaugh";

const cache = new Map<string, LaughSpan[]>();
const allCache = new Map<string, { assetId: string; start: number; end: number }[]>();

export async function laughsFor(project: VideoProject, message: string): Promise<LaughSpan[] | null> {
  try {
    const coach = useCoach.getState();
    const print = coachPrint(project);
    
    if (coach.print === print && coach.laughSpans !== null) {
      return coach.laughSpans;
    }

    if (/laugh|joke|funny|punch ?line|second|reel|pause|silence|quiet|dead air|tighten/i.test(message)) {
      const cached = cache.get(print);
      if (cached) {
        return cached;
      }
      const found = await findLaughs({ clips: project.clips, onAll: (all) => allCache.set(project.id, all) });
      const spans = found.map((l) => ({ start: l.start, end: l.end, score: l.score }));
      cache.set(print, spans);
      return spans;
    }
  } catch {
    // ignore
  }
  return null;
}

export function laughterFor(project: VideoProject): { start: number; end: number }[] | null {
  const coach = useCoach.getState();
  if (coach.projectId === project.id && coach.laughter !== null) {
    return laughterOnTimeline(project, coach.laughter);
  }
  const cached = allCache.get(project.id);
  if (cached) {
    return laughterOnTimeline(project, cached);
  }
  return null;
}

export function laughFacts(laughs: LaughSpan[] | null): string {
  if (laughs === null) return "";
  if (laughs.length === 0) return "\nNo laughs were heard in this video.";
  
  const sorted = [...laughs].sort((a, b) => b.score - a.score).slice(0, 8);
  const times = sorted.map((l) => {
    const m = Math.floor(l.start / 60);
    const s = Math.floor(l.start % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  });
  
  return `\nLaughs heard in this video, biggest first: ${times.join(", ")}`;
}
