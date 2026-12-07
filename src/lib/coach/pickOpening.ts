export type OpeningRow = { id: string; level: "weak" | "okay" | "strong"; good: number; bad: number; cutsPromise: boolean };

const levelRank = { weak: 0, okay: 1, strong: 2 };
const levelName = { weak: "Weak", okay: "Okay", strong: "Strong" };

function isBetter(a: OpeningRow, b: OpeningRow): boolean {
  if (levelRank[a.level] !== levelRank[b.level]) return levelRank[a.level] > levelRank[b.level];
  if (a.bad !== b.bad) return a.bad < b.bad;
  return a.good > b.good;
}

export function pickOpening(rows: OpeningRow[]): { id: string; why: string } | null {
  const now = rows.find(r => r.id === "now");
  if (!now) return null;

  const others = rows.filter(r => r.id !== "now");
  if (others.length === 0) return null;

  const safeOthers = others.filter(r => !r.cutsPromise);
  if (safeOthers.length > 0) {
    let best = safeOthers[0];
    for (let i = 1; i < safeOthers.length; i++) {
      if (isBetter(safeOthers[i], best)) {
        best = safeOthers[i];
      }
    }

    if (isBetter(best, now)) {
      if (best.level === now.level && best.bad === now.bad) {
        return { id: best.id, why: "Scores better than your opening now: more checks pass." };
      }
      return {
        id: best.id,
        why: `Scores better than your opening now: ${levelName[best.level]} with ${best.bad} to fix, against ${levelName[now.level]} with ${now.bad}.`
      };
    }
  }

  const riskyOthers = others.filter(r => r.cutsPromise);
  const anyRiskyBetter = riskyOthers.some(r => isBetter(r, now));

  if (anyRiskyBetter) {
    return { id: "now", why: "Keep your opening: the higher-scoring one cuts the line your reel is about." };
  }

  return { id: "now", why: "Keep your opening: none of the others scores higher." };
}
