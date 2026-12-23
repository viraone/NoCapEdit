import { create } from "zustand";

export interface FileAsk {
  label: string;
  choose: () => void;
  skip: () => void;
}

export const useFileAsk = create<{ pending: FileAsk | null }>(() => ({
  pending: null,
}));

export function canOpenFileWindow(
  nav?: { userActivation?: { isActive: boolean } } | null
): boolean {
  const n =
    nav === undefined
      ? (globalThis as { navigator?: { userActivation?: { isActive: boolean } } })
          .navigator
      : nav;
  if (!n || !n.userActivation) {
    return true;
  }
  return n.userActivation.isActive;
}

export function openWhenAllowed(opts: {
  label: string;
  open: () => void;
  giveUp: () => void;
  signal?: AbortSignal;
  nav?: { userActivation?: { isActive: boolean } } | null;
}): () => void {
  let ended = false;
  let opened = false;
  let giveUpCalled = false;
  let ask: FileAsk | null = null;
  let onAbort: (() => void) | null = null;

  const callGiveUp = () => {
    if (giveUpCalled) {
      return;
    }
    giveUpCalled = true;
    opts.giveUp();
  };

  const clearPending = () => {
    const state = useFileAsk.getState();
    if (ask && state.pending === ask) {
      useFileAsk.setState({ pending: null });
    }
  };

  const removeAbort = () => {
    if (opts.signal && onAbort) {
      opts.signal.removeEventListener("abort", onAbort);
      onAbort = null;
    }
  };

  if (opts.signal && opts.signal.aborted) {
    callGiveUp();
    return () => {};
  }

  if (canOpenFileWindow(opts.nav)) {
    opts.open();
  } else {
    const current = useFileAsk.getState().pending;
    if (current) {
      current.skip();
    }
    ask = {
      label: opts.label,
      choose: () => {
        if (ended || opened) {
          return;
        }
        opened = true;
        clearPending();
        opts.open();
      },
      skip: () => {
        if (ended || opened) {
          return;
        }
        ended = true;
        clearPending();
        removeAbort();
        callGiveUp();
      },
    };
    useFileAsk.setState({ pending: ask });
  }

  if (opts.signal) {
    onAbort = () => {
      if (ended) {
        return;
      }
      ended = true;
      clearPending();
      callGiveUp();
    };
    opts.signal.addEventListener("abort", onAbort);
  }

  return () => {
    if (ended) {
      return;
    }
    ended = true;
    clearPending();
    removeAbort();
  };
}
