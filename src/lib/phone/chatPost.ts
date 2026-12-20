import { create } from "zustand";

/**
 * A post the chat was asked for. It is set only when the user presses Apply on the chat's card.
 * The Instagram tool opens the window on the video as it is now and only then allows the request;
 * the Story or Post / Reel window takes it once, so one Apply can never start two runs.
 */
export type ChatStory = {
  kind: "story";
  /** Text on the picture, or null for none. */
  words: string | null;
  /** Music from Instagram, or null for none. */
  song: { title: string; artist: string } | null;
};
export type ChatReel = { kind: "reel"; caption: string };
export type ChatPost = ChatStory | ChatReel;
export type ChatPostRequest = ChatPost & { at: number; allowedAt?: number };

/** A request older than this when the Instagram tool first sees it is thrown away, never run. */
export const CHAT_POST_FRESH_MS = 10_000;
/** An allowed request that no window took within this time is thrown away, never run later. */
export const CHAT_POST_TAKE_MS = 3_000;

type State = {
  request: ChatPostRequest | null;
  ask: (post: ChatPost, now?: number) => void;
  /** The Instagram tool: its window is open on the right video, so the window may take this one. */
  allow: (request: ChatPostRequest, now?: number) => void;
  /** Hands an allowed request over and forgets it. Null when there is none of that kind. */
  take: <K extends ChatPost["kind"]>(kind: K, now?: number) => Extract<ChatPost, { kind: K }> | null;
  drop: () => void;
};

export const useChatPost = create<State>((set, get) => ({
  request: null,
  ask: (post, now = Date.now()) => set({ request: { ...post, at: now } }),
  allow: (request, now = Date.now()) => {
    if (get().request === request) set({ request: { ...request, allowedAt: now } });
  },
  take: <K extends ChatPost["kind"]>(kind: K, now: number = Date.now()) => {
    const r = get().request;
    if (!r || r.kind !== kind || r.allowedAt === undefined) return null;
    set({ request: null });
    if (now - r.allowedAt < 0 || now - r.allowedAt > CHAT_POST_TAKE_MS) return null;
    const { at, allowedAt, ...post } = r;
    void at;
    void allowedAt;
    return post as Extract<ChatPost, { kind: K }>;
  },
  drop: () => set({ request: null }),
}));

/** True while a request is new enough for the Instagram tool to act on. */
export function isFreshPost(at: number, now: number = Date.now()): boolean {
  return now - at >= 0 && now - at <= CHAT_POST_FRESH_MS;
}
