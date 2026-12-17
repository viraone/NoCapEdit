/**
 * IndexedDB driver. Everything the app persists (projects, source video/audio/
 * image blobs, waveform peaks, filmstrip thumbnails) lives here on the user's
 * device. There is no server.
 */
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { normalizeProject, remapAssetIds, type VideoProject } from "@/lib/models/project";
import { readHandle, type HandleLike, type AssetOffline } from "./assetHandle";
import { markWritten } from "./tabMarks";

export interface AssetRecord {
  id: string;
  projectId: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  createdAt: number;
  /** Present only for a linked asset; the stored `blob` is then an empty Blob. */
  handle?: HandleLike;
  /** Set only on records RETURNED by reads, when the linked file could not be opened right now; never written. */
  offline?: AssetOffline;
}

export interface PeaksRecord {
  assetId: string;
  /** Peak per bucket, 0..255. */
  peaks: Uint8Array;
  perSecond: number;
  duration: number;
}

export interface ThumbsRecord {
  assetId: string;
  sprite: Blob;
  count: number;
  frameWidth: number;
  frameHeight: number;
  duration: number;
}

export interface ProjectThumbRecord {
  projectId: string;
  blob: Blob;
}

export interface TranscriptCue {
  start: number;
  end: number;
  text: string;
  words?: { start: number; end: number; text: string }[];
}
export interface TranscriptRecord {
  projectId: string;
  /** What the words were made from (clips, language, model, caption rules). A different key means the words are out of date. */
  key: string;
  cues: TranscriptCue[];
  savedAt: number;
}

/** A named snapshot of a project the visitor saved on purpose ("Before the reshoot"). */
export interface VersionRecord {
  id: string;
  projectId: string;
  name: string;
  createdAt: number;
  /** The whole project as it was. Its media stays in the assets store, which cleanup leaves alone while a version uses it. */
  project: VideoProject;
}

interface ReelFlowDB extends DBSchema {
  projects: { key: string; value: VideoProject; indexes: { "by-updated": number } };
  versions: { key: string; value: VersionRecord; indexes: { "by-project": string } };
  assets: { key: string; value: AssetRecord; indexes: { "by-project": string } };
  peaks: { key: string; value: PeaksRecord };
  thumbs: { key: string; value: ThumbsRecord };
  projectThumbs: { key: string; value: ProjectThumbRecord };
  transcripts: { key: string; value: TranscriptRecord };
}

const DB_NAME = "reelflow";
const DB_VERSION = 3;

let dbPromise: Promise<IDBPDatabase<ReelFlowDB>> | null = null;

/** The open connection once getDb() has resolved, so a save can start synchronously (e.g. during pagehide). */
let openDb: Awaited<ReturnType<typeof openDB<ReelFlowDB>>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<ReelFlowDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const projects = db.createObjectStore("projects", { keyPath: "id" });
          projects.createIndex("by-updated", "updatedAt");
          const assets = db.createObjectStore("assets", { keyPath: "id" });
          assets.createIndex("by-project", "projectId");
          db.createObjectStore("peaks", { keyPath: "assetId" });
          db.createObjectStore("thumbs", { keyPath: "assetId" });
          db.createObjectStore("projectThumbs", { keyPath: "projectId" });
        }
        if (oldVersion < 2) {
          const versions = db.createObjectStore("versions", { keyPath: "id" });
          versions.createIndex("by-project", "projectId");
        }
        if (oldVersion < 3) {
          db.createObjectStore("transcripts", { keyPath: "projectId" });
        }
      },
      // Another tab running a newer build wants to upgrade: let go so it is not stuck waiting for this one.
      blocking() {
        openDb?.close();
        openDb = null;
        dbPromise = null;
      },
    });
    dbPromise.then((db) => (openDb = db)).catch(() => undefined);
  }
  return dbPromise;
}

// ---------- projects ----------

export async function listProjects(): Promise<VideoProject[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("projects", "by-updated");
  return all.reverse().map(normalizeProject);
}

export async function getProject(id: string): Promise<VideoProject | undefined> {
  const db = await getDb();
  const p = await db.get("projects", id);
  return p ? normalizeProject(p) : undefined;
}

export async function saveProject(project: VideoProject): Promise<void> {
  // With the connection already open, the put is issued before this function
  // yields, so it is queued even when the page is being torn down.
  const db = openDb ?? (await getDb());
  markWritten(project.id);
  await db.put("projects", project);
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDb();
  // Reels cut from this project go with it.
  const reels = (await db.getAll("projects")).filter((p) => p.sourceProjectId === id && p.id !== id);
  for (const r of reels) await deleteProject(r.id);
  const assets = await db.getAllKeysFromIndex("assets", "by-project", id);
  const versions = await db.getAllKeysFromIndex("versions", "by-project", id);
  const tx = db.transaction(["projects", "assets", "peaks", "thumbs", "projectThumbs", "versions", "transcripts"], "readwrite");
  await Promise.all([
    tx.objectStore("projects").delete(id),
    tx.objectStore("projectThumbs").delete(id),
    tx.objectStore("transcripts").delete(id),
    ...versions.map((v) => tx.objectStore("versions").delete(v)),
    ...assets.flatMap((a) => [
      tx.objectStore("assets").delete(a),
      tx.objectStore("peaks").delete(a),
      tx.objectStore("thumbs").delete(a),
    ]),
  ]);
  await tx.done;
  markWritten(id);
}

/** Copies a project together with its assets under a new id. */
export async function duplicateProject(id: string, newId: string, name: string): Promise<VideoProject | undefined> {
  const db = await getDb();
  const project = await db.get("projects", id);
  if (!project) return undefined;
  const assets = await db.getAllFromIndex("assets", "by-project", id);
  const idMap = new Map<string, string>();
  for (const a of assets) idMap.set(a.id, `${a.id}_${newId.slice(-6)}`);
  const remap = (assetId: string) => idMap.get(assetId) ?? assetId;
  const copy: VideoProject = remapAssetIds(
    { ...structuredClone(project), id: newId, name, createdAt: Date.now(), updatedAt: Date.now() },
    remap,
  );

  const tx = db.transaction(["projects", "assets", "peaks", "thumbs", "projectThumbs"], "readwrite");
  await tx.objectStore("projects").put(copy);
  for (const a of assets) {
    const nid = remap(a.id);
    await tx.objectStore("assets").put({ ...a, id: nid, projectId: newId });
    const peaks = await tx.objectStore("peaks").get(a.id);
    if (peaks) await tx.objectStore("peaks").put({ ...peaks, assetId: nid });
    const thumbs = await tx.objectStore("thumbs").get(a.id);
    if (thumbs) await tx.objectStore("thumbs").put({ ...thumbs, assetId: nid });
  }
  const thumb = await tx.objectStore("projectThumbs").get(id);
  if (thumb) await tx.objectStore("projectThumbs").put({ projectId: newId, blob: thumb.blob });
  await tx.done;
  return normalizeProject(copy);
}

// ---------- versions ----------

/** The project's saved versions, newest first. */
export async function listVersions(projectId: string): Promise<VersionRecord[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("versions", "by-project", projectId);
  return all.map((v) => ({ ...v, project: normalizeProject(v.project) })).sort((a, b) => b.createdAt - a.createdAt);
}

export async function putVersion(record: VersionRecord): Promise<void> {
  const db = await getDb();
  await db.put("versions", record);
}

export async function deleteVersion(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("versions", id);
}

// ---------- assets ----------

/**
 * Resolve a linked record's handle into a real blob. Records without a handle
 * are returned exactly as stored. Never prompts, never throws.
 */
async function resolveLinked(record: AssetRecord): Promise<AssetRecord> {
  if (!record.handle) return record;
  const result = await readHandle(record.handle);
  if ("file" in result) {
    return { ...record, blob: result.file };
  }
  return { ...record, blob: record.blob, offline: result.offline };
}

export async function putAsset(record: AssetRecord): Promise<void> {
  const db = await getDb();
  // Never persist `offline`: it is a read-time-only marker.
  const toStore = { ...record };
  delete toStore.offline;
  await db.put("assets", toStore);
}

export async function getAsset(id: string): Promise<AssetRecord | undefined> {
  const db = await getDb();
  const record = await db.get("assets", id);
  return record ? resolveLinked(record) : undefined;
}

export async function listProjectAssets(projectId: string): Promise<AssetRecord[]> {
  const db = await getDb();
  const records = await db.getAllFromIndex("assets", "by-project", projectId);
  return Promise.all(records.map(resolveLinked));
}

export async function deleteAsset(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(["assets", "peaks", "thumbs"], "readwrite");
  await Promise.all([
    tx.objectStore("assets").delete(id),
    tx.objectStore("peaks").delete(id),
    tx.objectStore("thumbs").delete(id),
  ]);
  await tx.done;
}

// ---------- caches ----------

export async function getPeaks(assetId: string) {
  return (await getDb()).get("peaks", assetId);
}
export async function putPeaks(record: PeaksRecord) {
  await (await getDb()).put("peaks", record);
}
export async function getTranscript(projectId: string) {
  return (await getDb()).get("transcripts", projectId);
}
export async function putTranscript(record: TranscriptRecord) {
  await (await getDb()).put("transcripts", record);
}
export async function getThumbs(assetId: string) {
  return (await getDb()).get("thumbs", assetId);
}
export async function putThumbs(record: ThumbsRecord) {
  await (await getDb()).put("thumbs", record);
}
export async function getProjectThumb(projectId: string) {
  return (await getDb()).get("projectThumbs", projectId);
}
export async function putProjectThumb(projectId: string, blob: Blob) {
  await (await getDb()).put("projectThumbs", { projectId, blob });
}

// ---------- storage info ----------

export async function storageEstimate(): Promise<{ usage: number; quota: number; persisted: boolean }> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
    return { usage: 0, quota: 0, persisted: false };
  }
  const est = await navigator.storage.estimate();
  let persisted = false;
  try {
    persisted = (await navigator.storage.persisted?.()) ?? false;
  } catch {
    persisted = false;
  }
  return { usage: est.usage ?? 0, quota: est.quota ?? 0, persisted };
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
