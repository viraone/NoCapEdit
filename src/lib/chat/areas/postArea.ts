import { type VideoProject } from "@/lib/models/project";
import { type AreaResult } from "@/lib/chat/areas/shared";
import { isTikTok } from "@/lib/coach/audience";
import { loadStoryChoices } from "@/lib/phone/storyChoices";

/** Posting from the chat: a Story, now, through the Story window. Nothing here taps the phone. */
export const POST_TYPES: readonly string[] = ["post_story", "post_reel"];
export const POST_ACTIONS: readonly string[] = ["post_story", "post_reel"];

export type PostChange =
  | { type: "post_story"; summary: string; words: string | null; song: { title: string; artist: string } | null }
  | { type: "post_reel"; summary: string; caption: string };

export const CAPTION_MAX = 1000;

/** A Reel, now, through the Post / Reel window. */
function planReel(e: Record<string, unknown>): AreaResult<PostChange> {
  const caption = typeof e.caption === "string" ? e.caption.trim() : "";
  if (caption.length > CAPTION_MAX) {
    return { refused: `The caption can be up to ${CAPTION_MAX} characters from the chat.` };
  }
  // The phone can only type plain keyboard characters (a new line is fine).
  if (/[^\x20-\x7E\n]/.test(caption)) return { refused: "Use plain keyboard characters for the caption." };
  const summary =
    `POST to Instagram as a Reel now, on your real account, ${caption ? `with the caption "${caption}"` : "with no caption"}. ` +
    "The Post / Reel window opens, runs it with your saved location, counts down and shares (to Facebook and " +
    'Threads too if Instagram has "Also share on" switched on). Press Stop or Cancel there to hold it.';
  return { change: { type: "post_reel", summary, caption } };
}

export const WORDS_MAX = 80;

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

export function planPost(project: VideoProject, e: Record<string, unknown>): AreaResult<PostChange> {
  if (e.type !== "post_story" && e.type !== "post_reel") return null;
  if (project.clips.length === 0) return { refused: "There is no video to post yet." };
  if (isTikTok(project)) {
    return { refused: "This video is set up for TikTok, so the chat does not post it to Instagram." };
  }
  if (e.type === "post_reel") return planReel(e);
  const words = text(e.words);
  const title = text(e.song);
  const artist = text(e.artist);
  if ((title === "") !== (artist === "")) return { refused: "A song needs both its title and its artist." };
  if (words.length > WORDS_MAX) {
    return { refused: `The words on the picture can be up to ${WORDS_MAX} characters.` };
  }
  // The phone can only type plain keyboard characters.
  if (/[^\x20-\x7E]/.test(words + title + artist)) {
    return { refused: "Use plain keyboard characters for the words and the song." };
  }
  const parts = ["POST to Instagram as a Story now, on your real account"];
  if (title) parts.push(`with the song "${title}" by ${artist}`);
  if (words) parts.push(`with the words "${words}"`);
  const saved = loadStoryChoices();
  const hasSavedSong = saved.musicTitle.trim() !== "" && saved.musicArtist.trim() !== "";
  const baked = project.music && !title && !hasSavedSong ? " Instagram may silence the music inside this video; name a song to add it from Instagram instead." : "";
  const summary =
    `${parts.join(", ")}. The Story window opens, runs it with your saved link, Highlight and song ` +
    `choices, counts down and shares. Press Stop or Cancel there to hold it.${baked}`;
  return {
    change: { type: "post_story", summary, words: words || null, song: title ? { title, artist } : null },
  };
}

export function applyPost(draft: VideoProject, change: PostChange): boolean {
  void draft;
  void change;
  return false;
}
