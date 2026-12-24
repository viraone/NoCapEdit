export function respell(
  cues: { text: string; words?: { text: string }[] }[],
  from: string,
  to: string
): number {
  const fromWords = from.split(/\s+/).filter(Boolean);
  const toWords = to.split(/\s+/).filter(Boolean);
  if (fromWords.length !== toWords.length) {
    return 0;
  }

  const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const bareFrom = fromWords.map(bare);

  const tokens: string[] = [];
  const positions: { cue: number; token: number }[] = [];

  cues.forEach((cue, cueIdx) => {
    const cueTokens = cue.words
      ? cue.words.map((w) => w.text)
      : cue.text.split(/\s+/).filter(Boolean);
    cueTokens.forEach((t, tokenIdx) => {
      tokens.push(t);
      positions.push({ cue: cueIdx, token: tokenIdx });
    });
  });

  const changed = new Map<number, string>();
  let count = 0;

  for (let i = 0; i <= tokens.length - fromWords.length; i++) {
    let matches = true;
    for (let j = 0; j < fromWords.length; j++) {
      if (bare(tokens[i + j]) !== bareFrom[j]) {
        matches = false;
        break;
      }
    }
    if (!matches) {
      continue;
    }

    let anyDiff = false;
    for (let j = 0; j < fromWords.length; j++) {
      const old = tokens[i + j];
      const lead = old.match(/^[^A-Za-z0-9]*/)![0];
      const tail = old.match(/[^A-Za-z0-9]*$/)![0];
      const newToken = lead + toWords[j] + tail;
      if (newToken !== old) {
        anyDiff = true;
      }
      changed.set(i + j, newToken);
    }
    if (anyDiff) {
      count++;
    }
  }

  const changedCues = new Set<number>();

  changed.forEach((newToken, flatIdx) => {
    const pos = positions[flatIdx];
    const cue = cues[pos.cue];
    if (cue.words) {
      cue.words[pos.token].text = newToken;
    }
    tokens[flatIdx] = newToken;
    changedCues.add(pos.cue);
  });

  changedCues.forEach((cueIdx) => {
    const cue = cues[cueIdx];
    const cueTokens = cue.words
      ? cue.words.map((w) => w.text)
      : tokens.filter((_, k) => positions[k].cue === cueIdx);
    cue.text = cueTokens.join(" ");
  });

  return count;
}
