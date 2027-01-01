"use client";

const SUGGESTIONS = [
  "Add subtitles",
  "Cut the pauses and filler words",
  "Write a post caption",
];

export function ChatEmptyState(props: { onPick: (text: string) => void }) {
  return (
    <div data-chat-empty className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
      <p className="w-full text-[12px] leading-snug text-label-2">
        Tell me what to change. Nothing changes until you press Apply.
      </p>
      {SUGGESTIONS.map((text) => (
        <button
          key={text}
          type="button"
          data-chat-suggest
          onClick={() => props.onPick(text)}
          className="min-h-[30px] rounded-lg border border-coach-edge bg-coach-raise px-2.5 py-1 text-left text-[12px] text-white hover:bg-[#3a3a3e]"
        >
          {text}
        </button>
      ))}
    </div>
  );
}
