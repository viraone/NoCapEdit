import { useEditor } from "@/store/editorStore";
import { getFormat } from "@/lib/models/formats";
import { reframeAll } from "@/lib/tracking/reframeAll";

export async function followPersonNow(clipIds: string[]): Promise<void> {
  const store = useEditor.getState();
  if (!store.project) {
    return;
  }

  const idSet = new Set(clipIds);
  const clips = store.project.clips.filter((c) => idSet.has(c.id));
  if (clips.length === 0) {
    return;
  }

  const format = getFormat(store.project.formatId);
  store.setNotice(`Finding the person in ${clips.length === 1 ? "1 clip" : clips.length + " clips"}…`);

  const controller = new AbortController();
  let done = 0;

  store.beginTransaction();
  try {
    await reframeAll({
      clips,
      urls: store.assetUrls,
      frame: { width: format.width, height: format.height },
      signal: controller.signal,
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
    store.setNotice(
      done > 0
        ? `The picture now follows the person on ${done === 1 ? "1 clip" : done + " clips"}.`
        : "No person was found to follow."
    );
  } catch (e) {
    store.endTransaction();
    const message = e instanceof Error ? e.message : String(e);
    store.setNotice(`Could not follow the person: ${message}`);
    return;
  }
  store.endTransaction();
}

