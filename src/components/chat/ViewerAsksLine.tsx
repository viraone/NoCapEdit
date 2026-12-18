"use client";
import { useEffect, useState } from "react";
import { usePlaybook } from "@/lib/coach/playbook";
import { useEditor } from "@/store/editorStore";
import { sourceWords, PICK_SAVED_EVENT } from "@/lib/coach/pickMemory";
import { viewerCoverage } from "@/lib/coach/viewerCoverage";
import { isTikTok } from "@/lib/coach/audience";

/** One muted line under the Improve help: which viewer questions the video already answers. */
export function ViewerAsksLine() {
  const state = usePlaybook();
  const project = useEditor((s) => s.project);
  const asks = state.viewerAsks;
  const [pickVersion, setPickVersion] = useState(0);

  useEffect(() => {
    const handler = () => {
      setPickVersion((v) => v + 1);
    };
    window.addEventListener(PICK_SAVED_EVENT, handler);
    return () => {
      window.removeEventListener(PICK_SAVED_EVENT, handler);
    };
  }, []);

  if (!isTikTok(project)) return null;
  if (asks.length === 0) return null;

  const words = project ? sourceWords(project) : null;

  if (!words) {
    void pickVersion;
    const n = asks.length;
    const noun = n === 1 ? "thing" : "things";
    return (
      <p
        data-testid="viewer-asks"
        className="mt-1.5 text-[13px] leading-normal text-[#9fb6dc]"
      >
        {`Viewers ask ${n} ${noun} in TikTok comments. The coach will keep them in mind.`}
      </p>
    );
  }

  const spoken = words.words.map((w) => w.text).join(" ");
  const { said, notSaid } = viewerCoverage(asks, spoken);
  const n = asks.length;

  return (
    <details
      data-testid="viewer-asks"
      className="mt-1.5 text-[13px] leading-normal text-[#9fb6dc]"
    >
      <summary className="cursor-pointer">
        {`This video mentions ${said.length} of ${n} things viewers ask`}
      </summary>
      {said.length > 0 && (
        <div className="mt-1">
          <p className="font-medium">Mentioned</p>
          <ul className="list-disc pl-5">
            {said.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      {notSaid.length > 0 && (
        <div className="mt-1">
          <p className="font-medium">Nothing said about</p>
          <ul className="list-disc pl-5">
            {notSaid.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}
