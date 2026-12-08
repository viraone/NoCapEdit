const FORBIDDEN: RegExp[] = [
  /\bcrop/,
  /\bzoom/,
  /\breframe/,
  /\bre-frame/,
  /\bpunch in/,
  /\bpunch-in/,
  /\bclose-up/,
  /\bcloseup/,
  /\bclose up/,
  /\bframing/,
  /\bfilter/,
  /\beffect/,
  /\btransition/,
  /\bsticker/,
  /\bcolour grade/,
  /\bcolor grade/,
  /\bslow motion/,
  /\bslow-mo/,
  /\bspeed up/,
  /\bspeed ramp/,
  /\bb-roll/,
  /\bframe\b/,
];

const VOLUME_BLOCK: RegExp[] = [
  /\bvolume\b/,
  /\blouder\b/,
  /\bquieter\b/,
  /\bloudness\b/,
  /\baudio level\b/,
  /\b(boost|raise|turn up|increase|amplify|normalise|normalize)\b.*\b(sound|audio|voice|mic)\b/,
];

function removeQuotedParts(text: string): string {
  // A quote starts with ' after a space or line start and ends with ' followed
  // by space, punctuation or line end. "video's" is not a quote.
  // Also removes "..." and curly “...” quoted parts.
  return text
    .replace(/(^|\s)'[^']*'(?=\s|[.,;:!?)]|$)/g, '$1')
    .replace(/(^|\s)"[^"]*"(?=\s|[.,;:!?)]|$)/g, '$1')
    .replace(/(^|\s)\u201C[^\u201D]*\u201D(?=\s|[.,;:!?)]|$)/g, '$1');
}

export function canFixFromChat(fix: string): boolean {
  let lower = fix.toLowerCase();
  lower = removeQuotedParts(lower);
  lower = lower.replace(/\b(first|opening|starting|last) frame\b/g, '');

  if (/\bmusic\b/.test(lower)) {
    return !FORBIDDEN.some((re) => re.test(lower));
  }

  if (VOLUME_BLOCK.some((re) => re.test(lower))) {
    return false;
  }

  return !FORBIDDEN.some((re) => re.test(lower));
}
