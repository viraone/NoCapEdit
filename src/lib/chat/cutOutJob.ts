import { useEditor } from "@/store/editorStore";
import { getAsset, putAsset } from "@/lib/storage/db";
import { removeImageBackground } from "@/lib/matte/matte";
import { uid } from "@/lib/utils/id";
import { nowMs } from "@/lib/utils/time";

export async function cutOutPictureNow(overlayId: string): Promise<void> {
  const store = useEditor.getState();
  if (!store.project) {
    return;
  }

  const project = store.project;
  const overlay = project.overlays.find((o) => o.id === overlayId && o.kind === "image");
  if (!overlay || overlay.kind !== "image") {
    return;
  }

  store.setNotice("Removing the picture's background…");

  try {
    const asset = await getAsset(overlay.assetId);
    if (!asset) {
      throw new Error("Image is missing");
    }

    const controller = new AbortController();
    const png = await removeImageBackground(
      asset.blob,
      (p) => {
        if (p.message) {
          store.setNotice(p.message);
        }
      },
      controller.signal,
    );

    const id = uid("asset");
    await putAsset({
      id,
      projectId: project.id,
      name: `${overlay.name} (cut-out).png`,
      type: "image/png",
      size: png.size,
      blob: png,
      createdAt: nowMs(),
    });

    store.registerAsset(id, png);

    store.update((p) => {
      const o = p.overlays.find((o) => o.id === overlayId);
      if (o && o.kind === "image") {
        o.assetId = id;
      }
    });

    store.setNotice("The picture's background is removed.");
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    store.setNotice(`Could not remove the background: ${message}`);
  }
}
