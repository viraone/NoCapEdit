"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { BotMessageSquare, ArrowLeft } from "lucide-react";
import { chatAvailable, onWebsite } from "@/lib/chat/chatBridge";
import { useReelChat } from "@/lib/chat/chatStore";
import { useKeyUi } from "@/lib/ai/keyUiStore";
import { loadKey } from "@/lib/ai/userKey";
import { bringOverOldKeys } from "@/lib/ai/sharedKey";
import { AiKeyDialog } from "@/components/chat/AiKeyDialog";
import { PictureQuestion } from "@/components/chat/PictureQuestion";

export const CHAT_BUTTON_SLOT = "editor-chat-button-slot";

const noSubscription = () => () => undefined;
const findSlot = () => document.getElementById(CHAT_BUTTON_SLOT);

export function ReelChatButton() {
  const open = useReelChat((s) => s.open);
  const setOpen = useReelChat((s) => s.setOpen);
  const slot = useSyncExternalStore(noSubscription, findSlot, () => null);
  const available = useSyncExternalStore(noSubscription, chatAvailable, () => false);
  const website = useSyncExternalStore(noSubscription, onWebsite, () => false);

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

  const handleClick = () => {
    if (website && !open && loadKey() === null) {
      useKeyUi.getState().openWindow({ openChat: true });
      return;
    }
    setOpen(!open);
  };

  return (
    <>
      {createPortal(
        <>
          <button
            type="button"
            onClick={handleClick}
            aria-pressed={open}
            aria-label="AI chat"
            title="AI chat"
            data-reel-chat-open
            className={`card flex h-[38px] w-[38px] shrink-0 items-center justify-center text-label-2 hover:text-white ${open ? "ring-2 ring-sys-blue" : ""}`}
          >
            <BotMessageSquare size={18} />
          </button>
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
          </>,
          document.body,
        )}
    </>
  );
}
