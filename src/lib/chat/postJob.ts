import { useEditor } from "@/store/editorStore";
import { phoneBridge } from "@/lib/phone/phoneBridge";
import { useChatPost, type ChatPost } from "@/lib/phone/chatPost";

/**
 * The chat's "post a Story" after Apply: hand the request to the Instagram tool, which opens the
 * Story window and starts its usual run. The window keeps its countdown, its Stop and every check.
 */
function hand(post: ChatPost, notice: string): void {
  const s = useEditor.getState();
  if (!s.project) return;
  if (!phoneBridge()) {
    s.setNotice("Posting to Instagram works only in the desktop app.");
    return;
  }
  useChatPost.getState().ask(post);
  s.setTool("instagram");
  s.setNotice(notice);
}

export function postStoryNow(c: { words: string | null; song: { title: string; artist: string } | null }): void {
  hand({ kind: "story", words: c.words, song: c.song }, "Opening the Story window…");
}

/** The same for a Reel: the Post / Reel window runs it. */
export function postReelNow(c: { caption: string }): void {
  hand({ kind: "reel", caption: c.caption }, "Opening the Post / Reel window…");
}
