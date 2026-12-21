import { useEditor } from "@/store/editorStore";
import { getFormat } from "@/lib/models/formats";
import { reframeAll } from "@/lib/tracking/reframeAll";
import { runJob } from "@/lib/chat/jobs";

export async function followPersonNow(clipIds: string[]): Promise<{ ok: boolean; reason?: string }> {
  const store = useEditor.getState();
  if (!store.project) {
    return { ok: false, reason: "No clips to follow." };
  }

  const idSet = new Set(clipIds);
  const clips = store.project.clips.filter((c) => idSet.has(c.id));
  if (clips.length === 0) {
    return { ok: false, reason: "No clips to follow." };
  }

  const format = getFormat(store.project.formatId);
  store.setNotice(`Finding the person in ${clips.length === 1 ? "1 clip" : clips.length + " clips"}…`);

  let done = 0;

  const ownsTx = store.beginTransaction();
  try {
    const outcome = await runJob("Following the person", async (signal) => {
      await reframeAll({
        clips,
        urls: store.assetUrls,
        frame: { width: format.width, height: format.height },
        signal,
        onProgress: () => {},
        onClipDone: (clip, r) => {
          if ("error" in r) {
            return;
          }
          done++;
          useEditor.getState().update((p) => {
            const c = p.clips.find((c) => c.id === clip.id);
            if (c) {
              c.reframe = { keyframes: r.keyframes, label: "Face tracking" };
            }
          });
        },
      });
    });

    if (outcome === "stopped") {
      store.setNotice("Stopped following the person.");
      return { ok: false, reason: "Stopped." };
    } else {
      store.setNotice(
        done > 0
          ? `The picture now follows the person on ${done === 1 ? "1 clip" : done + " clips"}.`
          : "No person was found to follow."
      );
      if (done > 0) {
        return { ok: true };
      }
      return { ok: false, reason: "No person was found to follow." };
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    store.setNotice(`Could not follow the person: ${message}`);
    return { ok: false, reason: message };
  } finally {
    if (ownsTx) {
      store.endTransaction();
    }
  }
}

