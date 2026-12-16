"use client";

import { useMemo, useState } from "react";
import { Span } from "@/lib/coach/editPiece";
import { Choice } from "@/lib/coach/sectionChoices";

export type AddedChoice = { key: string; after: number; choice: Choice };

type ReelState = { sig: string; added: AddedChoice[]; order: string[] | null };

function safeGet(key: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

function loadEdits(k: string): Record<string, Span> {
  const raw = safeGet(k);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, Span>;
  } catch {
    return {};
  }
}

function loadReel(k: string, sig: string): ReelState {
  const raw = safeGet(k);
  if (!raw) return { sig, added: [], order: null };
  try {
    const parsed = JSON.parse(raw) as ReelState;
    if (parsed.sig !== sig) return { sig, added: [], order: null };
    return parsed;
  } catch {
    return { sig, added: [], order: null };
  }
}

export function useReelChoices(projectId: string, sig: string) {
  const editsKey = `reelflow.choiceEdits.${projectId}`;
  const reelKey = `reelflow.reel.${projectId}`;

  const [editsState, setEditsState] = useState<{ k: string; data: Record<string, Span> } | null>(null);
  const [reelState, setReelState] = useState<{ k: string; data: ReelState } | null>(null);

  const edits = useMemo(() => {
    return editsState?.k === editsKey ? editsState.data : loadEdits(editsKey);
  }, [editsState, editsKey]);

  const reel = useMemo(() => {
    return reelState?.k === reelKey ? reelState.data : loadReel(reelKey, sig);
  }, [reelState, reelKey, sig]);

  const setEdit = (key: string, span: Span) => {
    const next = { ...edits, [key]: span };
    safeSet(editsKey, JSON.stringify(next));
    setEditsState({ k: editsKey, data: next });
  };

  const toggle = (key: string, after: number, choice: Choice) => {
    const current = reel.added;
    const exists = current.some((a) => a.key === key);
    let nextAdded: AddedChoice[];
    if (exists) {
      nextAdded = current.filter((a) => a.key !== key);
    } else {
      nextAdded = [...current, { key, after, choice }];
    }
    const nextReel: ReelState = { sig, added: nextAdded, order: reel.order };
    safeSet(reelKey, JSON.stringify(nextReel));
    setReelState({ k: reelKey, data: nextReel });
  };

  const remove = (key: string) => {
    const nextAdded = reel.added.filter((a) => a.key !== key);
    const nextReel: ReelState = { sig, added: nextAdded, order: reel.order };
    safeSet(reelKey, JSON.stringify(nextReel));
    setReelState({ k: reelKey, data: nextReel });
  };

  const setOrder = (keys: string[] | null) => {
    const nextReel: ReelState = { sig, added: reel.added, order: keys };
    safeSet(reelKey, JSON.stringify(nextReel));
    setReelState({ k: reelKey, data: nextReel });
  };

  const clear = () => {
    const nextReel: ReelState = { sig, added: [], order: null };
    safeSet(reelKey, JSON.stringify(nextReel));
    setReelState({ k: reelKey, data: nextReel });
  };

  return {
    edits,
    setEdit,
    added: reel.added,
    toggle,
    remove,
    order: reel.order,
    setOrder,
    clear,
  };
}
