"use client";

import { useSyncExternalStore } from "react";
import { loadStoryChoices, STORY_CHOICES_EVENT } from "@/lib/phone/storyChoices";
import { storyCardLines } from "@/lib/chat/storyCardLines";

function subscribe(onChange: () => void) {
  window.addEventListener(STORY_CHOICES_EVENT, onChange);
  return () => window.removeEventListener(STORY_CHOICES_EVENT, onChange);
}

export function StoryCardLines({ words, song }: { words: string | null; song: { title: string; artist: string } | null }) {
  const text = useSyncExternalStore(
    subscribe,
    () => storyCardLines(loadStoryChoices(), { words, song }).join("\n"),
    () => ""
  );

  if (text === "") return null;

  return (
    <ul className="mt-1 space-y-0.5 text-[11px] text-label-2" data-story-card-lines>
      {text.split("\n").map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}
