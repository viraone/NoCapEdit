import { useEditor } from "@/store/editorStore";
import { getProject } from "@/lib/storage/db";
import { saveVersion, sameEdit } from "@/lib/storage/versions";
import { adoptProject, currentMark } from "@/lib/storage/tabMarks";

export async function keepThisTab(): Promise<void> {
  const project = useEditor.getState().project;
  if (!project) return;
  const seen = currentMark(project.id);
  const theirs = await getProject(project.id);
  if (theirs === undefined) {
    throw new Error("This project was deleted in the other tab. Copy anything you need, then go back to your projects.");
  }
  const mine = useEditor.getState().project;
  if (!mine) return;
  if (!sameEdit(theirs, mine)) {
    await saveVersion(theirs, "From your other tab");
  }
  // A save that lands after this point leaves this tab behind again, so the box comes back instead of overwriting it.
  adoptProject(mine.id, seen);
  useEditor.setState({ project: { ...mine, updatedAt: Date.now() }, otherTab: false });
  useEditor.getState().saveNow();
}

export async function openOtherTab(reload: () => void = () => window.location.reload()): Promise<void> {
  const { project, saveState } = useEditor.getState();
  if (!project) return;
  if (saveState !== "saved") {
    const theirs = await getProject(project.id);
    if (theirs && !sameEdit(theirs, project)) {
      await saveVersion(project, "Unsaved changes from another tab");
    }
  }
  reload();
}
