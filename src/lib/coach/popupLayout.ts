import { lengthOf } from "@/lib/coach/spanParts";
import { clock } from "@/lib/coach/pickCard";

export function popupHeaderFacts(piece: { start: number; end: number; cuts?: { start: number; end: number }[] }): string {
  return `${Math.round(lengthOf(piece))} s \u00b7 starts at ${clock(piece.start)}`;
}

export function warningTagLabels(broken: readonly { short: string }[]): string[] {
  return broken
    .map((b) => b.short.trim())
    .filter((s) => s.length > 0)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1));
}

export function cardMetaLine(fromSeconds: number, facts: readonly string[]): { meta: string; warnings: string[]; notes: string[] } {
  const fromText = clock(fromSeconds);
  const lengthFact = facts.find((f) => /^\d+\s*s\s+long$/i.test(f.trim()) || f.trim().toLowerCase().endsWith("s long"));
  const meta = lengthFact ? `${fromText} \u00b7 ${lengthFact}` : fromText;

  const warnings: string[] = [];
  const notes: string[] = [];

  for (const f of facts) {
    if (f === lengthFact) {
      continue;
    }
    if (/^(?:no |breaks |longer |too |missing )/i.test(f.trim())) {
      warnings.push(f);
    } else {
      notes.push(f);
    }
  }

  return { meta, warnings, notes };
}

export function partRoleSentence(name: string): string {
  switch (name) {
    case "Opening":
      return "The first thing viewers hear. It decides if they keep watching.";
    case "How it works":
      return "Shows what the product does.";
    case "Worry":
      return "An honest downside, or a doubt viewers may have.";
    case "Proof":
      return "Why viewers should believe it.";
    case "Ending":
      return "The last thing they hear.";
    default:
      return "";
  }
}
