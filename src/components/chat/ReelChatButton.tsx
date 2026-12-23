"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft } from "lucide-react";
import { chatAvailable, onWebsite } from "@/lib/chat/chatBridge";
import { useReelChat } from "@/lib/chat/chatStore";
import { useKeyUi } from "@/lib/ai/keyUiStore";
import { loadKey } from "@/lib/ai/userKey";
import { bringOverOldKeys } from "@/lib/ai/sharedKey";
import { AiKeyDialog } from "@/components/chat/AiKeyDialog";
import { PictureQuestion } from "@/components/chat/PictureQuestion";
import { ModelDialog } from "@/components/chat/ModelDialog";
import { CoachSwitch } from "@/components/chat/CoachSwitch";
import { useCoachChoice } from "@/lib/coach/coachChoice";
import { useCoach } from "@/lib/coach/coachStore";
import { isTikTok, type CoachKind } from "@/lib/coach/audience";
import { useEditor } from "@/store/editorStore";

export const CHAT_BUTTON_SLOT = "editor-chat-button-slot";

const noSubscription = () => () => undefined;
const findSlot = () => document.getElementById(CHAT_BUTTON_SLOT);

export function ReelChatButton() {
  const open = useReelChat((s) => s.open);
  const setOpen = useReelChat((s) => s.setOpen);
  const slot = useSyncExternalStore(noSubscription, findSlot, () => null);
  const available = useSyncExternalStore(noSubscription, chatAvailable, () => false);
  const website = useSyncExternalStore(noSubscription, onWebsite, () => false);
  const project = useEditor((s) => s.project);
  const choose = useCoachChoice((s) => s.choose);
  useCoachChoice((s) => s.choices);
  const coachBusy = useCoach((s) => s.status === "measuring" || s.status === "asking");
  const kind: CoachKind = isTikTok(project) ? "tiktok" : "instagram";

  useEffect(() => {
    if (website) bringOverOldKeys();
  }, [website]);

  useEffect(() => {
    return () => {
      setOpen(false);
      useKeyUi.getState().dropQuestion();
      useKeyUi.getState().closeWindow();
    };
  }, [setOpen]);

  if (!available || !slot) return null;

  const handlePick = (side: CoachKind) => {
    const switching = side !== kind;
    if (switching && project) choose(project.id, side);
    if (switching && open) return;
    if (website && !open && loadKey() === null) {
      useKeyUi.getState().openWindow({ openChat: true });
      return;
    }
    setOpen(switching ? true : !open);
  };

  return (
    <>
      {createPortal(
        <>
          <CoachSwitch kind={kind} open={open} busy={coachBusy} onPick={handlePick} />
          {open && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              data-reel-chat-back
              title="Back to editing"
              className="card flex h-[38px] shrink-0 items-center gap-1.5 px-3 text-[13px] text-white hover:text-white"
            >
              <ArrowLeft size={16} />
              Back to editing
            </button>
          )}
        </>,
        slot,
      )}
      {website &&
        createPortal(
          <>
            <AiKeyDialog onSaved={() => { if (useKeyUi.getState().openChatAfterSave) setOpen(true); }} />
            <PictureQuestion />
            <ModelDialog />
          </>,
          document.body,
        )}
    </>
  );
}
