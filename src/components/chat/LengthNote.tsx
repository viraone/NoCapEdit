"use client";
import { useReelChat, type ChatMessage } from "@/lib/chat/chatStore";
import { useEditor } from "@/store/editorStore";
import { layoutClips } from "@/lib/models/timeline";
import { draftOfPlan } from "@/lib/chat/planDraft";
import { usePromise } from "@/lib/coach/promiseStore";
import { laughterFor } from "@/lib/chat/chatLaughs";
import { askedLength, lengthLine } from "@/lib/chat/askedLength";

const NO_MESSAGES: ChatMessage[] = [];

const lengthOf = (clips: Parameters<typeof layoutClips>[0]) => Math.max(0, ...layoutClips(clips).map((l) => l.end));

/** The video's length against the length the producer asked for, before and after Apply. */
export function LengthNote({ message }: { message: ChatMessage }) {
  const project = useEditor((s) => s.project);
  const thread = useReelChat((s) => (project ? (s.threads[project.id] ?? NO_MESSAGES) : NO_MESSAGES));
  if (!project) return null;

  const at = thread.findIndex((m) => m.id === message.id);
  const mine = thread.slice(0, Math.max(at, 0)).findLast((m) => m.role === "you");
  const asked = mine ? askedLength(mine.text) : null;
  if (!asked) return null;

  const applied = (message.proposal?.results?.length ?? 0) > 0;
  const steps = message.proposal?.steps ?? [];
  let seconds = lengthOf(project.clips);
  let when: "about" | "atMost" | "now" = "now";
  if (!applied) {
    // A best-part trim or the coach's pick decides the length only when it runs.
    // Parts named in words are found only when the step runs, so the length is not known before Apply.
    const unknown = steps.some(
      (s) =>
        s.kind === "coach_pick" ||
        (s.kind === "deferred" && s.type === "fit_length") ||
        (s.kind === "change" && s.change.type === "keep_parts"),
    );
    if (steps.length === 0 || unknown) return null;
    const planOpts = { promise: usePromise.getState().byProject[project.id]?.promise, laughter: laughterFor(project) };
    seconds = lengthOf(draftOfPlan(project, steps, planOpts).draft.clips);
    when = steps.some((s) => s.kind === "deferred") ? "atMost" : "about";
  }

  const line = lengthLine(seconds, asked, when);
  return (
    <p data-chat-length-note className={`text-[11px] ${line.off ? "text-sys-red" : "text-label-2"}`}>
      {line.text}
    </p>
  );
}
