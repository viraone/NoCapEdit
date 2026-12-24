import { untypeable } from "@/lib/phone/reelChoices";
import { withCredit, type Voice } from "@/lib/coach/postVoice";
import { tiktokTags } from "@/lib/coach/tiktokTags";

/**
 * Builds the text for the Instagram Reel caption box: joins caption and hashtags with a blank
 * line, swaps curly quotes / long dashes / ellipsis / non-breaking space for their plain
 * keyboard equivalents, drops anything the phone cannot type, tidies whitespace, and cuts the
 * result to 2200 characters. The output always passes `typeableNote(...) === null`.
 */
export function sendCaption(words: { caption: string; hashtags: string }): string {
  const caption = words.caption.trim();
  const hashtags = words.hashtags.trim();

  let text: string;
  if (caption && hashtags) text = `${caption}\n\n${hashtags}`;
  else text = caption || hashtags;

  text = text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ");

  // Drop every remaining character the phone cannot type (emoji, accents, ...).
  const bad = untypeable(text);
  if (bad.length) {
    const drop = new Set(bad);
    text = Array.from(text)
      .filter((ch) => !drop.has(ch))
      .join("");
  }

  text = text
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+/g, " ")
    .trim();

  if (text.length > 2200) text = text.slice(0, 2200).trim();

  return text;
}

/**
 * The text to paste into TikTok's caption box: trimmed caption and trimmed hashtags joined by a
 * blank line, only one of them if the other is empty, "" if both are. Unlike sendCaption it keeps
 * emoji, accents and curly quotes.
 */
export function copyCaption(words: { caption: string; hashtags: string }): string {
  const caption = words.caption.trim();
  const hashtags = words.hashtags.trim();
  if (caption && hashtags) return `${caption}\n\n${hashtags}`;
  return caption || hashtags;
}

/**
 * The text copied and typed into TikTok, with the credit line the Ready to copy box shows.
 */
export function tiktokText(words: { caption: string; hashtags: string; voice: Voice }): string {
  return copyCaption({
    caption: withCredit(words.caption, words.voice),
    hashtags: tiktokTags(words.hashtags).kept,
  });
}
