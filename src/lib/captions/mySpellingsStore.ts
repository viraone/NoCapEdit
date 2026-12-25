// A small zustand store that holds the user's saved spellings in memory and writes every change to localStorage.

import { create } from "zustand";
import {
  EMPTY_SPELLINGS,
  readMySpellings,
  saveMySpellings,
  withSpelling,
  withoutSpelling,
} from "@/lib/captions/mySpellings";
import type { MySpellings } from "@/lib/captions/mySpellings";

interface MySpellingsState {
  value: MySpellings;
  loaded: boolean;
  load: () => void;
  add: (from: string, to: string) => string | null;
  remove: (from: string) => void;
  setClock: (on: boolean) => void;
}

export const useMySpellings = create<MySpellingsState>((set, get) => ({
  value: EMPTY_SPELLINGS,
  loaded: false,
  load() {
    if (!get().loaded) {
      set({ value: readMySpellings(), loaded: true });
    }
  },
  add(from, to) {
    get().load();
    const value = get().value;
    const r = withSpelling(value, from, to);
    if ("error" in r) {
      return r.error;
    }
    set({ value: r.value });
    saveMySpellings(r.value);
    return null;
  },
  remove(from) {
    get().load();
    const value = get().value;
    const next = withoutSpelling(value, from);
    set({ value: next });
    saveMySpellings(next);
  },
  setClock(on) {
    get().load();
    const value = get().value;
    const next = { list: value.list, clock: on };
    set({ value: next });
    saveMySpellings(next);
  },
}));
