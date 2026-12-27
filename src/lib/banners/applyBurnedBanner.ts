import { buildBannerOverlays, type BannerOverlaySpec } from "@/lib/banners/bannerOverlays";
import { putAsset } from "@/lib/storage/db";
import { nowMs } from "@/lib/utils/time";
import { useEditor } from "@/store/editorStore";

/**
 * Applies a burned-in banner by generating its PNG overlay,
 * saving it to IndexedDB, and adding both cover and text overlays
 * to the current project state.
 */
export async function applyBurnedBanner(
  projectId: string,
  spec: BannerOverlaySpec
): Promise<{ coverId: string; textId: string }> {
  const plan = buildBannerOverlays(spec);

  const blob = new Blob([new Uint8Array(plan.pngBytes)], {
    type: "image/png",
  });

  await putAsset({
    id: plan.assetId,
    projectId,
    name: "Banner cover.png",
    type: "image/png",
    size: blob.size,
    blob,
    createdAt: nowMs(),
  });

  const { registerAsset, update, select } = useEditor.getState();

  registerAsset(plan.assetId, blob);

  update((p) => {
    p.overlays.push(plan.coverOverlay, plan.textOverlay);
  });

  select({ kind: "overlay", id: plan.textOverlay.id });

  return {
    coverId: plan.coverOverlay.id,
    textId: plan.textOverlay.id,
  };
}
