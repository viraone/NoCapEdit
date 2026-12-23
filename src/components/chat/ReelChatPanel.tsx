"use client";
import { CaptionEditBox } from "./CaptionEditBox";
import { MeasureWindow } from "./MeasureWindow";
import ProblemLogButton from "@/components/errors/ProblemLogButton";
import { useEffect, useRef, useState } from "react";
import { Bot, LayoutGrid, Quote, Hash, Zap, Flag, Maximize2, Minimize2 } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { useReelChat, type ChatMessage } from "@/lib/chat/chatStore";
import { ChangeCard } from "@/components/chat/ChangeCard";
import { ScheduleCard } from "@/components/chat/ScheduleCard";
import { CoachSlot } from "./CoachSlot";
import { AiKeyButton } from "@/components/chat/AiKeyButton";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { FileAskBar } from "@/components/chat/FileAskBar";
import { onWebsite, aiName } from "@/lib/chat/chatBridge";
import { phoneBridge } from "@/lib/phone/phoneBridge";
import { isTikTok } from "@/lib/coach/audience";
import { useCoachChoice } from "@/lib/coach/coachChoice";
import { ModelChip } from "@/components/chat/ModelChip";
import { withoutReplies, endsWithReply } from "@/lib/coach/replyThread";
import { AddPieceCard } from "@/components/chat/AddPieceCard";
import { SuggestReply } from "@/components/chat/SuggestReply";
import { planAdd, wantsAdd, type AddPlan } from "@/lib/coach/addPlan";
import { sourceWords } from "@/lib/coach/pickMemory";
import { clipsKey } from "@/lib/coach/listenVideo";
import { layoutClips } from "@/lib/models/timeline";
import { boldParts } from "@/lib/chat/boldParts";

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

function ReelChatPanelBody() {
  const project = useEditor((s) => s.project);
  const noVideo = !project || project.clips.length === 0;
  const tiktok = isTikTok(project);
  const setOpen = useReelChat((s) => s.setOpen);
  const thread = useReelChat((s) => (project ? s.threads[project.id] ?? NO_MESSAGES : NO_MESSAGES));
  const busy = useReelChat((s) => (project ? !!s.busy[project.id] : false));
  const typing = useReelChat((s) => (project ? s.typing[project.id] ?? "" : ""));
  const error = useReelChat((s) => (project ? s.error[project.id] ?? "" : ""));
  const send = useReelChat((s) => s.send);
  const clear = useReelChat((s) => s.clear);
  const composerOpen = useReelChat((s) => s.composerOpen);
  const expanded = useReelChat((s) => s.expanded);
  const toggleExpanded = useReelChat((s) => s.toggleExpanded);
  const startedAt = useReelChat((s) => (project ? s.startedAt[project.id] ?? 0 : 0));
  const queued = useReelChat((s) => (project ? s.queued[project.id] ?? "" : ""));

  const [draft, setDraft] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [adds, setAdds] = useState<{ id: number; text: string; plan: AddPlan | null; snapshot: string }[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dropAdd = (id: number) => setAdds((list) => list.filter((e) => e.id !== id));

  const visible = withoutReplies(thread).filter((m) => !m.hidden);
  const replying = endsWithReply(thread);

  const modelLabel = (() => {
    const lastAi = [...thread].reverse().find((m) => m.role === "ai" && m.by);
    if (lastAi?.by) {
      const name = lastAi.by;
      if (name === "Mac Studio" || name === "The Mac Studio") return "Qwen · Mac Studio";
      return name;
    }
    if (!onWebsite()) return "DeepSeek";
    const name = aiName();
    if (name === "Mac Studio" || name === "The Mac Studio") return "Qwen · Mac Studio";
    return name;
  })();

  useEffect(() => {
    if (visible.length === 0 && adds.length === 0) return;
    if (replying) return;
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [visible.length, busy, replying, adds.length, typing]);

  const openId = project?.id ?? "";
  useEffect(() => {
    useReelChat.getState().restore(openId);
  }, [openId]);

  useEffect(() => {
    let lastN = useReelChat.getState().prefill?.n ?? 0;
    let raf = 0;
    const unsub = useReelChat.subscribe((state) => {
      const p = state.prefill;
      if (p && p.n !== lastN) {
        lastN = p.n;
        if (p.append) {
          setDraft((d) => (d ? p.text + "\n" + d : p.text));
        } else {
          setDraft(p.text);
        }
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
    const src = sourceWords(project);
    if (src && tiktok && project.clips.length > 1 && trimmed === "How can I make it better?") {
      setAdds((list) => [...list.filter((e) => e.plan !== null), { id: Date.now(), text: trimmed, plan: null, snapshot: clipsKey(project) }]);
      return;
    }
    if (src && wantsAdd(trimmed)) {
      try {
        const pieces = layoutClips(project.clips).map((l) => ({ start: l.start, end: l.end, inPoint: l.clip.inPoint, outPoint: l.clip.outPoint }));
        const plan = planAdd(trimmed, src.words, pieces, src.videoSeconds);
        const refusal = !plan.ok && /\badd\b/i.test(trimmed) && !plan.why.startsWith("Quote the line") && plan.why !== "Those lines are already in your reel.";
        if (plan.ok || refusal) {
          setAdds((list) => [...list, { id: Date.now(), text: trimmed, plan, snapshot: clipsKey(project) }]);
          return;
        }
      } catch { /* fall through: send it to the coach */ }
    }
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
        <ModelChip />
        <AiKeyButton />
        <button
          type="button"
          onClick={toggleExpanded}
          data-chat-expand
          aria-pressed={expanded}
          aria-label={expanded ? "Make the chat smaller" : "Make the chat bigger"}
          title={expanded ? "Make the chat smaller" : "Make the chat bigger"}
          className="flex h-[30px] w-[30px] items-center justify-center rounded-lg border border-coach-edge bg-coach-raise text-white"
        >
          {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
        <button
          type="button"
          data-chat-clear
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
      </div>

      <div data-chat-body className={expanded ? "flex min-h-0 flex-1 flex-row" : "flex min-h-0 flex-1 flex-col"}>
      <div data-chat-column className="flex min-h-0 min-w-0 flex-1 flex-col">
      <CaptionEditBox />
      <MeasureWindow />

      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3 text-[13px]" aria-live="polite">
        <div data-coach-slot="list" className="contents" />
        {visible.length === 0 && (
          noVideo ? (
            <div className="space-y-1">
              <p className="text-white">Add a video first.</p>
              <p className="text-label-3">Press Import clips, then ask the coach about it.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-label-3">Ask about this video.</p>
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
                {boldParts(m.text).map((part, i) =>
                  part.style === "bold" ? (
                    <strong key={i} className="font-semibold text-white">{part.text}</strong>
                  ) : part.style === "em" ? (
                    <em key={i}>{part.text}</em>
                  ) : (
                    <span key={i}>{part.text}</span>
                  ),
                )}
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
                      ? "DeepSeek (cloud). Your message and the video's words were sent to DeepSeek."
                      : "Mac Studio"}
                </span>
              </div>
            </div>
          ),
        )}
        {adds.map((e) => (
          <div key={e.id} className="space-y-1">
            <p className="ml-6 whitespace-pre-wrap rounded-xl rounded-br-sm bg-sys-blue px-3 py-2 text-right text-white [overflow-wrap:anywhere] select-text">{e.text}</p>
            {e.plan === null ? (
              <SuggestReply onAsk={() => { dropAdd(e.id); void send(project.id, e.text, project); }} />
            ) : e.plan.ok ? (
              <AddPieceCard plan={e.plan} snapshot={e.snapshot} onClose={() => dropAdd(e.id)} onAsk={() => { dropAdd(e.id); void send(project.id, e.text, project); }} />
            ) : (
              <p data-testid="coach-add-refused" className="whitespace-pre-wrap rounded-xl rounded-bl-sm bg-sys-gray4 px-3 py-2 text-label-1 [overflow-wrap:anywhere] select-text">{e.plan.why}</p>
            )}
          </div>
        ))}
        {thread.length > 0 && !busy && (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              data-chat-clear-end
              onClick={() => clear(project.id)}
              className="rounded-lg border border-coach-edge px-2.5 py-1 text-[11px] text-white/70 hover:border-white/40 hover:text-white"
            >
              Clear conversation
            </button>
          </div>
        )}
        {busy && typing ? (
          <div data-chat-typing className="mr-6 whitespace-pre-wrap rounded-xl rounded-bl-sm bg-sys-gray4 px-3 py-2 text-label-1 [overflow-wrap:anywhere] select-text">
            {typing}
            <span aria-hidden className="ml-0.5 inline-block h-3 w-1.5 animate-pulse rounded-sm bg-current align-middle opacity-60" />
          </div>
        ) : busy ? (
          <p data-chat-thinking className="text-label-3">
            {onWebsite() ? `Thinking… ${aiName()} can take a minute.` : "Thinking… the Mac Studio can take a minute."}
          </p>
        ) : null}
      </div>

      {error && (
        <p className="px-3 pb-1 text-[12px] text-sys-red" role="alert">
          {error}
        </p>
      )}
      {error && <ProblemLogButton className="px-3 pb-1" />}

      {composerOpen && (
        <div className="m-2">
          <FileAskBar />
          <ChatComposer
            value={draft}
            onChange={setDraft}
            inputRef={textareaRef}
            busy={busy}
            startedAt={startedAt}
            queued={queued}
            modelLabel={modelLabel}
            onSubmit={() => {
              if (busy) {
                useReelChat.getState().queue(project.id, draft);
                setDraft("");
              } else {
                void doSend(draft);
              }
            }}
            onStop={() => {
              const back = useReelChat.getState().stop(project.id);
              if (back) {
                setDraft((d) => (d ? back + "\n" + d : back));
              }
            }}
            menu={noVideo ? [] : (tiktok ? TIKTOK_WRITE_BUTTONS : WRITE_BUTTONS).map((b) => ({
              label: b.label === "Caption" ? "Write a caption" : b.label === "Hashtags" ? "Write hashtags" : b.label === "Opening line" ? "Write an opening line" : b.label === "End card words" ? "Write end card words" : "Write " + b.label.toLowerCase(),
              Icon: b.label === "Caption" ? Quote : b.label === "Hashtags" ? Hash : b.label === "Opening line" ? Zap : Flag,
              onPick: () => void doSend(b.message),
            }))}
          />
        </div>
      )}
      </div>
      {expanded && (
        <div
          data-coach-slot="side"
          className="min-h-0 w-[46%] min-w-[340px] shrink-0 overflow-y-auto border-l border-coach-line px-3 py-3 text-[13px]"
        />
      )}
      </div>
      <CoachSlot side={expanded} />
    </section>
  );
}

/** A change of coach on the top bar's switch starts the panel afresh, so every part inside reads the new coach. */
export function ReelChatPanel() {
  const project = useEditor((s) => s.project);
  useCoachChoice((s) => s.choices);
  return <ReelChatPanelBody key={isTikTok(project) ? "tiktok" : "instagram"} />;
}
