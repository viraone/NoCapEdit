"use client";

import { useEffect, useState } from "react";

import { Modal } from "@/components/ui/Modal";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { useReelChat } from "@/lib/chat/chatStore";
import { alwaysRun, setAlwaysRun, autoStart } from "@/lib/coach/askFirst";

export function RunReportPrompt() {
  const project = useEditor((s) => s.project);
  const projectId = useCoach((s) => s.projectId);
  const status = useCoach((s) => s.status);
  const quiet = useReelChat((s) => s.quiet);

  const [always, setAlways] = useState(() => alwaysRun());
  const [declined, setDeclined] = useState<string | null>(null);
  const [dontAsk, setDontAsk] = useState(false);

  const action = autoStart({
    hasClips: !!project && project.clips.length > 0,
    sameProject: !!project && projectId === project.id,
    status,
    always,
    quiet,
  });

  useEffect(() => {
    if (action === "run") {
      void useCoach.getState().run();
    }
  }, [action, project?.id]);

  if (!project) {
    return null;
  }

  return (
    <>
      <Modal
        open={action === "ask" && declined !== project.id}
        onClose={() => setDeclined(project.id)}
        title="Run a Hook Report?"
        width="max-w-sm"
      >
        <div data-run-prompt className="space-y-3">
          <p className="text-[13px] text-coach-mute">
            It checks the first seconds of your video, where people decide to watch or scroll.
          </p>
          <label className="flex items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              data-run-prompt-always
              checked={dontAsk}
              onChange={(e) => setDontAsk(e.target.checked)}
            />
            Don&apos;t ask again, always run it
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              data-run-prompt-no
              className="rounded border border-coach-line px-3 py-1.5 text-[13px] font-medium"
              onClick={() => setDeclined(project.id)}
            >
              Not now
            </button>
            <button
              type="button"
              data-run-prompt-yes
              className="rounded bg-sys-blue px-3 py-1.5 text-[13px] font-medium text-white hover:bg-sys-blue/90"
              onClick={() => {
                if (dontAsk) {
                  setAlwaysRun(true);
                  setAlways(true);
                }
                void useCoach.getState().run();
              }}
            >
              Run report
            </button>
          </div>
        </div>
      </Modal>
      {always && (
        <button
          type="button"
          data-ask-first
          className="mt-1 self-start text-[12px] text-coach-mute underline"
          onClick={() => {
            setAlwaysRun(false);
            setAlways(false);
          }}
        >
          Ask me before running a report
        </button>
      )}
    </>
  );
}
