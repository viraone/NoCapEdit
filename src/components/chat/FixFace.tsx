"use client";

import { FixConfirm } from "@/components/chat/FixConfirm";
import { useEditor } from "@/store/editorStore";
import { useReelChat } from "@/lib/chat/chatStore";
import { activeMoment } from "@/components/timeline/useActiveMoment";

export function FixFace() {
  const setOpen = useReelChat((s) => s.setOpen);

  const onYes = (): string | null => {
    if (activeMoment() !== null) return "Close the open moment first.";
    setOpen(false);
    useEditor.getState().setTool("reels");
    useEditor.getState().setPanelOpen(true);
    return null;
  };

  return (
    <FixConfirm
      buttonLabel="Show me where"
      summary={'Close the coach and open the Reels tool, where "Framing" is set. Choose "Waist-up (best for Reels)", then press "Cut this reel again". Nothing in your video changes until you do that. If the performer is very small in the original video, zooming can only help so much.'}
      doneText="Opened the Reels tool. Look for Framing, choose Waist-up, then press Cut this reel again."
      onYes={onYes}
    />
  );
}
