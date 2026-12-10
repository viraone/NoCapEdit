const VERBS = ['change', 'add', 'put', 'replace', 'show', 'use', 'set', 'update', 'swap', 'rewrite'];
const TARGETS = [
  'on-screen words',
  'on-screen text',
  'on screen words',
  'on screen text',
  'banner',
  'title',
  'headline',
  'text overlay',
];

const OPEN_QUOTES = ['\'', '"', '‘', '“'];
const CLOSE_QUOTES: Record<string, string> = {
  '\'': '\'',
  '"': '"',
  '‘': '’',
  '“': '”',
};

function hasVerb(fix: string): boolean {
  const lower = fix.toLowerCase();
  return VERBS.some((verb) => {
    const re = new RegExp(`\\b${verb}\\b`, 'i');
    return re.test(lower);
  });
}

function hasTarget(fix: string): boolean {
  const lower = fix.toLowerCase();
  return TARGETS.some((target) => lower.includes(target));
}

function hasQuotedPhrase(fix: string): boolean {
  const chars = [...fix];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (!OPEN_QUOTES.includes(ch)) continue;
    // Check opening quote is at start or after a space
    if (i !== 0 && chars[i - 1] !== ' ') continue;
    const closeChar = CLOSE_QUOTES[ch];
    // Find matching closing quote
    for (let j = i + 1; j < chars.length; j++) {
      if (chars[j] === closeChar) {
        // Check closing quote is at end or before a space or . , ! ? ; :
        if (j === chars.length - 1) return true;
        const next = chars[j + 1];
        if (next === ' ' || next === '.' || next === ',' || next === '!' || next === '?' || next === ';' || next === ':') {
          return true;
        }
      }
    }
  }
  return false;
}

function isAboutOpening(fix: string): boolean {
  // Find all time patterns like 0:00.0, 0:02, 1:15
  const timeRegex = /(\d+):(\d+)(?:\.(\d+))?/g;
  let match: RegExpExecArray | null;
  let firstTime: number | null = null;
  while ((match = timeRegex.exec(fix)) !== null) {
    const minutes = parseInt(match[1], 10);
    const seconds = parseInt(match[2], 10);
    const total = minutes * 60 + seconds;
    if (firstTime === null) {
      firstTime = total;
    }
  }
  if (firstTime === null) return true; // no time mentioned
  return firstTime < 3;
}

function isAddTitleFix(fix: string): boolean {
  return /\badd_title\b/i.test(fix);
}

export function isOpeningTitleFix(fix: string): boolean {
  if (isAddTitleFix(fix)) return true;
  return hasVerb(fix) && hasTarget(fix) && hasQuotedPhrase(fix) && isAboutOpening(fix);
}

export function oneTitleFix(
  fixes: string[],
  isDone: (fix: string) => boolean,
  titleChosen: boolean,
): string[] {
  const result: string[] = [];
  let anyTitleDone = false;
  let firstNonDoneTitleFix: string | null = null;

  // First pass: determine if any title fix is done and find the first non-done title fix
  for (const fix of fixes) {
    if (isOpeningTitleFix(fix)) {
      const done = isDone(fix);
      if (done) {
        anyTitleDone = true;
      } else if (firstNonDoneTitleFix === null) {
        firstNonDoneTitleFix = fix;
      }
    }
  }

  // Second pass: build result preserving original order
  for (const fix of fixes) {
    if (!isOpeningTitleFix(fix)) {
      result.push(fix);
      continue;
    }
    
    const done = isDone(fix);
    if (done) {
      result.push(fix);
    } else if (!titleChosen && !anyTitleDone) {
      // Keep only the first non-done title fix
      if (fix === firstNonDoneTitleFix) {
        result.push(fix);
      }
    }
  }

  return result;
}

export function chosenTitleOnScreen(appliedTitles: string[], onScreen: string[]): boolean {
  const normalize = (s: string): string => {
    return s.replace(/\s+/g, ' ').trim().toLowerCase();
  };

  const normalizedApplied = appliedTitles.map(normalize).filter((s) => s.length > 0);
  const normalizedOnScreen = onScreen.map(normalize).filter((s) => s.length > 0);

  for (const applied of normalizedApplied) {
    for (const screen of normalizedOnScreen) {
      if (screen.includes(applied)) {
        return true;
      }
    }
  }
  return false;
}
