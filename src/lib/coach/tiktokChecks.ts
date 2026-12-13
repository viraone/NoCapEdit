import type { CheckDetail } from "@/lib/coach/hookDetail";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import type { VideoKind } from "@/lib/coach/watchVideo";
import { lengthRange } from "@/lib/coach/watchVideo";

export interface TikTokFacts {
  duration: number;            // whole video length in seconds
  musicTrack: boolean;         // the user added a music track
  textLines: string[];         // every on-screen title and subtitle line of the video
  stillTimes: number[];        // times (s) of the frames grabbed from the opening, ascending
  blackTimes: number[];        // which of those frames are a black screen
  cardTimes: number[] | null;  // which are only a logo / title card; null = nobody has looked yet
  cutTimes?: number[] | null;  // which frames have the picture cut off; null/missing = nobody has looked yet
  coveredTimes?: number[] | null; // which frames have captions covering words in the picture; null/missing = nobody has looked yet
  outsideBox?: string[] | null; // sentences naming text that can reach under TikTok's buttons; [] = all inside; null/missing = no text to judge
  kind?: VideoKind;             // what the coach decided the video is; undefined = not watched yet
  spokenLines?: string[];       // lines said aloud in the video
}

export type TikTokCheckId = "opening" | "framing" | "words" | "safebox" | "captions" | "spoken" | "length" | "music" | "claims";
export type TikTokCheckDetail = Omit<CheckDetail, "id"> & { id: TikTokCheckId };

export function openingPicture(f: TikTokFacts): { state: "good" | "bad" | "unchecked"; realAt: number | null } {
  if (f.stillTimes.length === 0) {
    return { state: "unchecked", realAt: null };
  }
  const first = f.stillTimes[0];
  const isBlack = f.blackTimes.includes(first);
  const isCard = f.cardTimes !== null && f.cardTimes.includes(first);
  if (isBlack || isCard) {
    const real = f.stillTimes.find(t => !f.blackTimes.includes(t) && !(f.cardTimes !== null && f.cardTimes.includes(t)));
    return { state: "bad", realAt: real !== undefined ? real : null };
  }
  if (f.cardTimes === null) {
    return { state: "unchecked", realAt: null };
  }
  return { state: "good", realAt: first };
}

export function riskyWords(lines: string[]): string[] {
  const re = /\b100\s*%|\b100\s+percent\b|\bcompletely\s+(?:erase|eliminate|remove)[sd]?\b|\b(?:health|allerg|asthma|medical)\w*|\bbest\b|\beradicat(?:e|es|ed|ing)\b|\beliminat(?:e|es|ed|ing)\b|\bcure[sd]?\b|\bkill(?:s|ed|ing)?\s+(?:germs|bacteria|viruses|virus|mold)\b/g;
  const found: string[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const matches = line.toLowerCase().match(re);
    if (!matches) continue;
    for (const m of matches) {
      if (!seen.has(m)) {
        seen.add(m);
        found.push(m);
      }
    }
  }
  return found;
}

function fmtOne(s: number): string {
  return s.toFixed(1);
}

export function tiktokCheckDetails(m: HookMeasures, f: TikTokFacts): TikTokCheckDetail[] {
  const details: TikTokCheckDetail[] = [];

  // opening
  {
    const target = "Opens on real footage";
    const op = openingPicture(f);
    let status: TikTokCheckDetail["status"];
    let measured: string;
    if (op.state === "unchecked") {
      status = "unchecked";
      measured = "Not checked yet";
    } else if (op.state === "bad") {
      status = "bad";
      measured = op.realAt !== null
        ? `Black screen or logo until ${fmtOne(op.realAt)}s`
        : "Black screen or logo for the whole opening";
    } else {
      status = "good";
      measured = "Opens on real footage";
    }
    details.push({ id: "opening", title: "Opening picture", status, measured, target, note: null });
  }

  // framing
  {
    const target = "Nothing cut off or covered";
    let status: TikTokCheckDetail["status"];
    let measured: string;
    if (f.cutTimes === null || f.cutTimes === undefined) {
      status = "unchecked";
      measured = "Not checked yet";
    } else if (f.cutTimes.length > 0) {
      status = "bad";
      measured = `Words or the subject are cut off at ${fmtOne(f.cutTimes[0])}s`;
    } else if (f.coveredTimes !== null && f.coveredTimes !== undefined && f.coveredTimes.length > 0) {
      status = "bad";
      measured = `Captions cover words in the picture at ${fmtOne(f.coveredTimes[0])}s`;
    } else {
      status = "good";
      measured = "Nothing cut off in the opening";
    }
    details.push({ id: "framing", title: "Picture fits the screen", status, measured, target, note: null });
  }

  // words
  {
    const target = "Hook text up in the first second, up to 7 words";
    let status: TikTokCheckDetail["status"];
    let measured: string;
    if (m.firstTextAt === null || m.firstTextAt > 1) {
      status = "bad";
      measured = "No hook text in the first second";
    } else {
      const titles = m.openingText.split(" / ");
      const tooLong = titles.some(t => t.trim().split(/\s+/).filter(Boolean).length > 7);
      if (tooLong) {
        status = "bad";
        measured = "Hook text is over 7 words";
      } else {
        status = "good";
        measured = "Hook text is up in the first second";
      }
    }
    details.push({ id: "words", title: "Hook text", status, measured, target, note: null });
  }

  // safebox
  {
    const target = "All text clear of TikTok's buttons";
    let status: TikTokCheckDetail["status"];
    let measured: string;
    if (f.outsideBox === null || f.outsideBox === undefined) {
      status = "unchecked";
      measured = "No text on the video yet";
    } else if (f.outsideBox.length === 0) {
      status = "good";
      measured = "All text is inside the safe box";
    } else {
      status = "bad";
      measured = "Text can reach under TikTok's buttons";
    }
    details.push({ id: "safebox", title: "Text in the safe box", status, measured, target, note: null });
  }

  // captions
  {
    const target = "Subtitles on";
    let status: TikTokCheckDetail["status"];
    let measured: string;
    if (m.hasCaptions) {
      status = "good";
      measured = "Subtitles are on";
    } else {
      status = "bad";
      measured = "No subtitles (needed if anyone speaks)";
    }
    details.push({ id: "captions", title: "Subtitles", status, measured, target, note: null });
  }

  // spoken
  {
    const target = "Speech starts in the first 3s";
    let status: TikTokCheckDetail["status"];
    let measured: string;
    if (!m.hasCaptions) {
      status = "unchecked";
      measured = "Make captions to check this";
    } else if (m.firstWordAt !== null && m.firstWordAt <= 3) {
      status = "good";
      measured = "Speech starts in the first 3s";
    } else {
      status = "bad";
      measured = m.firstWordAt !== null
        ? `First spoken words at ${fmtOne(m.firstWordAt)}s`
        : "No speech found";
    }
    details.push({ id: "spoken", title: "Said aloud", status, measured, target, note: null });
  }

  // length
  {
    const { min, max } = lengthRange(f.kind);
    let target = `${min} to ${max} seconds`;
    if (f.kind === "cat") target += " (cat clip)";
    else if (f.kind === "review") target += " (review or demo)";
    let status: TikTokCheckDetail["status"];
    let measured: string;
    let note: string | null = null;
    if (f.duration >= min && f.duration <= max) {
      status = "good";
      measured = `${Math.round(f.duration)}s long`;
    } else {
      status = "bad";
      measured = `${Math.round(f.duration)}s long (aim for ${min} to ${max})`;
      if (f.duration > max) {
        const over = Math.round(f.duration - max);
        let x: string;
        if (over >= 60) {
          const m = Math.floor(over / 60);
          const s = over % 60;
          x = s === 0 ? `${m} min` : `${m} min ${s} s`;
        } else {
          x = `${over} s`;
        }
        note = `Cut about ${x}. Never pad.`;
      } else {
        note = "Add real footage only if there is more to show. Never pad.";
      }
    }
    details.push({ id: "length", title: "Length", status, measured, target, note });
  }

  // music
  {
    const target = "No music added";
    let status: TikTokCheckDetail["status"];
    let measured: string;
    if (!f.musicTrack) {
      status = "good";
      measured = "No music added";
    } else {
      status = "bad";
      measured = "A music track is in the video";
    }
    details.push({ id: "music", title: "No music in the file", status, measured, target, note: null });
  }

  // claims
  {
    const target = "No risky claim words";
    let status: TikTokCheckDetail["status"];
    let measured: string;
    const spoken = f.spokenLines ?? [];
    const textBlank = f.textLines.every(l => l.trim() === "");
    const spokenBlank = spoken.every(l => l.trim() === "");
    if (textBlank && spokenBlank) {
      status = "unchecked";
      measured = "No on-screen text to check";
    } else {
      const risky = riskyWords([...f.textLines, ...spoken]);
      if (risky.length === 0) {
        status = "good";
        measured = "No risky claim words on screen or said";
      } else {
        status = "bad";
        measured = `Risky words on screen or said: ${risky.map(w => `"${w}"`).join(", ")}`;
      }
    }
    details.push({ id: "claims", title: "Safe claims", status, measured, target, note: null });
  }

  // When the video is too long, reorder so the cut comes first.
  const { max } = lengthRange(f.kind);
  if (f.duration > max) {
    const firstIds: TikTokCheckId[] = ["length", "words", "captions", "claims"];
    const first = firstIds.map(id => details.find(d => d.id === id)!);
    const rest = details.filter(d => !firstIds.includes(d.id));
    const reordered = [...first, ...rest];
    for (const d of reordered) {
      if (d.id === "length") {
        d.badge = "Do this first";
      } else if ((d.id === "words" || d.id === "captions" || d.id === "claims") && d.status !== "good") {
        d.badge = "After you cut";
      }
    }
    return reordered;
  }

  return details;
}
