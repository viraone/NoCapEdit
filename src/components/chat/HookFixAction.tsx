"use client";

import { useState } from "react";
import type { CheckId } from "@/lib/coach/hookDetail";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { fixKindFor, quietStartCut } from "@/lib/coach/fixPlans";
import { openingPicture } from "@/lib/coach/tiktokChecks";
import { useCoach } from "@/lib/coach/coachStore";
import { lengthRange } from "@/lib/coach/watchVideo";
import { FixTitle } from "@/components/chat/FixTitle";
import { FixTitleSpot } from "@/components/chat/FixTitleSpot";
import { FixQuiet } from "@/components/chat/FixQuiet";
import { FixCaptions } from "@/components/chat/FixCaptions";
import { FixFace } from "@/components/chat/FixFace";
import { FixOpening } from "@/components/chat/FixOpening";
import { FixSafeBox } from "@/components/chat/FixSafeBox";
import { FixLength } from "@/components/chat/FixLength";
import { useEditor } from "@/store/editorStore";
import { layoutClips } from "@/lib/models/timeline";
import { bestPartAvailable } from "@/lib/chat/chatBridge";

function FixLengthRow() {
  const watched = useCoach((s) => s.watched);
  const { max } = lengthRange(watched?.kind);

  const [isLonger] = useState(() => {
    const clips = useEditor.getState().project?.clips ?? [];
    const layout = layoutClips(clips);
    const lastItem = layout[layout.length - 1];
    const length = lastItem ? lastItem.end : 0;
    return length > max;
  });

  if (isLonger) {
    if (bestPartAvailable()) {
      return <FixLength />;
    }
    return (
      <div className="text-[13px] text-coach-mute">
        Trim it on the timeline below. The AI pick is in the desktop app.
      </div>
    );
  }

  return (
    <div className="text-[13px] text-coach-mute">
      Add real footage only if there is more to show.
    </div>
  );
}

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
    case "titleSpot":
      return <FixTitleSpot measures={measures} />;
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
      return <FixFace measures={measures} />;
    case "opening": {
      if (measures.tiktokFacts) {
        const at = openingPicture(measures.tiktokFacts).realAt;
        if (typeof at === "number" && at > 0) {
          return <FixOpening at={at} />;
        }
      }
      return (
        <div className="text-[13px] text-coach-mute">
          Trim the black screen or logo off the front with the Trim tool.
        </div>
      );
    }
    case "safebox":
      return <FixSafeBox />;
    case "note": {
      let text = "";
      if (id === "spoken") {
        text = "Say your hook out loud in the first 3 seconds.";
      } else if (id === "length") {
        return <FixLengthRow />;
      } else if (id === "music") {
        text = "Remove the music track. Add TikTok library music in the app when you post.";
      } else if (id === "claims") {
        text = "Change that text, or cut the part where it is said. No health claims, \"100%\" or \"best\".";
      } else if (id === "framing") {
        text = "Slide the picture with the Reframe tool so nothing is cut off, move captions off words in the picture, or cut that part. Avoid black bars.";
      }
      return (
        <div className="text-[13px] text-coach-mute">
          {text}
        </div>
      );
    }
  }
}
