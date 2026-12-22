/** TikTok takes at most 5 hashtags on a post (since August 2025): a sixth is typed without its "#". */
export const TIKTOK_MAX_HASHTAGS = 5;

/**
 * Splits a hashtag line into what TikTok will take and what is left out: the first 5 hashtags stay,
 * in order, together with any word that is not a hashtag; every later hashtag is `left`.
 */
export function tiktokTags(hashtags: string): { kept: string; left: string[] } {
  const kept: string[] = [];
  const left: string[] = [];
  let count = 0;
  for (const word of hashtags.split(/\s+/).filter(Boolean)) {
    if (!word.startsWith("#")) kept.push(word);
    else if (count++ < TIKTOK_MAX_HASHTAGS) kept.push(word);
    else left.push(word);
  }
  return { kept: kept.join(" "), left };
}
