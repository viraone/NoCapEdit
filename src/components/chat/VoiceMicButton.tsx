"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, Loader2, Square } from "lucide-react";
import { inDesktopApp } from "@/lib/ai/keyGate";
import {
  createVoiceController,
  useVoiceDraft,
  type VoiceController,
  type VoiceStatus,
} from "@/lib/chat/voiceInput";

export interface VoiceMicButtonProps {
  disabled?: boolean;
  onTranscript: (text: string) => void;
  onStatusChange?: (status: VoiceStatus, error: string | null) => void;
}

export function VoiceMicButton({
  disabled,
  onTranscript,
  onStatusChange,
}: VoiceMicButtonProps) {
  const desktop = useSyncExternalStore(() => () => {}, inDesktopApp, () => false);
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const ctrlRef = useRef<VoiceController | null>(null);
  const holdingRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);
  const onStatusRef = useRef(onStatusChange);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
    onStatusRef.current = onStatusChange;
  });

  useEffect(() => {
    ctrlRef.current = createVoiceController({
      onState: (nextStatus, nextErr) => {
        setStatus(nextStatus);
        setError(nextErr);
        onStatusRef.current?.(nextStatus, nextErr);
      },
    });
    return () => {
      ctrlRef.current?.cancel();
    };
  }, []);

  const finish = async () => {
    const text = await ctrlRef.current?.stopAndTranscribe();
    if (text) {
      useVoiceDraft.getState().setSpoken(true);
      onTranscriptRef.current(text);
    }
  };

  useEffect(() => {
    if (!desktop) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled) {
        return;
      }
      if (e.altKey && e.code === "Space" && !e.repeat) {
        if (document.querySelector('[role="dialog"], dialog[open]')) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        holdingRef.current = true;
        void ctrlRef.current?.start();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (!holdingRef.current) {
        return;
      }
      if (e.code === "Space" || e.key === "Alt") {
        holdingRef.current = false;
        void finish();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [desktop, disabled]);

  if (!desktop) {
    return null;
  }

  return (
    <button
      type="button"
      data-voice-mic
      data-voice-status={status}
      aria-label={
        status === "listening"
          ? "Stop listening"
          : status === "transcribing"
            ? "Turning speech into text"
            : "Talk to the chat (hold Option+Space)"
      }
      title={
        error ||
        (status === "listening"
          ? "Listening… click or release Option+Space"
          : "Talk (click, or hold Option+Space). Runs locally on this Mac.")
      }
      disabled={disabled || status === "transcribing"}
      onClick={() => {
        if (status === "listening") {
          holdingRef.current = false;
          void finish();
        } else {
          void ctrlRef.current?.start();
        }
      }}
      className={
        status === "listening"
          ? "flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[10px] bg-sys-red text-white animate-pulse"
          : status === "transcribing"
            ? "flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[10px] bg-[#3a3a3e] text-white"
            : "flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[10px] bg-[#3a3a3e] text-label-2 hover:text-white"
      }
    >
      {status === "listening" ? (
        <Square size={13} fill="currentColor" />
      ) : status === "transcribing" ? (
        <Loader2 size={15} className="animate-spin" />
      ) : (
        <Mic size={16} />
      )}
    </button>
  );
}
