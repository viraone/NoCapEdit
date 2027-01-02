"use client";
import { useRef } from "react";
import { Search, X } from "lucide-react";

export function ProjectSearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      onChange("");
    }
  };

  const handleClear = () => {
    onChange("");
    inputRef.current?.focus();
  };

  return (
    <div className="relative w-full sm:w-72">
      <Search
        size={16}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-label-3"
        aria-hidden
      />
      <input
        ref={inputRef}
        type="text"
        inputMode="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Search projects"
        aria-label="Search projects by name"
        data-project-search
        autoComplete="off"
        spellCheck={false}
        className="min-h-[44px] w-full rounded-xl border border-sys-gray4 bg-sys-gray5 pl-9 pr-11 text-base text-white placeholder:text-label-3 focus:border-sys-blue focus:outline-none focus:ring-1 focus:ring-sys-blue/50 sm:text-sm"
      />
      {value !== "" && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          title="Clear search"
          data-clear-search
          className="absolute right-0 top-1/2 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center text-label-3 hover:text-white"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
