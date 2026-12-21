import { useEditor } from "@/store/editorStore";
import { usePickAsk } from "@/lib/coach/pickAsk";
import type { PickChange } from "@/lib/chat/areas/pickArea";

export const PICK_WAIT_MS = 3000;
export const PICK_NOT_TAKEN = "Not done: open the TikTok coach so its pick card is showing, then ask again.";

export function pickOpeningNow(change: PickChange, later: (fn: () => void, ms: number) => unknown = setTimeout): void {
  const project = useEditor.getState().project;
  if (!project) {
    return;
  }
  usePickAsk.getState().request({ projectId: project.id, start: change.start, end: change.end, words: change.words });
  const asked = usePickAsk.getState().ask;
  later(() => {
    if (asked && usePickAsk.getState().ask === asked) {
      usePickAsk.getState().forget();
      useEditor.getState().setNotice(PICK_NOT_TAKEN);
    }
  }, PICK_WAIT_MS);
}
