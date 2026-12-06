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

export function canFixFromChat(fix: string): boolean {
  const lower = fix.toLowerCase();
  return !FORBIDDEN.some((re) => re.test(lower));
}
