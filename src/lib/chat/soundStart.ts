const STEP = 0.02;

/** The level in dB of the window `i`, or null when the window is not fully inside `samples`. */
function windowLevel(samples: Float32Array, size: number, i: number): number | null {
  if (i < 0 || (i + 1) * size > samples.length) return null;
  let sum = 0;
  for (let j = i * size; j < (i + 1) * size; j++) sum += samples[j] * samples[j];
  return 10 * Math.log10(sum / size + 1e-12);
}

/** Where the sound that is already playing at `at` begins: the end of the pause just before it, at most `back` seconds earlier. `at` itself when it already sits in a pause, or when no pause is found. */
export function soundStart(samples: Float32Array, rate: number, at: number, back = 0.5): number {
  const size = Math.round(rate * STEP);
  const k = Math.round(at / STEP);
  if (k < 3) return at;

  const levels: number[] = [];
  for (let i = k - 50; i <= k + 24; i++) {
    const level = windowLevel(samples, size, i);
    if (level !== null) levels.push(level);
  }
  if (levels.length < 10) return at;

  levels.sort((a, b) => a - b);
  const low = levels[Math.floor(levels.length / 10)];
  const peak = levels[levels.length - 1];
  // Never call "quiet" anything within 10 dB of the loudest sound: with little silence nearby, `low` is speech itself.
  const limit = Math.min(Math.max(low + 6, peak - 18), peak - 10);
  const isQuiet = (i: number): boolean => {
    const level = windowLevel(samples, size, i);
    return level !== null && level < limit;
  };

  if (isQuiet(k - 1) && isQuiet(k - 2)) return at;

  const floor = Math.max(0, k - Math.round(back / STEP));
  let count = 0;
  for (let i = k - 1; i >= floor; i--) {
    if (isQuiet(i)) {
      count += 1;
      if (count >= 3) {
        const result = Math.round((i + 2) * STEP * 100) / 100;
        return Math.max(0, Math.min(result, at));
      }
    } else {
      count = 0;
    }
  }

  return at;
}
