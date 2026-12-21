/**
 * The Opening rule's two tests, in one place. The pick card (brokenRules in ruleCheck.ts) and the "Closest
 * lines" box (openingRule.ts) both use them, so they can never disagree about the same line. The desktop
 * app's picker has a copy (ruleProduct and saysWorks in desktop/lib/openingLine.mjs);
 * desktopOpeningKeep.test.ts checks they agree.
 */
export function openingNamesProduct(words: string): boolean {
  return /purrified|purifier|filter|this (little )?(thing|unit|device)/i.test(words);
}

export function openingSaysWorks(words: string): boolean {
  return /\b(works|worked|stops|stopped|removes|removed|eliminates|eliminated|gets rid of|got rid of|takes care of|took care of|neutralizes|neutralized|gone|no more)\b/i.test(words);
}
