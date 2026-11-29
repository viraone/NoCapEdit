import { useEditor } from "@/store/editorStore";
import { exportFits } from "@/lib/phone/exportFits";
import { exportForPhone } from "@/lib/phone/exportForPhone";
import { usePhone } from "@/lib/phone/phoneStore";

/** The open project as a video: the last export while it still matches, otherwise a new one. */
export async function projectVideo(onProgress: (percent: number) => void, signal: AbortSignal): Promise<{ video: Blob; name: string }> {
  const project = useEditor.getState().project;
  if (!project) throw new Error("No project is open.");
  const ready = usePhone.getState().lastExport;
  if (ready && exportFits(ready, project)) {
    const video = ready.video ?? (ready.loadVideo ? await ready.loadVideo().catch(() => null) : null);
    if (video) return { video, name: project.name };
  }
  if (usePhone.getState().rendering) throw new Error("A video is already being made. Wait for it to finish.");
  usePhone.getState().setRendering(true);
  try {
    const made = await exportForPhone((p) => onProgress(Math.round(p.progress * 100)), signal);
    if (!exportFits(made, useEditor.getState().project)) throw new Error("The project changed while the video was being made. Press the button again.");
    if (!made.video) throw new Error("The video could not be made.");
    usePhone.getState().setOwnExport(made);
    return { video: made.video, name: project.name };
  } finally {
    usePhone.getState().setRendering(false);
  }
}
