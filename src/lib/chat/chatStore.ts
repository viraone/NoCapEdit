import { create } from "zustand";
import type { ChatTurn } from "@/lib/chat/chatBridge";
import { askChat } from "@/lib/chat/chatBridge";
import type { VideoProject } from "@/lib/models/project";
import { reelFacts } from "@/lib/chat/reelFacts";
import { splitReply } from "@/lib/chat/splitReply";
import { splitSchedule } from "@/lib/chat/splitSchedule";
import { withoutFakeDone } from "@/lib/chat/fakeDone";
import { historyTurns } from "@/lib/chat/chatHistory";
import { videoPrint } from "@/lib/chat/planChanges";
import { planWholeEdit, type PlanStep, type WholeEditPlan } from "@/lib/chat/wholeEdit";
import { askedToSchedule } from "@/lib/chat/outboundGuard";
import type { StepResult } from "@/lib/chat/runPlanAction";
import { useChatJobs } from "@/lib/chat/jobs";
import { stopNow } from "@/lib/chat/runJobs";
import { needsRetry, retryHint, retryHelped } from "@/lib/chat/retryRefused";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import { usePromise } from "@/lib/coach/promiseStore";
import { openingKey, promiseFacts } from "@/lib/coach/promise";
import { useResults } from "@/lib/coach/resultsStore";
import { openingPatternFacts } from "@/lib/coach/openingPattern";
import { laughsFor, laughFacts, laughterFor } from "@/lib/chat/chatLaughs";
import { hookFacts } from "@/lib/coach/hookFacts";
import { useCoach } from "@/lib/coach/coachStore";
import { useCoachPick, pickFacts } from "@/lib/coach/pickForChat";
import { usePickAsk, heardFacts } from "@/lib/coach/pickAsk";
import { coachPrint } from "@/lib/coach/banner";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { goToAsk, goToReply, goToMark } from "@/lib/chat/goToAsk";
import { useDoneFlash } from "@/lib/chat/doneFlash";
import { videoLength } from "@/lib/chat/areas/shared";
import { pastedFacts, usePastedPicture } from "@/lib/chat/pastedPicture";
import { pictureForChat } from "@/lib/chat/pictureForChat";
import { asksToLook, makeSheet, SHEET_NOTE } from "@/lib/chat/lookAtVideo";
import { useChatPointer, pointerFacts, needsPointer } from "@/lib/chat/pointer";
import { useVoiceDraft } from "@/lib/chat/voiceInput";
import type { DoneInfo } from "@/lib/chat/doneInfo";
import { loadThread, saveThread } from "@/lib/chat/chatMemory";
import { askMissed } from "@/lib/chat/chatBridge";
import { shouldCheckMissed, missedAskFor, withoutKept, withoutPlannedMusic, withMissed, withoutStaleChecks, CHECKING, FAILED, type MissedState } from "@/lib/chat/missedCheck";
import type { LengthClash } from "@/lib/chat/lengthClash";
import { clashLine, withTrimStep } from "@/lib/chat/lengthClash";
import { secondLook } from "@/lib/chat/secondLook";
import { dropUnaskedCuts } from "@/lib/chat/problemReport";

export interface Proposal {
  changes: PlannedChange[];
  refused: string[];
  basis: string;
  after?: string;
  steps?: PlanStep[];
  needsCaptionsFirst?: boolean;
  results?: StepResult[];
  stopped?: boolean;
  done?: DoneInfo;
  lengthClash?: LengthClash;
}

export interface ChatMessage extends ChatTurn {
  id: number;
  by?: string;
  proposal?: Proposal;
  schedule?: { raw: Record<string, unknown> };
  raw?: unknown[];
  /** Kept in the thread for the AI model, but not drawn in the chat (the plan's card already shows it). */
  hidden?: boolean;
  /** Asked things no step of the plan covers (a second, list-only ask after a long message). */
  missed?: MissedState;
  /** Plan steps a second ask added after the first plan left them out. */
  added?: string[];
}

interface ReelChatState {
  open: boolean;
  /** true while the panel is open because the chat-box icon opened it: no report is offered */
  quiet: boolean;
  composerOpen: boolean;
  /** The panel is shown big: it covers the preview, chat on the left and the coach's steps on the right. */
  expanded: boolean;
  threads: Record<string, ChatMessage[]>;
  busy: Record<string, boolean>;
  /** The words of the reply written so far, while the AI is still answering ("" when none). */
  typing: Record<string, string>;
  error: Record<string, string>;
  prefill: { text: string; n: number; append?: boolean } | null;
  startedAt: Record<string, number>;
  queued: Record<string, string>;
  setOpen: (open: boolean, opts?: { quiet?: boolean }) => void;
  setComposerOpen: (open: boolean) => void;
  toggleComposer: () => void;
  toggleExpanded: () => void;
  pressChatBox: () => void;
  askAbout: (text: string) => void;
  send: (projectId: string, text: string, project: VideoProject) => Promise<void>;
  markApplied: (projectId: string, messageId: number, after: string, done?: DoneInfo) => void;
  finishPlan: (
    projectId: string,
    messageId: number,
    after: string,
    results: StepResult[],
    stopped: boolean,
    doneMessage?: string,
    done?: DoneInfo,
  ) => void;
  dismissProposal: (projectId: string, messageId: number) => void;
  chooseLength: (projectId: string, messageId: number, choice: "keep" | "trim") => void;
  clear: (projectId: string) => void;
  queue: (projectId: string, text: string) => void;
  stop: (projectId: string) => string;
  restore: (projectId: string) => void;
}

let nextId = 1;
const requestCounter: Record<string, number> = {};

export const useReelChat = create<ReelChatState>((set, get) => ({
  open: false,
  quiet: false,
  composerOpen: true,
  expanded: false,
  threads: {},
  busy: {},
  typing: {},
  error: {},
  prefill: null,
  startedAt: {},
  queued: {},

  setOpen(open: boolean, opts?: { quiet?: boolean }) {
    // Opening a panel that is already open keeps how it was first opened.
    const quiet = !open ? false : get().open ? get().quiet : opts?.quiet === true;
    set({ open, quiet });
  },

  setComposerOpen(open: boolean) {
    set({ composerOpen: open });
  },

  toggleComposer() {
    set((s) => ({ composerOpen: !s.composerOpen }));
  },

  toggleExpanded() {
    set((s) => ({ expanded: !s.expanded }));
  },

  /** The chat-box icon: opens a closed panel quietly with the box showing; in an open panel it shows or hides the box. */
  pressChatBox() {
    const s = get();
    if (!s.open) set({ open: true, quiet: true, composerOpen: true });
    else set({ composerOpen: !s.composerOpen });
  },

  askAbout(text: string) {
    set((s) => ({ prefill: { text, n: (s.prefill?.n ?? 0) + 1 }, composerOpen: true }));
  },

  async send(projectId: string, text: string, project: VideoProject): Promise<void> {
    get().restore(projectId);
    const trimmed = text.trim();
    if (!trimmed) return;
    if (get().busy[projectId]) return;

    if (/^stop(?:\s+(?:it|now|that|everything|the\s+edit))?[.!]?$/i.test(trimmed) && useChatJobs.getState().running.length > 0) {
      stopNow();
      const youMsg: ChatMessage = { id: nextId++, role: "you", text: trimmed };
      const aiMsg: ChatMessage = { id: nextId++, role: "ai", text: "Stopped." };
      set((s) => ({
        threads: { ...s.threads, [projectId]: [...(s.threads[projectId] ?? []), youMsg, aiMsg] },
      }));
      return;
    }

    const goTo = goToAsk(trimmed, videoLength(project));
    if (goTo) {
      useEditor.getState().seek(goTo.seconds);
      if (goTo.play) engine.play();
      useDoneFlash.getState().flash(goTo.seconds, goToMark(goTo));
      const youMsg: ChatMessage = { id: nextId++, role: "you", text: trimmed };
      const aiMsg: ChatMessage = { id: nextId++, role: "ai", text: goToReply(goTo) };
      set((s) => ({
        threads: { ...s.threads, [projectId]: [...(s.threads[projectId] ?? []), youMsg, aiMsg] },
      }));
      return;
    }

    const spoken = useVoiceDraft.getState().spoken;
    useVoiceDraft.getState().setSpoken(false);
    const pointed = useChatPointer.getState().current(projectId);
    if (!pointed && needsPointer(trimmed)) {
      const youMsg: ChatMessage = { id: nextId++, role: "you", text: trimmed };
      const aiMsg: ChatMessage = { id: nextId++, role: "ai", text: "Click what you mean on the video or timeline (or turn on Point mode) so I know which part to change." };
      set((s) => ({
        threads: { ...s.threads, [projectId]: [...(s.threads[projectId] ?? []), youMsg, aiMsg] },
      }));
      return;
    }

    const reqId = (requestCounter[projectId] ?? 0) + 1;
    requestCounter[projectId] = reqId;

    const hadPaste = usePastedPicture.getState().file !== null;
    // Taken now, before anything is awaited, so a picture pasted while this one is on its way waits for the next message.
    const pictureFile = usePastedPicture.getState().sendWith(projectId);
    const youText = hadPaste ? trimmed + "\n[picture attached]" : trimmed;
    const youMsg: ChatMessage = { id: nextId++, role: "you", text: youText };
    const thread = [...(get().threads[projectId] ?? []), youMsg];

    set((s) => ({
      threads: { ...s.threads, [projectId]: thread },
      busy: { ...s.busy, [projectId]: true },
      typing: { ...s.typing, [projectId]: "" },
      error: { ...s.error, [projectId]: "" },
      startedAt: { ...s.startedAt, [projectId]: Date.now() },
    }));

    const saved = usePromise.getState().byProject[project.id];
    const coachPick = useCoachPick.getState().picks[projectId] ?? null;
    let facts = reelFacts(project) + promiseFacts(saved?.promise, !!saved?.openingKey && saved.openingKey === openingKey(project));
    try {
      if (!useResults.getState().loaded) await useResults.getState().load();
      const pattern = openingPatternFacts(useResults.getState().posts);
      if (pattern) facts += "\n" + pattern;
    } catch {
      // ignore
    }
    const laughs = await laughsFor(project, trimmed);
    facts += laughFacts(laughs);
    
    const coach = useCoach.getState();
    let hookReport: { verdict: import("@/lib/coach/hookVerdict").HookVerdict; measures: import("@/lib/coach/hookMeasures").HookMeasures } | "stale" | null = null;
    if (coach.projectId === project.id && coach.verdict && coach.measures) {
      if (coach.print === coachPrint(project)) {
        hookReport = { verdict: coach.verdict, measures: coach.measures };
      } else {
        hookReport = "stale";
      }
    }
    facts += hookFacts(hookReport);
    // What the coach picked and how it got there, so "why did you pick this?" can be answered.
    facts += pickFacts(useCoachPick.getState().picks[projectId]);
    facts += heardFacts(usePickAsk.getState().lines[projectId], project.cues.length > 0);
    // A picture pasted into the chat goes with the message, and the model is told it is there.
    const picture = pictureFile ? await pictureForChat(pictureFile) : null;
    facts += pastedFacts(picture !== null);
    let sheet: string | null = null;
    if (
      picture === null &&
      typeof window !== "undefined" &&
      Boolean(window.nocapDesktop) &&
      asksToLook(trimmed) &&
      project.clips.length > 0
    ) {
      sheet = await makeSheet(project, useEditor.getState().assetUrls);
    }
    if (sheet) {
      facts += SHEET_NOTE;
    }
    if (requestCounter[projectId] !== reqId) return;
    const pictureToSend = picture ?? sheet;
    facts += pointerFacts(pointed);

    const turns: ChatTurn[] = historyTurns(thread);

    const onText = (textSoFar: string) => {
      if (requestCounter[projectId] !== reqId) return;
      set((s) => ({ typing: { ...s.typing, [projectId]: withoutFakeDone(textSoFar) } }));
    };

    try {
      const answer = await askChat(pictureToSend ? { facts, turns, picture: pictureToSend } : { facts, turns }, undefined, onText);
      
      if (requestCounter[projectId] !== reqId) return;

      const { text: splitText, raw, broken } = splitReply(answer.reply);
      const { text: filteredText, raw: filteredRaw } = dropUnaskedCuts(trimmed, splitText, raw);
      const replyText = withoutFakeDone(filteredText);
      let proposal: Proposal | undefined;
      let plan: WholeEditPlan | undefined;
      if (filteredRaw.length > 0) {
        plan = planWholeEdit(project, filteredRaw, { askText: trimmed, spoken, pointer: pointed, promise: saved?.promise, laughs, laughter: laughterFor(project), coachPick });
        proposal = { changes: plan.changes, refused: plan.refused, steps: plan.steps, needsCaptionsFirst: plan.needsCaptionsFirst, basis: videoPrint(project), lengthClash: plan.lengthClash };
      } else if (broken) {
        proposal = { changes: [], refused: ["Its suggested change could not be read. Ask again."], basis: videoPrint(project) };
      }

      let finalAnswer = answer;
      let finalRaw = filteredRaw;
      let finalProposal = proposal;
      let finalText = replyText;

      if (plan && needsRetry({ changes: plan.steps, refused: plan.refused }, answer.by)) {
        try {
          const second = await askChat(pictureToSend ? { facts, turns, picture: pictureToSend } : { facts, turns }, { spare: true, hint: retryHint(plan.refused) }, onText);
          
          if (requestCounter[projectId] !== reqId) return;

          const { text: secondText, raw: secondRaw, broken: secondBroken } = splitReply(second.reply);
          let secondProposal: Proposal | undefined;
          let secondPlan: WholeEditPlan | undefined;
          if (secondRaw.length > 0) {
            secondPlan = planWholeEdit(project, secondRaw, { askText: trimmed, spoken, pointer: pointed, promise: saved?.promise, laughs, laughter: laughterFor(project), coachPick });
            secondProposal = { changes: secondPlan.changes, refused: secondPlan.refused, steps: secondPlan.steps, needsCaptionsFirst: secondPlan.needsCaptionsFirst, basis: videoPrint(project), lengthClash: secondPlan.lengthClash };
          } else if (secondBroken) {
            secondProposal = { changes: [], refused: ["Its suggested change could not be read. Ask again."], basis: videoPrint(project) };
          }
          if (secondPlan && retryHelped({ changes: secondPlan.steps })) {
            finalAnswer = second;
            finalRaw = secondRaw;
            finalProposal = secondProposal;
            finalText = secondText;
          }
        } catch {
          // retry failed: keep the first answer
        }
      }

      let added: string[] | undefined;
      if (finalProposal?.steps && shouldCheckMissed(trimmed, finalProposal)) {
        const more = await secondLook({
          reply: finalAnswer.reply,
          turns,
          planned: finalRaw,
          steps: finalProposal.steps,
          ask: (t) => askChat({ facts, turns: t }),
          plan: (r) => planWholeEdit(project, r, { askText: trimmed, spoken, pointer: pointed, promise: saved?.promise, laughs, laughter: laughterFor(project), coachPick }),
        });
        if (requestCounter[projectId] !== reqId) return;
        if (more) {
          finalRaw = more.raw;
          finalProposal = {
            changes: more.plan.changes,
            refused: more.plan.refused,
            steps: more.plan.steps,
            needsCaptionsFirst: more.plan.needsCaptionsFirst,
            basis: videoPrint(project),
            lengthClash: more.plan.lengthClash,
          };
          added = more.added;
        }
      }

      const { text: schedText, raw: schedRaw, broken: schedBroken } = splitSchedule(finalText);
      const allowedSchedule = schedRaw && askedToSchedule(trimmed) ? schedRaw : null;
      let displayText = schedText;
      if (schedBroken) {
        displayText += (displayText ? " " : "") + "(The scheduling details could not be read. Ask again.)";
      }
      if (!displayText) {
        displayText = allowedSchedule ? "Here is what I prepared for the Schedule form." : "Here is what I suggest:";
      }
      let finalDisplayText = displayText;
      if (sheet && finalAnswer.by === "Mac Studio") {
        finalDisplayText = "I looked at 9 frames of your video.\n\n" + finalDisplayText;
      }
      const aiMsg: ChatMessage = {
        id: nextId++,
        role: "ai",
        text: finalDisplayText,
        by: finalAnswer.by,
        proposal: finalProposal,
        schedule: allowedSchedule ? { raw: allowedSchedule } : undefined,
        raw: finalRaw.length > 0 ? finalRaw : undefined,
        missed: finalProposal && shouldCheckMissed(trimmed, finalProposal) ? CHECKING : undefined,
        added,
      };
      
      if (requestCounter[projectId] !== reqId) return;

      const queuedText = get().queued[projectId];
      set((s) => ({
        threads: { ...s.threads, [projectId]: [...(s.threads[projectId] ?? []), aiMsg] },
        busy: { ...s.busy, [projectId]: false },
        typing: { ...s.typing, [projectId]: "" },
        startedAt: { ...s.startedAt, [projectId]: 0 },
        queued: { ...s.queued, [projectId]: "" },
      }));

      if (aiMsg.missed && finalProposal) {
        void askMissed(missedAskFor(trimmed, finalProposal.lengthClash ? { ...finalProposal, refused: [...finalProposal.refused, clashLine(finalProposal.lengthClash)] } : finalProposal)).then((answer) => {
          set((s) => ({
            threads: {
              ...s.threads,
              [projectId]: withMissed(s.threads[projectId] ?? [], aiMsg.id, answer ? { state: "done", items: withoutPlannedMusic(withoutKept(answer.items, trimmed), finalProposal.steps) } : FAILED),
            },
          }));
        });
      }

      if (queuedText) {
        const editorProject = useEditor.getState().project;
        if (editorProject && editorProject.id === projectId) {
          void get().send(projectId, queuedText, editorProject);
        }
      }
    } catch (e) {
      if (requestCounter[projectId] !== reqId) return;
      const msg = e instanceof Error ? e.message : String(e);
      
      const queuedText = get().queued[projectId];
      set((s) => {
        const current = s.threads[projectId] ?? [];
        const withoutYou = current.filter((m) => m.id !== youMsg.id);
        return {
          threads: { ...s.threads, [projectId]: withoutYou },
          busy: { ...s.busy, [projectId]: false },
          typing: { ...s.typing, [projectId]: "" },
          error: { ...s.error, [projectId]: msg },
          startedAt: { ...s.startedAt, [projectId]: 0 },
          queued: { ...s.queued, [projectId]: "" },
          prefill: queuedText ? { text: queuedText, n: (s.prefill?.n ?? 0) + 1, append: true } : s.prefill,
        };
      });
    }
  },

  markApplied(projectId: string, messageId: number, after: string, done?: DoneInfo) {
    set((s) => ({
      threads: {
        ...s.threads,
        [projectId]: (s.threads[projectId] ?? []).map((m) => {
          if (m.id !== messageId) return m;
          const proposal = m.proposal ?? { changes: [], refused: [], basis: "" };
          return { ...m, proposal: { ...proposal, after, done } };
        }),
      },
    }));
  },

  finishPlan(projectId, messageId, after, results, stopped, doneMessage, done) {
    set((s) => {
      const updated = (s.threads[projectId] ?? []).map((m) => {
        if (m.id !== messageId) return m;
        const proposal = m.proposal ?? { changes: [], refused: [], basis: "" };
        return { ...m, proposal: { ...proposal, after, results, stopped, done } };
      });
      if (doneMessage && doneMessage.trim()) {
        updated.push({ id: nextId++, role: "ai", text: doneMessage, by: "NoCap Edit", hidden: true });
      }
      return { threads: { ...s.threads, [projectId]: updated } };
    });
  },

  dismissProposal(projectId: string, messageId: number) {
    set((s) => ({
      threads: {
        ...s.threads,
        [projectId]: (s.threads[projectId] ?? []).map((m) => {
          if (m.id !== messageId) return m;
          const copy = { ...m };
          delete copy.proposal;
          return copy;
        }),
      },
    }));
  },

  chooseLength(projectId: string, messageId: number, choice: "keep" | "trim") {
    set((s) => ({
      threads: {
        ...s.threads,
        [projectId]: (s.threads[projectId] ?? []).map((m) => {
          if (m.id !== messageId) return m;
          const proposal = m.proposal;
          if (!proposal) return m;
          if (!proposal.lengthClash) return m;
          if (proposal.lengthClash.choice) return m;
          if (proposal.results) return m;
          if (choice === "keep") {
            return { ...m, proposal: { ...proposal, lengthClash: { ...proposal.lengthClash, choice: "keep" } } };
          }
          return {
            ...m,
            proposal: {
              ...proposal,
              steps: withTrimStep(proposal.steps ?? [], proposal.lengthClash.asked),
              lengthClash: { ...proposal.lengthClash, choice: "trim" },
            },
          };
        }),
      },
    }));
  },

  clear(projectId: string) {
    if (get().busy[projectId]) return;
    usePastedPicture.getState().forget();
    useChatPointer.getState().clear();
    useVoiceDraft.getState().setSpoken(false);
    set((s) => ({
      threads: { ...s.threads, [projectId]: [] },
      typing: { ...s.typing, [projectId]: "" },
      error: { ...s.error, [projectId]: "" },
      queued: { ...s.queued, [projectId]: "" },
    }));
  },

  queue(projectId: string, text: string) {
    if (!get().busy[projectId]) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    set((s) => {
      const current = s.queued[projectId] ?? "";
      const next = current ? `${current}\n${trimmed}` : trimmed;
      return { queued: { ...s.queued, [projectId]: next } };
    });
  },

  stop(projectId: string): string {
    if (!get().busy[projectId]) return "";
    
    requestCounter[projectId] = (requestCounter[projectId] ?? 0) + 1;
    
    const stoppedMsg: ChatMessage = {
      id: nextId++,
      role: "ai",
      text: "Stopped.",
    };
    
    const waitingText = get().queued[projectId] ?? "";
    
    set((s) => ({
      threads: { ...s.threads, [projectId]: [...(s.threads[projectId] ?? []), stoppedMsg] },
      busy: { ...s.busy, [projectId]: false },
      typing: { ...s.typing, [projectId]: "" },
      startedAt: { ...s.startedAt, [projectId]: 0 },
      queued: { ...s.queued, [projectId]: "" },
    }));
    
    return waitingText;
  },

  restore(projectId: string) {
    if (projectId === "") return;
    if (get().threads[projectId] !== undefined) return;
    const messages = loadThread(projectId);
    if (messages.length === 0) return;
    const maxId = messages.reduce((max, m) => Math.max(max, m.id), 0);
    if (maxId >= nextId) {
      nextId = maxId + 1;
    }
    const cleaned = withoutStaleChecks(messages);
    set((s) => ({
      threads: { ...s.threads, [projectId]: cleaned },
    }));
  },
}));

useReelChat.subscribe((state, prev) => {
  if (state.threads === prev.threads) return;
  const ids = new Set([...Object.keys(state.threads), ...Object.keys(prev.threads)]);
  for (const id of ids) {
    if (state.threads[id] !== prev.threads[id]) {
      saveThread(id, state.threads[id] ?? []);
    }
  }
});
