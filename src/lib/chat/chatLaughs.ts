import { useCoach } from "@/lib/coach/coachStore";
import { coachPrint } from "@/lib/coach/banner";
import { videoLength } from "@/lib/coach/projectInput";
import { findLaughs } from "@/lib/recap/findLaughs";
import type { VideoProject } from "@/lib/models/project";
import type { LaughSpan } from "@/lib/chat/reelRanges";

const cache = new Map<string, LaughSpan[]>();

export async function laughsFor(project: VideoProject, message: string): Promise<LaughSpan[] | null> {
  try {
    const coach = useCoach.getState();
    const print = coachPrint(project);
    
    if (coach.print === print && coach.laughSpans !== null) {
      return coach.laughSpans;
    }

    if (/laugh|joke|funny|punch ?line|second|reel/i.test(message)) {
      const duration = videoLength(project);
      if (duration <= 600) {
        const cached = cache.get(print);
        if (cached) {
          return cached;
        }
        const found = await findLaughs({ clips: project.clips });
        const spans = found.map((l) => ({ start: l.start, end: l.end, score: l.score }));
        cache.set(print, spans);
        return spans;
      }
    }
  } catch {
    // ignore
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
