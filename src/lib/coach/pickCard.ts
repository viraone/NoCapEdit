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

export function checkGroups(
  checks: CutCheck[],
  max: number
): { toFix: string[]; passed: string[]; notChecked: string[] } {
  const toFix: string[] = [];
  const passed: string[] = [];
  const notChecked: string[] = [];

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
        let note = c.note;
        if (note.startsWith("Starts")) {
          note = "starts" + note.slice(6);
        }
        toFix.push(`The opening ${note}`);
      } else if (c.id === "sentences") {
        toFix.push(c.note);
      } else {
        if (c.note) {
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
