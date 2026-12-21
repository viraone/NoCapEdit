import { isPromiseText } from "./promiseRule";

const FALSE_PATTERNS: string[] = [];

const TRUE_PATTERNS = [
  "surprised",
  "results",
  "difference",
  "eradicat",
  "no smell",
  "no more smell",
  "no odor",
  "no more odor",
  "used to stink",
  "used to smell",
  "we've had it"
];

export function statesResult(text: string): boolean {
  let normalized = text.toLowerCase();
  normalized = normalized.replace(/[\u2018\u2019]/g, "'");

  if (isPromiseText(normalized)) {
    return false;
  }

  for (const pattern of FALSE_PATTERNS) {
    if (normalized.includes(pattern)) {
      return false;
    }
  }

  for (const pattern of TRUE_PATTERNS) {
    if (normalized.includes(pattern)) {
      return true;
    }
  }

  // Check for "noticeable" or "noticed" but not "not noticeable"/"not noticed"
  if (/\bnoticeable\b/.test(normalized) && !/\bnot noticeable\b/.test(normalized)) {
    return true;
  }
  if (/\bnoticed\b/.test(normalized) && !/\bnot noticed\b/.test(normalized)) {
    return true;
  }

  // Check for can't / cannot / couldn't (optionally "even") + smell or tell
  const cantSmellTellRegex = /\b(can't|cannot|couldn't)\b(\s+even)?\s+(smell|tell)\b/;
  if (cantSmellTellRegex.test(normalized)) {
    return true;
  }

  // Check for doesn't / does not / don't / do not / didn't + smell or stink
  const dontSmellStinkRegex = /\b(doesn't|does not|don't|do not|didn't)\b\s+(smell|stink)\b/;
  if (dontSmellStinkRegex.test(normalized)) {
    return true;
  }

  // Check for "no longer smell(s)" or "no longer stink(s)"
  const noLongerRegex = /\bno longer\s+(smells?|stinks?)\b/;
  if (noLongerRegex.test(normalized)) {
    return true;
  }

  // Check for smell/odor/stink + is/was/has + (completely) "gone"
  const goneRegex = /\b(smell|odor|stink)\b\s+(is|was|has)\s+(completely\s+)?gone\b/;
  if (goneRegex.test(normalized)) {
    return true;
  }

  return false;
}
