import { lengthOf } from "@/lib/coach/spanParts";
import type { CutPieceInfo, CutCheck } from "@/lib/chat/chatBridge";

export function clock(seconds: number): string {
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function goalLine(total: number, min: number, max: number): { text: string; ok: boolean } {
  const t = Math.round(total);
  const mn = Math.round(min);
  const mx = Math.round(max);
  if (t > mx) {
    return { text: `${t - mx} s over the ${mn} to ${mx} goal`, ok: false };
  }
  if (t < mn) {
    return { text: `${mn - t} s under the ${mn} to ${mx} goal`, ok: false };
  }
  return { text: `inside the ${mn} to ${mx} goal`, ok: true };
}

export function pieceHeading(index: number, piece: CutPieceInfo): string {
  const num = index + 1;
  const secs = Math.max(1, Math.round(lengthOf(piece)));
  const parts: string[] = [`${num}`];
  if (piece.label) parts.push(piece.label);
  parts.push(`${secs} s`);
  parts.push(`at ${clock(piece.start)}`);
  return parts.join(" · ");
}

function quotedOpening(opening?: string): string | null {
  if (!opening) return null;
  const trimmed = opening.trim();
  if (!trimmed) return null;
  const collapsed = trimmed.replace(/\s+/g, " ");
  const words = collapsed.split(" ");
  const firstSix = words.slice(0, 6);
  let text = firstSix.join(" ");
  text = text.replace(/[.,;:!?\s]+$/, "");
  const more = words.length > 6;
  return more ? `"${text}…"` : `"${text}"`;
}

export function checkGroups(
  checks: CutCheck[],
  max: number,
  opening?: string
): { toFix: string[]; passed: string[]; notChecked: string[] } {
  const toFix: string[] = [];
  const passed: string[] = [];
  const notChecked: string[] = [];

  const quoted = quotedOpening(opening);
  const prefix = quoted ? `The first line, ${quoted},` : "The first line";

  for (const c of checks) {
    if (c.state === "check" || c.state === "fail") {
      if (c.id === "length") {
        const secs = parseInt(c.note, 10);
        const over = secs - max;
        if (over > 0) {
          toFix.push(`${over} second${over === 1 ? "" : "s"} too long`);
        } else {
          toFix.push(`${c.label} (${c.note})`);
        }
      } else if (c.id === "opening") {
        const note = c.note;
        if (note === "It points back to something") {
          toFix.push(`${prefix} carries on from something said before, so a new viewer won't follow it. Start on a line that makes sense by itself.`);
        } else if (note === "It does not say what it is about") {
          toFix.push(`${prefix} doesn't say what the video is about. Start on a line that names it.`);
        } else if (/^(Starts|Begins) with "(.*)"$/.test(note)) {
          const match = note.match(/^(Starts|Begins) with "(.*)"$/)
          const word = match ? match[2] : "this"
          toFix.push(`${prefix} starts with "${word}", and a new viewer can't tell what that means yet. Start on a line that names it.`);
        } else {
          let n = note;
          if (n.startsWith("Starts")) {
            n = "starts" + n.slice(6);
          }
          toFix.push(`The opening ${n}`);
        }
      } else if (c.id === "sentences") {
        toFix.push(c.note);
      } else {
        if (c.label === "No banned words said" && !c.note) {
          toFix.push("A piece says a word TikTok may not like. Change that piece to leave the word out.");
        } else if (c.label === "No prices" && !c.note) {
          toFix.push("A piece says a price. Change that piece to leave the price out.");
        } else if (c.note) {
          toFix.push(`${c.label}: ${c.note}`);
        } else {
          toFix.push(c.label);
        }
      }
    } else if (c.state === "pass") {
      passed.push(c.label);
    } else if (c.state === "notChecked") {
      if (c.id === "picture") {
        notChecked.push("Pictures not checked");
      } else {
        notChecked.push(`${c.label} (not checked)`);
      }
    }
  }

  return { toFix, passed, notChecked };
}
