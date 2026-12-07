/**
 * The desktop app's queue of scheduled Instagram Stories (desktop/scheduleHost.mjs). The app, not
 * this page, keeps the queue and posts at the set time, so it works with the window closed.
 */
import type { StorySlot } from "@/lib/phone/phoneBridge";
import type { Flyer } from "./flyer";

export type ScheduleStatus = "scheduled" | "posting" | "sharing" | "shared" | "needsYou" | "missed";

export interface ScheduleOptions {
  mute: boolean;
  /** Typed with Instagram's Text tool: plain keyboard characters only. */
  overlay: string;
  overlayAt: StorySlot;
  linkUrl: string;
  linkLabel: string;
  linkAt: StorySlot;
  /** Where the user dragged the link sticker in the preview, as fractions of the frame, or null. */
  linkPos?: { x: number; y: number } | null;
  music: { title: string; artist: string } | null;
  /** Usernames without "@", mentioned after posting; their names do not show on the Story. */
  mentions: string[];
  caption?: string;
  location?: string;
}

/** What the user chose in the form. `at` is milliseconds since 1970. */
export interface ScheduleWanted {
  at: number;
  audience: "story" | "close";
  /** The exact name of a Highlight to add the Story to after it is shared, or "". */
  highlight: string;
  options: ScheduleOptions;
  /** A flyer post to the feed; Stories have no kind. */
  kind?: "post";
}

export interface ScheduledItem extends ScheduleWanted {
  id: string;
  /** The picked file's name. */
  name: string;
  source: "picture" | "video";
  status: ScheduleStatus;
  /** Why it needs the user, or was missed. */
  note: string;
  /** What was done, and what did not happen. */
  details: string[];
  /** Share may have been tapped without the app learning what happened: check Instagram first. */
  maybePosted: boolean;
  createdAt: number;
  finishedAt: number | null;
  /** A small picture of it, as a data: address, or "". */
  thumb: string;
  /** When true, the app re-schedules the next occurrence after it is shared. */
  repeat?: boolean;
  /** True once the repeat has already been queued, so it is not queued twice. */
  repeated?: boolean;
  /** The open project whose video this Story uses, or null. */
  project?: ScheduleProjectRef | null;
  /** The last rehearsal run for this item, or null. */
  rehearsal?: ScheduleRehearsal | null;
  /** The numbers read from Instagram after posting, or null. */
  results?: StoryResults | null;
  /** A flyer post to the feed; Stories have no kind. */
  kind?: "post";
}

export interface ScheduleState {
  items: ScheduledItem[];
  paused: boolean;
  /** The id of the Story being posted right now. */
  running: string | null;
  /** What the phone is doing for it, e.g. "Adding the link sticker". */
  step: string;
  /** Saved weekly templates the user can schedule from. */
  templates?: ScheduleTemplate[];
  /** The id of the item being rehearsed right now, or null. */
  rehearsing?: string | null;
  /** Whether tomorrow's Stories are rehearsed at 8 PM. */
  nightly?: boolean;
}

/** A picked file the app has copied (and, for a picture, made into a short video), not yet scheduled. */
export interface ScheduleDraft {
  draftId: string;
  name: string;
  source: "picture" | "video";
  thumb: string;
}

export type ScheduleResult = { ok: true } | { ok: false; why: string };

/** The numbers read from Instagram for a posted Story. */
export interface StoryResults {
  /** When the numbers were read, milliseconds since 1970. */
  at: number;
  /** When the Story was posted, milliseconds since 1970. */
  postedAt: number;
  numbers: {
    views?: number;
    viewers?: number;
    likes?: number;
    replies?: number;
    shares?: number;
    linkClicks?: number;
    profileVisits?: number;
  };
}

export interface ScheduleRehearsal {
  at: number;
  ok: boolean;
  notes: string[];
}

export interface ScheduleProjectRef {
  id: string;
  stamp: number;
}

export interface ScheduleTemplate {
  id: string;
  name: string;
  /** 0 Sunday .. 6 Saturday. */
  weekday: number;
  /** "HH:MM". */
  time: string;
  audience: "story" | "close";
  highlight: string;
  options: ScheduleOptions;
}

export interface ScheduleReady {
  running: boolean;
  instagram: boolean;
  onPower: boolean;
}

export interface ScheduleBridge {
  state(): Promise<ScheduleState>;
  /** Opens the Mac's file window. Null when it was cancelled. Throws with a plain message. */
  pick(): Promise<ScheduleDraft | null>;
  /** Starts handing over the open project's video. Returns the upload's id. */
  begin(): Promise<string>;
  write(id: string, data: Uint8Array): Promise<void>;
  /** The app makes its Story copy of the handed-over video and returns it as a draft. */
  fromUpload(id: string, name: string): Promise<ScheduleDraft>;
  /** Throws away a picked file that was not scheduled. */
  discard(draftId: string): Promise<void>;
  add(draftId: string, wanted: ScheduleWanted): Promise<ScheduleResult>;
  change(id: string, wanted: ScheduleWanted): Promise<ScheduleResult>;
  remove(id: string): Promise<ScheduleResult>;
  postNow(id: string): Promise<ScheduleResult>;
  /** 15 minutes later. */
  postpone(id: string): Promise<ScheduleResult>;
  setPaused(paused: boolean): Promise<void>;
  /** Stops the Story being posted, if Share has not been tapped yet. */
  stop(): Promise<void>;
  /** Keeps a Story from being posted while the user has it open. Refused once it is being posted. */
  hold(id: string): Promise<ScheduleResult>;
  /** Lets it go again. If its time came meanwhile, it needs the user instead of posting by itself. */
  release(id: string): Promise<void>;
  /** Runs the item through the phone without posting it, to check it works. */
  rehearse(id: string): Promise<ScheduleResult>;
  /** Whether the app can post right now. */
  ready(): Promise<ScheduleReady>;
  /** The Highlight names on the user's Instagram profile; count = how many Highlights carry that name. */
  highlights(): Promise<{ ok: true; names: { name: string; count: number }[] } | { ok: false; why: string }>;
  /** Does the link sticker's address open. */
  checkLink(url: string): Promise<{ state: "ok" | "broken" | "unknown"; note: string }>;
  /** Rehearse tomorrow's Stories at 8 PM. */
  setNightly(on: boolean): Promise<void>;
  /** Is DeepSeek set up. */
  flyerReady(): Promise<boolean>;
  readFlyer(id: string): Promise<{ ok: true; flyer: Flyer } | { ok: false; why: string }>;
  /** Sets the repeat flag and, when given, the project this item uses. */
  setMeta(id: string, meta: { repeat: boolean; project?: ScheduleProjectRef }): Promise<void>;
  /** Copies an item's settings into a fresh draft, or null when there is nothing to copy. */
  duplicate(id: string): Promise<ScheduleDraft | null>;
  /** Replaces an item's video with a draft's, tied to a project. */
  swapVideo(id: string, draftId: string, project: ScheduleProjectRef): Promise<ScheduleResult>;
  /** Reads the numbers from Instagram for a posted Story, only when asked. */
  results(id: string): Promise<ScheduleResult>;
  /** Saves or updates a weekly template. */
  saveTemplate(template: ScheduleTemplate): Promise<ScheduleResult>;
  /** Deletes a saved template. */
  removeTemplate(id: string): Promise<void>;
  /** One listener: called with the new state after every change. */
  onChange(fn: ((state: ScheduleState) => void) | null): void;
  /** One listener: the app asks for the Schedule window (its menu, or a notification was clicked). */
  onShow(fn: (() => void) | null): void;
}

/** The queue, in the desktop app; null on the website. */
export function scheduleBridge(): ScheduleBridge | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { nocapDesktop?: { schedule?: ScheduleBridge } }).nocapDesktop?.schedule ?? null;
}

const CHUNK_BYTES = 8 * 1024 * 1024;

/** Hands a video to the desktop app in pieces. Nothing is left behind when it fails or is stopped. */
export async function uploadForSchedule(
  api: Pick<ScheduleBridge, "begin" | "write" | "fromUpload" | "discard">,
  video: Blob,
  name: string,
  signal: AbortSignal,
): Promise<ScheduleDraft> {
  const stopped = () => new DOMException("Stopped.", "AbortError");
  if (signal.aborted) throw stopped();
  const id = await api.begin();
  try {
    for (let offset = 0; offset < video.size; offset += CHUNK_BYTES) {
      if (signal.aborted) throw stopped();
      await api.write(id, new Uint8Array(await video.slice(offset, offset + CHUNK_BYTES).arrayBuffer()));
    }
    const draft = await api.fromUpload(id, name);
    if (signal.aborted) throw stopped();
    return draft;
  } catch (err) {
    await api.discard(id).catch(() => undefined);
    throw err;
  }
}
