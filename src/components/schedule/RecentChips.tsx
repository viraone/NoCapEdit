"use client";

export function RecentChips({
  name,
  items,
  onPick,
}: {
  name: string;
  items: string[];
  onPick: (index: number) => void;
}) {
  if (!items || items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item, index) => (
        <button
          key={`${name}-${index}`}
          type="button"
          data-recent={name}
          onClick={() => onPick(index)}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
        >
          {item}
        </button>
      ))}
    </div>
  );
}
