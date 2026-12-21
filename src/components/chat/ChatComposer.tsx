"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Box, ArrowUp, Square, ImagePlus } from "lucide-react";
import { imageFromPaste, usePastedPicture } from "@/lib/chat/pastedPicture";
import { addPictureNow, pickFile } from "@/lib/chat/addFileJob";
import { videoLength } from "@/lib/chat/areas/shared";
import { useEditor } from "@/store/editorStore";

function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

export function ChatComposer(props: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  busy: boolean;
  startedAt: number;
  queued: string;
  onStop: () => void;
  menu: { label: string; Icon: React.ComponentType<{ className?: string }>; onPick: () => void }[];
  modelLabel: string;
  inputRef?: React.Ref<HTMLTextAreaElement>;
}) {
  const { value, onChange, onSubmit, busy, startedAt, queued, onStop, menu, modelLabel, inputRef } = props;
  const items = [
    {
      label: "Add a picture",
      Icon: ImagePlus,
      onPick: () => {
        void pickFile("image/*").then((file) => {
          if (file) {
            usePastedPicture.getState().put(file);
          }
        });
      },
    },
    ...menu,
  ];
  const [menuOpen, setMenuOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const menuRef = useRef<HTMLDivElement>(null);
  const plusButtonRef = useRef<HTMLButtonElement>(null);
  const pasted = usePastedPicture((s) => s.file);
  const pastedUrl = useMemo(() => (pasted ? URL.createObjectURL(pasted) : null), [pasted]);
  useEffect(() => () => {
    if (pastedUrl) {
      URL.revokeObjectURL(pastedUrl);
    }
  }, [pastedUrl]);

  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [busy]);

  useEffect(() => {
    if (!busy) return;
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        if (menuOpen) {
          setMenuOpen(false);
        } else {
          if (document.querySelector('[role="dialog"], dialog[open]')) return;
          const target = e.target as HTMLElement | null;
          if (target && target.matches('input, textarea, select, [contenteditable="true"], [contenteditable=""], [contenteditable]') && !target.matches('[data-composer-input]')) return;
          e.preventDefault();
          onStop();
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [busy, menuOpen, onStop]);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current && menuRef.current.contains(target)) return;
      if (plusButtonRef.current && plusButtonRef.current.contains(target)) return;
      setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  const elapsed = formatElapsed(now - startedAt);
  const canSend = value.trim().length > 0;

  return (
    <div className="w-full">
      {busy && (
        <div className="mb-1 flex items-center gap-1.5 text-[12px] text-label-3">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{elapsed} · esc to cancel</span>
        </div>
      )}
      {queued && (
        <div className="mb-1 truncate text-[12px] text-label-3">
          Waiting: {queued}
        </div>
      )}
      <div className="rounded-2xl border border-coach-edge bg-[#2c2c2e] px-3 pt-3 pb-2 focus-within:border-coach-blue">
        {pasted && (
          <div data-pasted-picture className="mb-2 flex items-center gap-2 rounded-xl bg-white/5 p-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pastedUrl ?? undefined} alt="" className="h-9 w-9 rounded-md object-cover" />
            <span className="text-[12px] text-label-2">The AI will see this picture with your message.</span>
            <button
              type="button"
              data-pasted-add
              onClick={() => {
                const project = useEditor.getState().project;
                if (!project) return;
                void addPictureNow({ start: 0, end: videoLength(project), y: null, width: null });
              }}
              className="rounded-full border border-coach-edge px-2.5 py-1 text-[12px] text-label-2 hover:text-white"
            >
              Put it on my video instead
            </button>
            <button
              type="button"
              aria-label="Remove the pasted picture"
              data-pasted-remove
              onClick={() => usePastedPicture.getState().clear()}
              className="ml-auto rounded-full px-2 text-[13px] text-label-2 hover:text-white"
            >
              ✕
            </button>
          </div>
        )}
        <textarea
          ref={inputRef}
          data-composer-input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={(e) => {
            const file = imageFromPaste(e.clipboardData);
            if (file) {
              e.preventDefault();
              usePastedPicture.getState().put(file);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSubmit();
            }
          }}
          rows={2}
          maxLength={4000}
          placeholder={busy ? "Working. Your next message will wait in line." : "Ask about this video…"}
          aria-label="Message to the AI"
          className="w-full resize-none bg-transparent text-[14px] text-white placeholder:text-label-3 focus:outline-none"
        />
        <div className="flex items-center gap-2">
          {items.length > 0 && (
            <div className="relative">
              <button
                ref={plusButtonRef}
                type="button"
                aria-label="Write"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
                className="flex h-[30px] w-[30px] items-center justify-center rounded-lg text-label-3 hover:bg-[#3a3a3e] hover:text-white"
              >
                <span className="text-[18px] leading-none">+</span>
              </button>
              {menuOpen && (
                <div
                  ref={menuRef}
                  data-reel-chat-write
                  className="absolute bottom-full left-0 z-20 mb-1 w-60 rounded-xl border border-coach-edge bg-[#2c2c2e] p-1"
                >
                  {items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setMenuOpen(false);
                        item.onPick();
                      }}
                      className="flex w-full items-center gap-2 whitespace-nowrap rounded-lg px-2 py-1.5 text-left text-[13px] text-white hover:bg-[#3a3a3e] disabled:opacity-50"
                    >
                      <item.Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="flex items-center gap-1.5 text-[12px] text-label-3">
            <Box className="h-3.5 w-3.5" />
            <span>{modelLabel}</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {busy && canSend && (
              <button
                type="button"
                aria-label="Add to waiting message"
                onClick={onSubmit}
                className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-[#3a3a3e] text-white"
              >
                <ArrowUp size={16} />
              </button>
            )}
            {busy ? (
              <button
                type="button"
                aria-label="Stop"
                onClick={() => {
                  if (Date.now() - startedAt < 800) return;
                  onStop();
                }}
                className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-[#3a3a3e] text-white"
              >
                <Square size={14} fill="currentColor" />
              </button>
            ) : (
              <button
                type="button"
                aria-label="Send"
                onClick={onSubmit}
                disabled={!canSend}
                className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-[#3a3a3e] text-white disabled:opacity-50"
              >
                <ArrowUp size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
