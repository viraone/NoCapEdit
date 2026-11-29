"use client";
import { TITLE_STYLES } from "@/lib/recap/titleStyles";

export function LookPicker({ value, onPick, attr }: { value: string; onPick: (id: string) => void; attr: "data-recap-title-style" | "data-recap-end-style" }) {
  return (
    <>
      <p className="text-[15px] font-semibold text-white">Look of the words</p>
      <div className="grid grid-cols-2 gap-2">
        {TITLE_STYLES.map((style) => (
          <button
            key={style.id}
            type="button"
            {...{ [attr]: style.id }}
            aria-pressed={value === style.id}
            onClick={() => onPick(style.id)}
            style={{ color: style.color, background: style.background ?? "transparent", fontFamily: `var(--font-${style.fontFamily}), ${style.fontFamily}, sans-serif` }}
            className={`h-[48px] rounded-[10px] border-2 px-2 text-[18px] font-bold ${value === style.id ? "border-white ring-2 ring-white" : "border-transparent opacity-70"}`}
          >
            {value === style.id ? "✓ " : ""}{style.name}
          </button>
        ))}
      </div>
    </>
  );
}
