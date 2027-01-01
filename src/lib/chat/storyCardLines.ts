import type { StoryChoices } from "@/lib/phone/storyChoices";

export function storyCardLines(
  choices: StoryChoices,
  ask: { words: string | null; song: { title: string; artist: string } | null }
): string[] {
  const lines: string[] = [];

  // 1. Song
  const askSong = ask.song;
  const savedTitle = choices.musicTitle.trim();
  const savedArtist = choices.musicArtist.trim();
  const savedSong = savedTitle !== "" && savedArtist !== ""
    ? { title: savedTitle, artist: savedArtist }
    : null;
  const song = askSong ?? savedSong;

  if (song) {
    lines.push(`Song: "${song.title}" by ${song.artist}, with the video's own sound off`);
  } else if (choices.mute) {
    lines.push("Song: none, and the video's sound is off");
  } else {
    lines.push("Song: none added from Instagram");
  }

  // 2. Link
  const url = choices.linkUrl.trim();
  const label = choices.linkLabel.trim();
  const position = choices.linkAt;

  if (url) {
    let displayUrl = url;
    if (displayUrl.startsWith("http://")) {
      displayUrl = displayUrl.slice(7);
    } else if (displayUrl.startsWith("https://")) {
      displayUrl = displayUrl.slice(8);
    }
    if (displayUrl.endsWith("/")) {
      displayUrl = displayUrl.slice(0, -1);
    }

    if (label) {
      lines.push(`Link sticker: "${label}" to ${displayUrl} (${position})`);
    } else {
      lines.push(`Link sticker: to ${displayUrl} (${position})`);
    }
  } else {
    lines.push("Link sticker: none");
  }

  // 3. Words
  const words = ask.words;
  const overlayPosition = choices.overlayAt;

  if (words) {
    lines.push(`Words on the picture: "${words}" (${overlayPosition})`);
  } else {
    lines.push("Words on the picture: none");
  }

  // 4. Highlight
  const name = choices.addToHighlight ? choices.highlight.trim() : "";

  if (name) {
    if (choices.cover) {
      lines.push(`Highlight: adds to "${name}" and puts a new cover on it, which shows on your profile`);
    } else {
      lines.push(`Highlight: adds to "${name}"`);
    }
  } else {
    lines.push("Highlight: not added to one");
  }

  // 5. Audience
  if (choices.audience === "close") {
    lines.push("Shared with: Close Friends only");
  }

  return lines;
}
