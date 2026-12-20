import { useEditor } from "@/store/editorStore";
import { overlayCenter } from "@/lib/models/project";
import { getFormat } from "@/lib/models/formats";
import { trackPoint } from "@/lib/tracking/templateTracker";
import { runJob } from "@/lib/chat/jobs";

export async function trackOverlayNow(overlayId: string): Promise<void> {
  const state = useEditor.getState();
  const project = state.project;
  if (!project) return;

  const overlay = project.overlays.find((o) => o.id === overlayId);
  if (!overlay) return;

  const from = overlay.start;
  if (overlay.end - from < 0.3) {
    state.setNotice("That is on screen too briefly to follow anything.");
    return;
  }

  state.setNotice("Following the video…");

  try {
    const result = await runJob("Following the video", async (signal) => {
      const format = getFormat(project.formatId);
      const point = overlayCenter(overlay, from);
      const keyframes = await trackPoint({
        clips: project.clips,
        urls: state.assetUrls,
        frame: { width: format.width, height: format.height },
        from,
        to: overlay.end,
        point,
        signal,
        onProgress: (message) => state.setNotice(`Following the video: ${message}`),
      });

      if (signal.aborted) return;

      if (keyframes.length < 2) {
        throw new Error("Nothing steady to follow there.");
      }

      state.update((p) => {
        const o = p.overlays.find((o) => o.id === overlayId);
        if (!o) return;
        const first = keyframes[0];
        o.track = { keyframes, offset: { x: point.x - first.x, y: point.y - first.y } };
      });
    });

    if (result === "stopped") {
      state.setNotice("Stopped following the video.");
    } else {
      state.setNotice("It now follows the video.");
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    state.setNotice(`Could not follow the video: ${message}`);
  }
}
