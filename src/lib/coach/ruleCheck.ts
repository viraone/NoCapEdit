import { looksLikeInterviewer } from "./closestLine";
import { statesResult } from "./statesResult";

export type RuleId = "interviewer" | "opening" | "long" | "price" | "health" | "proof" | "works" | "ending";

export type Broken = {
  id: RuleId;
  from: "yours" | "app";
  short: string;
  rule: string;
  here: string;
  locked: boolean;
};

export const ruleName: Record<RuleId, string> = {
  interviewer: "interviewer's introduction",
  opening: "Opening without product and result",
  long: "longer than 10 s",
  price: "names a price",
  health: "health or banned word",
  proof: "Proof states no result",
  works: "How it works does not say how it works",
  ending: "Ending gives no verdict",
};

export function brokenRules(
  piece: { words: string; seconds: number; label?: string; start?: number; end?: number },
  off?: readonly RuleId[],
  judged?: { start: number; end: number }[]
): Broken[] {
  const result: Broken[] = [];
  const words = piece.words;
  const seconds = piece.seconds;
  const label = piece.label;
  const offSet = new Set(off || []);

  // interviewer
  if (!offSet.has("interviewer") && looksLikeInterviewer(words)) {
    result.push({
      id: "interviewer",
      from: "yours",
      short: ruleName.interviewer,
      rule: "Use the customer's own voice only. Never use an interviewer's introduction or questions.",
      here: "It talks about the customer instead of being said by them (judged by the wording).",
      locked: false,
    });
  }

  // opening
  if (label === "Hook" || label === "Opening") {
    const namesProduct = /purrified|purifier|filter|this (little )?(thing|unit|device)/i.test(words);
    const saysWorks = /\b(works|worked|stops|stopped|removes|removed|eliminates|eliminated|gets rid of|got rid of|takes care of|took care of|neutralizes|neutralized|gone|no more)\b/i.test(words);

    if (!namesProduct || !saysWorks) {
      let here = "";
      if (!namesProduct && !saysWorks) {
        here = "It does not name the product. It does not say the product works.";
      } else if (!namesProduct) {
        here = "It does not name the product.";
      } else {
        here = "It does not say the product works.";
      }

      if (!offSet.has("opening")) {
        result.push({
          id: "opening",
          from: "yours",
          short: ruleName.opening,
          rule: "The Opening names the product and says it works.",
          here,
          locked: false,
        });
      }
    }
  }

  // proof
  if (
    !offSet.has("proof") &&
    label === "Proof" &&
    typeof piece.start === "number" &&
    typeof piece.end === "number"
  ) {
    const pieceStart = piece.start;
    const pieceEnd = piece.end;
    const states = statesResult(words);
    let overlaps = false;

    const linesToCheck = judged;
    if (!states && linesToCheck) {
      for (const line of linesToCheck) {
        const overlapStart = Math.max(pieceStart, line.start);
        const overlapEnd = Math.min(pieceEnd, line.end);
        const overlapLen = Math.max(0, overlapEnd - overlapStart);
        const pieceLen = pieceEnd - pieceStart;
        const lineLen = line.end - line.start;
        const shorter = Math.min(pieceLen, lineLen);
        if (shorter > 0 && overlapLen > shorter / 2) {
          overlaps = true;
          break;
        }
      }
    }

    if (!states && !overlaps) {
      result.push({
        id: "proof",
        from: "yours",
        short: ruleName.proof,
        rule: "Proof says the result out loud. A chore, worry or complaint is not Proof, even if it is happening now.",
        here: "It states no result (judged by Qwen and by the wording).",
        locked: false,
      });
    }
  }

  // works and ending
  if (
    (label === "How it works" || label === "Ending") &&
    typeof piece.start === "number" &&
    typeof piece.end === "number" &&
    judged !== undefined
  ) {
    const id: RuleId = label === "How it works" ? "works" : "ending";
    if (!offSet.has(id)) {
      const pieceStart = piece.start;
      const pieceEnd = piece.end;
      let overlaps = false;

      for (const line of judged) {
        const overlapStart = Math.max(pieceStart, line.start);
        const overlapEnd = Math.min(pieceEnd, line.end);
        const overlapLen = Math.max(0, overlapEnd - overlapStart);
        const pieceLen = pieceEnd - pieceStart;
        const lineLen = line.end - line.start;
        const shorter = Math.min(pieceLen, lineLen);
        if (shorter > 0 && overlapLen > shorter / 2) {
          overlaps = true;
          break;
        }
      }

      if (!overlaps) {
        result.push({
          id,
          from: "yours",
          short: ruleName[id],
          rule: "Each part does its own job. If no line does it, say so.",
          here: "Qwen did not find that this line does it.",
          locked: false,
        });
      }
    }
  }

  // long
  if (!offSet.has("long") && seconds > 10.5) {
    result.push({
      id: "long",
      from: "app",
      short: ruleName.long,
      rule: "Keep each piece under 10 seconds.",
      here: `This piece is ${Math.round(seconds)} seconds.`,
      locked: false,
    });
  }

  // price
  if (/\$\s?\d|\b\d+(\.\d+)?\s*(dollars|bucks)\b/i.test(words)) {
    result.push({
      id: "price",
      from: "yours",
      short: ruleName.price,
      rule: "No prices in a video.",
      here: "It says a price.",
      locked: true,
    });
  }

  // health
  const healthMatch = words.match(/\b(health|healthy|allerg\w*|asthma|medical|antimicrobial|chemicals?|gases|toxic|non-toxic)\b/i);
  if (!offSet.has("health") && healthMatch) {
    result.push({
      id: "health",
      from: "yours",
      short: ruleName.health,
      rule: "Honest claims only. No health, allergy, asthma, or medical claims.",
      here: `It says "${healthMatch[0]}".`,
      locked: false,
    });
  }

  return result;
}
