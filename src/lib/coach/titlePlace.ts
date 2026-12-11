import type { VideoProject, TextOverlay } from "@/lib/models/project";
import { checkTitleCover, titleBox } from "@/lib/coach/titleCoverCheck";
import { clearSpot } from "@/lib/coach/hookRules";

export async function clearOverlayY(
  project: VideoProject,
  urls: Record<string, string>,
  overlay: TextOverlay,
  timeoutMs = 20000
): Promise<number | null> {
  try {
    const coverPromise = checkTitleCover(project, urls);
    const timeoutPromise = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), timeoutMs)
    );
    const cover = await Promise.race([coverPromise, timeoutPromise]);

    if (cover?.kind !== "covered") return null;

    return clearSpot(
      (y) => titleBox(project, { ...overlay, y }, overlay.start),
      overlay.y,
      cover.faces
    );
  } catch {
    return null;
  }
}

export async function clearTitleY(
  project: VideoProject,
  urls: Record<string, string>,
  add: (draft: VideoProject) => void,
  timeoutMs = 20000
): Promise<number | null> {
  try {
    const copy = structuredClone(project);
    add(copy);

    const originalIds = new Set(project.overlays.map((o) => o.id));
    const newTitle = copy.overlays.find(
      (o): o is TextOverlay => o.kind === "text" && !originalIds.has(o.id)
    );
    if (!newTitle) return null;

    const coverPromise = checkTitleCover(copy, urls);
    const timeoutPromise = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), timeoutMs)
    );
    const cover = await Promise.race([coverPromise, timeoutPromise]);

    if (cover?.kind !== "covered") return null;

    return clearSpot(
      (y) => titleBox(copy, { ...newTitle, y }, newTitle.start),
      newTitle.y,
      cover.faces
    );
  } catch {
    return null;
  }
}

export function addTitleAt(
  draft: VideoProject,
  add: (draft: VideoProject) => void,
  y: number | null
): void {
  const before = new Set(draft.overlays.map((o) => o.id));
  add(draft);
  if (y === null) return;
  for (const ov of draft.overlays) {
    if (ov.kind === "text" && !before.has(ov.id)) {
      ov.y = y;
    }
  }
}
