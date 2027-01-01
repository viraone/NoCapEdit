import { createProject } from "@/lib/models/project";
import { saveProject, getProject, deleteProject, requestPersistentStorage } from "@/lib/storage/db";
import { importVideo, updateProjectThumbnail } from "@/lib/media/import";
import { tiktokVideoSrc, type TiktokVideoItem } from "@/lib/tiktok/videosBridge";
import { whileBusy } from "@/lib/utils/busy";

const STORAGE_KEY = "reelflow.tiktokEdits";

function readMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
    return {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage failures
  }
}

function makeName(item: TiktokVideoItem): string {
  const raw = item.caption || item.firstLine || "";
  const collapsed = raw.replace(/\s+/g, " ").trim();
  const cut = collapsed.slice(0, 60);
  return cut || "TikTok video";
}

const inFlight = new Map<string, Promise<string>>();

export async function projectForTiktokVideo(item: TiktokVideoItem): Promise<string> {
  const existing = inFlight.get(item.id);
  if (existing) return existing;

  const promise = (async () => {
    const map = readMap();
    const projectId = map[item.id];
    if (projectId) {
      const found = await getProject(projectId);
      if (found) return projectId;
    }

    return whileBusy(async () => {
      const url = tiktokVideoSrc(item.id);
      if (!url) throw new Error("This video's file could not be found.");
      const res = await fetch(url);
      if (!res.ok) throw new Error("This video's file could not be found.");
      const blob = await res.blob();
      const file = new File([blob], `tiktok-${item.id}.mp4`, { type: "video/mp4" });

      const name = makeName(item);
      const project = createProject({ name, formatId: "tiktok" });
      await saveProject(project);
      try {
        const { clip, blob: clipBlob } = await importVideo(file, project.id);
        project.clips.push(clip);
        await updateProjectThumbnail(project.id, clipBlob, Math.min(1, clip.duration / 2));
        await saveProject(project);
      } catch (e) {
        await deleteProject(project.id).catch(() => undefined);
        throw e;
      }
      await requestPersistentStorage();

      const freshMap = readMap();
      freshMap[item.id] = project.id;
      writeMap(freshMap);
      return project.id;
    });
  })();

  inFlight.set(item.id, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(item.id);
  }
}
