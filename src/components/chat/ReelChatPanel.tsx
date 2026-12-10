"use client";
import ProblemLogButton from "@/components/errors/ProblemLogButton";
import { useEffect, useRef, useState } from "react";
import { Bot, ArrowLeft, Quote, Hash, Zap, Flag, ArrowUp, LayoutGrid } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { useReelChat, type ChatMessage } from "@/lib/chat/chatStore";
import { ChangeCard } from "@/components/chat/ChangeCard";
import { ScheduleCard } from "@/components/chat/ScheduleCard";
import { scheduleBridge } from "@/lib/schedule/scheduleBridge";
import { CoachArea } from "@/components/chat/CoachArea";
import { AiKeyButton } from "@/components/chat/AiKeyButton";
import { onWebsite, aiName } from "@/lib/chat/chatBridge";
import { phoneBridge } from "@/lib/phone/phoneBridge";
import { isTikTok } from "@/lib/coach/audience";
import { withoutReplies, endsWithReply } from "@/lib/coach/replyThread";

const SUGGESTIONS = ["Is the opening strong?", "What should I cut?", "How can I make it better?", "How strong is my hook?"];
const WRITE_BUTTONS = [
  { label: "Caption", message: "Write an Instagram caption for this video." },
  { label: "Hashtags", message: "Write hashtags for this video." },
  { label: "Opening line", message: "Write an opening line to show at the start of this video." },
  { label: "End card words", message: "Write the words for the end card of this video." },
];
const TIKTOK_WRITE_BUTTONS = [
  { label: "Caption", message: "Write a TikTok caption for this video." },
  { label: "Hashtags", message: "Write hashtags for this video." },
  { label: "Opening line", message: "Write an opening line to show at the start of this video." },
  { label: "End card words", message: "Write the words for the end card of this video." },
];
const NO_MESSAGES: ChatMessage[] = [];

export function ReelChatPanel() {
  const project = useEditor((s) => s.project);
  const noVideo = !project || project.clips.length === 0;
  const tiktok = isTikTok(project);
  const setOpen = useReelChat((s) => s.setOpen);
  const thread = useReelChat((s) => (project ? s.threads[project.id] ?? NO_MESSAGES : NO_MESSAGES));
  const busy = useReelChat((s) => (project ? !!s.busy[project.id] : false));
  const error = useReelChat((s) => (project ? s.error[project.id] ?? "" : ""));
  const send = useReelChat((s) => s.send);
  const clear = useReelChat((s) => s.clear);
  const composerOpen = useReelChat((s) => s.composerOpen);

  const [draft, setDraft] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const visible = withoutReplies(thread);
  const replying = endsWithReply(thread);

  useEffect(() => {
    if (visible.length === 0) return;
    if (replying) return;
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [visible.length, busy, replying]);

  useEffect(() => {
    let lastN = useReelChat.getState().prefill?.n ?? 0;
    let raf = 0;
    const unsub = useReelChat.subscribe((state) => {
      const p = state.prefill;
      if (p && p.n !== lastN) {
        lastN = p.n;
        setDraft(p.text);
        raf = requestAnimationFrame(() => {
          const el = textareaRef.current;
          if (!el) return;
          el.focus();
          const end = el.value.length;
          el.setSelectionRange(end, end);
        });
      }
    });
    return () => {
      unsub();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  if (!project) return null;

  const doSend = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    const isDraft = trimmed === draft.trim();
    if (isDraft) setDraft("");
    await send(project.id, trimmed, project);
    const err = useReelChat.getState().error[project.id];
    if (err && isDraft) setDraft((d) => d || trimmed);
  };

  const copy = (id: number, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
  };

  return (
    <section className="card flex min-h-0 min-w-0 flex-1 flex-col bg-coach-bg" data-reel-chat>
      <div className="flex items-center gap-2 border-b border-coach-line px-3 py-2">
        <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-xl bg-[#1c2c4d] text-[#8fb8ff]">
          <Bot size={19} />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-[15px] text-white">{tiktok ? "TikTok coach" : "Bot Coach"}</h4>
          <p className="truncate text-[11px] text-coach-mute">{project.name}</p>
        </div>
        <AiKeyButton />
        <button
          type="button"
          onClick={() => clear(project.id)}
          disabled={busy || thread.length === 0}
          className="rounded-lg border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[12px] text-white disabled:opacity-50"
        >
          Clear
        </button>
        {phoneBridge() && project.reel && (
          <button
            type="button"
            onClick={() => {
              useEditor.getState().setTool("reels");
              useEditor.getState().setPanelOpen(true);
              setOpen(false);
            }}
            data-reel-chat-reels
            className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[12px] text-white"
          >
            <LayoutGrid size={14} />
            All reels
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen(false)}
          data-reel-chat-back
          className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[12px] text-white"
        >
          <ArrowLeft size={14} />
          Back to editing
        </button>
      </div>

      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3 text-[13px]" aria-live="polite">
        <CoachArea />
        {visible.length === 0 && (
          noVideo ? (
            <div className="space-y-1">
              <p className="text-white">Add a video first.</p>
              <p className="text-label-3">Press Import clips, then ask the coach about it.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-label-3">Ask about this video.</p>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void doSend(s)}
                    disabled={busy}
                    className="rounded-full border border-coach-edge bg-coach-raise px-3 py-1 text-[12px] text-white hover:bg-coach-edge disabled:opacity-50"
                  >
                    {s}
                  </button>
                ))}
                {scheduleBridge() && !tiktok && (
                  <button
                    type="button"
                    onClick={() => void doSend("Schedule it for tomorrow at 10 AM")}
                    disabled={busy}
                    className="rounded-full border border-coach-edge bg-coach-raise px-3 py-1 text-[12px] text-white hover:bg-coach-edge disabled:opacity-50"
                  >
                    Schedule it for tomorrow at 10 AM
                  </button>
                )}
              </div>
            </div>
          )
        )}
        {visible.map((m) =>
          m.role === "you" ? (
            <p key={m.id} className="ml-6 whitespace-pre-wrap rounded-xl rounded-br-sm bg-sys-blue px-3 py-2 text-right text-white [overflow-wrap:anywhere] select-text">
              {m.text}
            </p>
          ) : (
            <div key={m.id} className="mr-6 space-y-1">
              <p className="whitespace-pre-wrap rounded-xl rounded-bl-sm bg-sys-gray4 px-3 py-2 text-label-1 [overflow-wrap:anywhere] select-text">
                {m.text}
              </p>
              <ChangeCard projectId={project.id} message={m} />
              {!tiktok && <ScheduleCard projectId={project.id} message={m} />}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copy(m.id, m.text)}
                  className="text-[11px] text-label-3 hover:text-white"
                >
                  {copiedId === m.id ? "Copied" : "Copy"}
                </button>
                <span className="text-[11px] text-label-3">
                  {onWebsite()
                    ? m.by
                    : m.by === "DeepSeek"
                      ? "DeepSeek (cloud). The Mac Studio did not answer, so your message and the video's words were sent to DeepSeek."
                      : "Mac Studio"}
                </span>
              </div>
            </div>
          ),
        )}
        {busy && (
          <p className="text-label-3">
            {onWebsite() ? `Thinking… ${aiName()} can take a minute.` : "Thinking… the Mac Studio can take a minute."}
          </p>
        )}
      </div>

      {error && (
        <p className="px-3 pb-1 text-[12px] text-sys-red" role="alert">
          {error}
        </p>
      )}
      {error && <ProblemLogButton className="px-3 pb-1" />}

      {composerOpen && (
        <div className="m-2 rounded-xl border border-coach-line bg-coach-card p-2.5">
          {!noVideo && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5" data-reel-chat-write>
              <span className="text-[12px] text-label-3">Write</span>
              {(tiktok ? TIKTOK_WRITE_BUTTONS : WRITE_BUTTONS).map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onClick={() => void doSend(b.message)}
                  disabled={busy}
                  className="flex items-center gap-1.5 rounded-full border border-coach-edge bg-coach-raise px-3 py-1 text-[12px] text-white disabled:opacity-50"
                >
                  {b.label === "Caption" && <Quote size={14} />}
                  {b.label === "Hashtags" && <Hash size={14} />}
                  {b.label === "Opening line" && <Zap size={14} />}
                  {b.label === "End card words" && <Flag size={14} />}
                  {b.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-end rounded-3xl border border-coach-edge bg-coach-bg pl-4 pr-1.5 py-1.5 focus-within:border-coach-blue">
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void doSend(draft);
                }
              }}
              rows={2}
              maxLength={4000}
              placeholder="Ask about this video…"
              aria-label="Message to the AI"
              className="min-h-[2.5rem] flex-1 resize-none bg-transparent px-0 py-2 text-[13px] text-white placeholder:text-label-3 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void doSend(draft)}
              disabled={!draft.trim() || busy}
              aria-label="Send"
              className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-coach-blue text-white disabled:opacity-50"
            >
              <ArrowUp size={16} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
