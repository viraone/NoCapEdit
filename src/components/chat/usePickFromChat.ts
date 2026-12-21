"use client";

import { useEffect } from "react";
import { useEditor } from "@/store/editorStore";
import { usePickAsk } from "@/lib/coach/pickAsk";
import { openingFromChat } from "@/lib/coach/openingFromChat";
import { sentencesOf, type RuleLine } from "@/lib/coach/openingRule";
import type { BestPart } from "@/lib/chat/chatBridge";

export function usePickFromChat(o: {
  projectId: string | undefined;
  lines: RuleLine[];
  pick: BestPart | null;
  openingIndex: number;
  videoChanged: boolean;
  applyPieces: (current: BestPart, next: BestPart["pieces"], opts: { pair: boolean; cleanStart?: number }) => void;
}): void {
  const { projectId, lines, pick, openingIndex, videoChanged, applyPieces } = o;
  const ask = usePickAsk((s) => s.ask);

  // effect 1: what the coach heard, as whole sentences (it hears chunks of about a second), for the chat to search
  useEffect(() => {
    if (!projectId) return;
    usePickAsk.getState().setLines(projectId, sentencesOf(lines).map((l) => ({ start: l.start, end: l.end, text: l.words })));
  }, [projectId, lines]);

  // effect 2: a request from the chat, taken once
  useEffect(() => {
    if (!ask || !projectId || ask.projectId !== projectId) return;
    const taken = usePickAsk.getState().take(projectId);
    if (!taken) return;
    const step = openingFromChat(taken, pick, openingIndex, videoChanged);
    if (step.ok && pick) applyPieces(pick, step.pieces, { pair: false, cleanStart: step.cleanStart });
    useEditor.getState().setNotice(step.notice);
  }, [ask, projectId, pick, openingIndex, videoChanged, applyPieces]);
}
