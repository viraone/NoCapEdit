import { useEditor } from "@/store/editorStore";
import { importVideo } from "@/lib/media/import";
import { toClipFile } from "@/lib/media/stillVideo";
import { getFormat } from "@/lib/models/formats";
import { uid } from "@/lib/utils/id";
import { usePastedPicture } from "@/lib/chat/pastedPicture";
import { pickFile } from "@/lib/chat/addFileJob";

export async function addIntroPictureNow(c: { seconds: number }): Promise<void> {
  const state = useEditor.getState();
  const project = state.project;
  if (!project) return;

  const projectId = project.id;

  const file = usePastedPicture.getState().take(projectId) ?? (await pickFile("image/*", { label: "Choose the picture" }));
  if (!file) {
    useEditor.getState().setNotice("No picture was chosen.");
    return;
  }

  const seconds = Math.min(10, Math.max(1, c.seconds));

  const assetId = uid("asset");
  state.markAssetPending(assetId);

  try {
    // A Story fills the whole 9:16 screen, so a picture of another shape is rebuilt to fit rather than cropped.
    const frame = project.formatId === "ig-story" ? getFormat(project.formatId) : undefined;
    const made = await toClipFile(file, undefined, frame);
    const imported = await importVideo(made, projectId, undefined, assetId, true);

    // Writes stop once the user has moved on to another project.
    if (useEditor.getState().project?.id !== projectId) return;

    useEditor.getState().registerAsset(assetId, imported.blob);

    useEditor.getState().update((p) => {
      p.clips.unshift({
        ...imported.clip,
        still: true,
        inPoint: 0,
        outPoint: Math.min(seconds, imported.clip.duration),
      });
    }, { ripple: true });

    useEditor.getState().setNotice(`Added your picture as the first ${Math.round(seconds)} s of the video.`);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    useEditor.getState().setNotice(`Could not add the picture: ${message}`);
  } finally {
    useEditor.getState().unmarkAssetPending(assetId);
  }
}
