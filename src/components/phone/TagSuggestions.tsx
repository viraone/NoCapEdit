"use client";

import { useEffect, useState } from "react";
import { handlesBridge, suggestions, withHandle, type HandleList } from "@/lib/phone/handleSuggest";

export function TagSuggestions({ text, onPick }: { text: string; onPick: (next: string) => void }) {
  const bridge = handlesBridge();
  const [list, setList] = useState<HandleList | null>(null);

  useEffect(() => {
    if (!bridge) return;
    let gone = false;
    bridge.list().then(
      (l) => {
        if (!gone) setList(l);
      },
      () => undefined,
    );
    return () => {
      gone = true;
    };
  }, [bridge]);

  if (!bridge || !list || !list.setUp) return null;

  const people = list.people;
  const shown = suggestions(people, text);

  return (
    <div data-tag-suggestions className="mt-2 flex w-0 min-w-full flex-col gap-1">
      {list.problem && <p className="text-xs text-white/60">{list.problem}</p>}
      {shown.map((p) => (
        <button
          type="button"
          key={p.handle}
          data-tag-suggestion={p.handle}
          onClick={() => onPick(withHandle(text, p.handle))}
          className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2 text-left text-[13px] text-white hover:bg-white/10"
        >
          <span className="min-w-0 truncate">{p.name}</span>
          <span className="shrink-0 text-white/50">@{p.handle}</span>
        </button>
      ))}
      {shown.length > 0 && <p className="text-[11px] text-white/40">From your open mic sign-ups. Handles are as people typed them, so check the name.</p>}
      {!list.problem && people.length === 0 && <p className="text-xs text-white/60">No handles in the open mic list yet.</p>}
    </div>
  );
}
