import { useEditor } from "@/store/editorStore";
import { useRecap } from "@/lib/recap/recapStore";
import { useCoach } from "@/lib/coach/coachStore";
import { cancelCleanJob } from "@/lib/audio/cleanJob";
import { isTikTok } from "@/lib/coach/audience";
import { stopJobs } from "@/lib/chat/jobs";
import type { RunTarget } from "@/lib/chat/areas/runArea";

export function runToolNow(what: RunTarget): void {
  const project = useEditor.getState().project;
  if (!project) {
    return;
  }
  if (what === "reels") {
    useEditor.setState({ reelsRequest: Date.now() });
    useEditor.getState().setTool(isTikTok(project) ? "tiktok" : "reels");
    useEditor.getState().setNotice("Making reels…");
  } else if (what === "moments") {
    useEditor.getState().setTool("recap");
    void useRecap.getState().run();
    useEditor.getState().setNotice("Finding the best moments…");
  } else if (what === "trailer") {
    useEditor.getState().setTool("recap");
    void useRecap.getState().make();
    useEditor.getState().setNotice("Making the trailer…");
  } else if (what === "report") {
    void useCoach.getState().run();
    useEditor.getState().setNotice("Running the Hook Report…");
  }
}

export function stopNow(): void {
  const names = stopJobs();
  cancelCleanJob();
  useRecap.getState().cancel();
  if (names.length === 0) {
    useEditor.getState().setNotice("Asked everything to stop.");
  }
}
