import { useEditor } from "@/store/editorStore";
import { saveVersion } from "@/lib/storage/versions";
import { listVersions } from "@/lib/storage/db";
import { exportForPhone } from "@/lib/phone/exportForPhone";
import { saveExportFile } from "@/lib/utils/exportFolder";
import { useScheduleWindow } from "@/lib/schedule/scheduleStore";
import { whileBusy } from "@/lib/utils/busy";
import { usePhone } from "@/lib/phone/phoneStore";
import { runJob } from "@/lib/chat/jobs";
import type { ExportFps, ExportResolution } from "@/lib/chat/areas/finishArea";
import type { OpenTarget } from "@/lib/chat/areas/finishArea";

export async function saveVersionNow(name: string): Promise<void> {
  const project = useEditor.getState().project;
  if (!project) {
    return;
  }
  try {
    const existing = await listVersions(project.id);
    const record = await saveVersion(project, name, existing);
    useEditor.getState().setNotice(`Saved a version called "${record.name}".`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    useEditor.getState().setNotice(`Could not save the version: ${message}`);
  }
}

export async function exportNow(settings: { resolution?: ExportResolution; fps?: ExportFps } = {}): Promise<void> {
  const project = useEditor.getState().project;
  if (!project) {
    return;
  }
  if (usePhone.getState().rendering) {
    useEditor.getState().setNotice("An export is already running.");
    return;
  }
  usePhone.getState().setRendering(true);
  useEditor.getState().setNotice("Exporting the video…");
  let fileName = "";
  try {
    const result = await runJob("Exporting the video", async (signal) => {
      await whileBusy(async () => {
        const asked = {
          ...(settings.resolution ? { resolution: settings.resolution } : {}),
          ...(settings.fps ? { fps: settings.fps } : {}),
        };
        const done = await exportForPhone(() => {}, signal, asked);
        const blob = done.video ?? (done.loadVideo ? await done.loadVideo() : null);
        if (!blob) {
          throw new Error("The video could not be made.");
        }
        fileName = done.fileName;
        if (signal.aborted) {
          return;
        }
        await saveExportFile(blob, done.fileName);
      });
    });

    if (result === "stopped") {
      useEditor.getState().setNotice("Stopped exporting.");
    } else {
      useEditor.getState().setNotice(`Exported ${fileName}.`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    useEditor.getState().setNotice(`Could not export: ${message}`);
  } finally {
    usePhone.getState().setRendering(false);
  }
}

export function openNow(what: OpenTarget): void {
  if (what === "schedule") {
    useScheduleWindow.getState().show();
  } else {
    useEditor.getState().setTool(what as never);
  }
}
