"use client";

import type { CheckId } from "@/lib/coach/hookDetail";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { fixKindFor, quietStartCut } from "@/lib/coach/fixPlans";
import { FixTitle } from "@/components/chat/FixTitle";
import { FixQuiet } from "@/components/chat/FixQuiet";
import { FixCaptions } from "@/components/chat/FixCaptions";
import { FixFace } from "@/components/chat/FixFace";

export function HookFixAction({
  id,
  measures,
}: {
  id: CheckId;
  measures: HookMeasures;
}) {
  switch (fixKindFor(id)) {
    case "title":
      return <FixTitle measures={measures} />;
    case "quiet":
      if (quietStartCut(measures) !== null) {
        return <FixQuiet measures={measures} />;
      }
      return (
        <div className="text-[13px] text-coach-mute">
          We cannot find a clear point where the sound gets loud, so there is
          nothing safe to cut. Try the Trim tool.
        </div>
      );
    case "captions":
      return <FixCaptions />;
    case "face":
      return <FixFace />;
  }
}
