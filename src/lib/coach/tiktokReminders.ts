import type { VideoProject } from "@/lib/models/project";

export type ReminderId =
  | "consent"
  | "rights"
  | "gift"
  | "disclose"
  | "realVoice"
  | "smellProof"
  | "creditReviewer"
  | "paidReviewer"
  | "priceCurrent";

export const REMINDERS: { id: ReminderId; text: string }[] = [
  { id: "consent", text: "Everyone shown on camera has agreed (or nobody is shown)" },
  { id: "rights", text: "The store owns this footage, or has permission to use it" },
  { id: "gift", text: "Not a gifted clip, or the caption says it was" },
  { id: "disclose", text: "When posting: turn on Disclose commercial content, pick Your brand" },
  { id: "realVoice", text: "Use your real voice. No AI voice or text-to-speech." },
  { id: "smellProof", text: "Smell can't be seen: don't use a before/after as proof the smell is gone." },
  { id: "creditReviewer", text: 'Credit the reviewer on screen, for example "Review: All About Cats".' },
  { id: "paidReviewer", text: "Say in the caption if the reviewer was paid or gifted." },
  { id: "priceCurrent", text: "Check the price and guarantee are current before they appear in the video." },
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
    v === "consent" ||
    v === "rights" ||
    v === "gift" ||
    v === "disclose" ||
    v === "realVoice" ||
    v === "smellProof" ||
    v === "creditReviewer" ||
    v === "paidReviewer" ||
    v === "priceCurrent"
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

/** How many reminders are still unticked. */
export function unticked(ticked: ReminderId[]): number {
  return REMINDERS.length - ticked.length;
}
