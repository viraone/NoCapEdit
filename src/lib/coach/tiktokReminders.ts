import type { VideoProject } from "@/lib/models/project";

export type ReminderId = "rights" | "claims" | "disclose" | "reviewCredit";
export type SpeakerKind = "me" | "review" | null;
export interface ReminderItem { id: ReminderId; text: string; reviewOnly?: boolean; }
export const REMINDERS: ReminderItem[] = [
  { id: "rights", text: "Store owns or has permission for this footage and anyone shown." },
  { id: "claims", text: "Real voice only, no unproven smell-gone proof, and current prices/guarantees." },
  { id: "disclose", text: "When posting: turn on Disclose commercial content, pick Your brand." },
  { id: "reviewCredit", text: "Credit the reviewer on screen and note any gift or payment in the caption.", reviewOnly: true },
];

const STORAGE_KEY = "reelflow.tiktokReminders";

interface Entry {
  footage: string;
  ticked: ReminderId[];
}

type Store = Record<string, Entry>;

function defaultStorage(): Pick<Storage, "getItem" | "setItem"> | undefined {
  if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  return undefined;
}

function readStore(storage?: Pick<Storage, "getItem">): Store {
  const store = storage ?? defaultStorage();
  if (!store) return {};
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Store;
  } catch {
    return {};
  }
}

function writeStore(store: Store, storage?: Pick<Storage, "getItem" | "setItem">): void {
  const target = storage ?? defaultStorage();
  if (!target) return;
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota / unavailable storage
  }
}

function isReminderId(v: unknown): v is ReminderId {
  return (
    v === "rights" ||
    v === "claims" ||
    v === "disclose" ||
    v === "reviewCredit"
  );
}

/**
 * The ids of every media asset that is seen or heard in the video (video/image
 * clips, and image or video overlays if the model has them), unique, sorted,
 * joined with ",". Moving, trimming, splitting or adding text must not change
 * it; adding or swapping a media file must.
 */
export function footageKey(project: VideoProject): string {
  const ids = new Set<string>();
  for (const clip of project.clips ?? []) {
    if (clip.assetId) ids.add(clip.assetId);
    if (clip.audioAssetId) ids.add(clip.audioAssetId);
  }
  for (const ov of project.overlays ?? []) {
    if ("assetId" in ov && ov.assetId) ids.add(ov.assetId);
  }
  for (const vo of project.voiceovers ?? []) {
    if (vo.assetId) ids.add(vo.assetId);
  }
  if (project.music?.assetId) ids.add(project.music.assetId);
  return [...ids].sort().join(",");
}

/**
 * Ticks saved for this project id, but ONLY if they were saved with the same
 * footageKey; otherwise [] (new footage must be confirmed again). Bad or
 * missing data -> [].
 */
export function tickedFor(project: VideoProject, storage?: Pick<Storage, "getItem">): ReminderId[] {
  const store = readStore(storage);
  const entry = store[project.id];
  if (!entry || typeof entry !== "object") return [];
  if (entry.footage !== footageKey(project)) return [];
  if (!Array.isArray(entry.ticked)) return [];
  const valid = entry.ticked.filter(isReminderId);
  return REMINDERS.map((r) => r.id).filter((id) => valid.includes(id));
}

/**
 * Starting from tickedFor(project), adds or removes id, saves
 * { footage: footageKey(project), ticked } for this project id, returns the new
 * list in REMINDERS order.
 */
export function setTick(
  project: VideoProject,
  id: ReminderId,
  on: boolean,
  storage?: Pick<Storage, "getItem" | "setItem">,
): ReminderId[] {
  const current = tickedFor(project, storage);
  const set = new Set(current);
  if (on) set.add(id);
  else set.delete(id);
  const ticked = REMINDERS.map((r) => r.id).filter((rid) => set.has(rid));
  const store = readStore(storage);
  store[project.id] = { footage: footageKey(project), ticked };
  writeStore(store, storage);
  return ticked;
}

export function visibleReminders(speaker: SpeakerKind = null): ReminderItem[] {
  if (speaker === "me") return REMINDERS.filter((r) => !r.reviewOnly);
  return REMINDERS;
}

/** How many reminders are still unticked. */
export function unticked(ticked: ReminderId[], speaker: SpeakerKind = null): number {
  const visible = visibleReminders(speaker);
  return visible.filter((r) => !ticked.includes(r.id)).length;
}
