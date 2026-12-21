/** An Ending gives a verdict: what the speaker makes of the product. A sign-off or a link ("visit us at...") is not one. */
export function looksLikeVerdict(words: string): boolean {
  const callToAction = /\b(visit|click|link|learn more|shop now|order now|use code|discount|sign up|subscribe|follow us|check out our|go to)\b|www\.|\.com\b/i;
  if (callToAction.test(words)) {
    return false;
  }

  const opinion = /\b(impressed|recommend|recommended|love|loved|worth|highly|overall|big fan|happy|glad|best|great|amazing|fantastic|game changer|would buy|buy again|works? (?:great|well)|so good)\b/i;
  if (opinion.test(words)) {
    return true;
  }

  return false;
}
