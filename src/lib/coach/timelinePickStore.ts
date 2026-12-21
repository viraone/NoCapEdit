import { create } from "zustand";
import type { MissingPartKey, MissingTag, TimelineBand } from "@/lib/coach/timelineBands";
import type { Span } from "@/lib/coach/editPiece";

export interface TimelinePickSession {
  projectId: string;
  snapshot: string;
  bands: TimelineBand[];
  spans: Span[];
  missing: MissingTag[];
  videoSeconds: number;
  gaps: { start: number; end: number }[];
  onDragSpans: (next: Span[], index: number) => void;
  canUndo?: boolean;
  onUndo?: () => void;
}

export function isSessionCurrent(
  session: TimelinePickSession | null,
  projectId: string | undefined,
  currentSnapshot: string
): boolean {
  return (
    !!session &&
    !!projectId &&
    session.projectId === projectId &&
    session.snapshot !== "" &&
    session.snapshot === currentSnapshot
  );
}

export const useTimelinePick = create<{
  session: TimelinePickSession | null;
  openPieceIndex: number | null;
  openMissingPart: MissingPartKey | null;
  setSession: (session: TimelinePickSession | null) => void;
  clear: (projectId?: string) => void;
  openPiece: (pieceIndex: number | null) => void;
  openMissing: (part: MissingPartKey | null) => void;
  closePopup: () => void;
}>((set, get) => ({
  session: null,
  openPieceIndex: null,
  openMissingPart: null,
  setSession: (session) => {
    const state = get();
    if (session === null) {
      set({ session, openPieceIndex: null, openMissingPart: null });
      return;
    }
    const patch: Partial<{
      session: TimelinePickSession | null;
      openPieceIndex: number | null;
      openMissingPart: MissingPartKey | null;
    }> = { session };
    if (
      state.openPieceIndex !== null &&
      !session.bands.some((b) => b.pieceIndex === state.openPieceIndex)
    ) {
      patch.openPieceIndex = null;
    }
    if (
      state.openMissingPart !== null &&
      !session.missing.some((m) => m.part === state.openMissingPart)
    ) {
      patch.openMissingPart = null;
    }
    set(patch);
  },
  clear: (projectId) => {
    const state = get();
    if (projectId !== undefined && state.session?.projectId !== projectId) {
      return;
    }
    set({ session: null, openPieceIndex: null, openMissingPart: null });
  },
  openPiece: (pieceIndex) => {
    set({ openPieceIndex: pieceIndex, openMissingPart: null });
  },
  openMissing: (part) => {
    set({ openMissingPart: part, openPieceIndex: null });
  },
  closePopup: () => {
    set({ openPieceIndex: null, openMissingPart: null });
  },
}));
