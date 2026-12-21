import { useEditor } from "@/store/editorStore";
import { importImage, importAudio } from "@/lib/media/import";
import { createImageOverlay } from "@/lib/models/project";
import type { MusicTrack } from "@/lib/models/project";
import { usePastedPicture } from "@/lib/chat/pastedPicture";

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.style.display = "none";

    let resolved = false;
    const finish = (file: File | null) => {
      if (resolved) return;
      resolved = true;
      resolve(file);
    };

    input.addEventListener("change", () => {
      const file = input.files?.[0] ?? null;
      finish(file);
    });

    input.addEventListener("cancel", () => {
      finish(null);
    });

    document.body.appendChild(input);
    input.click();

    const cleanup = () => {
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };
    
    input.addEventListener("change", cleanup);
    input.addEventListener("cancel", cleanup);
  });
}

export async function addPictureNow(c: { start: number; end: number; y: number | null; width: number | null }): Promise<{ ok: boolean; reason?: string }> {
  const state = useEditor.getState();
  const project = state.project;
  if (!project) {
    return { ok: false, reason: "No project is open." };
  }

  const file = usePastedPicture.getState().take(useEditor.getState().project?.id) ?? (await pickFile("image/*"));
  if (!file) {
    useEditor.getState().setNotice("No picture was chosen.");
    return { ok: false, reason: "No picture was chosen." };
  }

  try {
    const { assetId, aspect, name, blob } = await importImage(file, project.id);
    const freshState = useEditor.getState();
    freshState.registerAsset(assetId, blob);
    
    const ov = createImageOverlay({ assetId, name, aspect }, c.start, c.end);
    
    if (c.y !== null) {
      ov.y = c.y;
    }
    if (c.width !== null) {
      ov.width = c.width;
    }

    useEditor.getState().update((p) => {
      p.overlays.push(ov);
    });
    
    useEditor.getState().select({ kind: "overlay", id: ov.id });
    useEditor.getState().setNotice(`Added the picture ${name}.`);
    return { ok: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    useEditor.getState().setNotice(`Could not add the picture: ${message}`);
    return { ok: false, reason: message };
  }
}

export async function addMusicNow(c: { volume: number | null }): Promise<{ ok: boolean; reason?: string }> {
  const state = useEditor.getState();
  const project = state.project;
  if (!project) {
    return { ok: false, reason: "No project is open." };
  }

  // MusicPanel uses "audio/*,video/mp4,video/webm"
  const file = await pickFile("audio/*,video/mp4,video/webm");
  if (!file) {
    useEditor.getState().setNotice("No music was chosen.");
    return { ok: false, reason: "No music file chosen." };
  }

  try {
    const { assetId, duration, name, blob } = await importAudio(file, project.id);
    const freshState = useEditor.getState();
    freshState.registerAsset(assetId, blob);

    const volume = c.volume !== null ? c.volume : 0.35;

    useEditor.getState().update((p) => {
      const track: MusicTrack = {
        assetId,
        name,
        duration,
        volume,
        fadeIn: 1,
        fadeOut: 2,
        startOffset: 0,
        loop: true,
      };
      p.music = track;
    });

    useEditor.getState().setNotice(`Added the music ${name}.`);
    return { ok: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    useEditor.getState().setNotice(`Could not add the music: ${message}`);
    return { ok: false, reason: message };
  }
}
