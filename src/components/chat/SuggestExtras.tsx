"use client";
import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";

function mmss(sec: number): string {
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function SuggestSummary(props: { intro: string; additions: number; hasWords: boolean; fixes: number }) {
  const { intro, additions, hasWords, fixes } = props;
  return (
    <div className="rounded-xl border border-sys-gray4 bg-sys-gray5 p-3">
      <p className="text-[10px] uppercase tracking-wide text-label-3">How to make it better</p>
      <p className="mt-1 text-[13px] text-label-1">{intro}</p>
      {(additions > 0 || hasWords || fixes > 0) && (
        <div className="mt-2 flex flex-wrap gap-1">
          {additions > 0 && (
            <span className="rounded-full bg-sys-gray4 px-2 py-0.5 text-[10px] text-label-2">
              {additions} clip{additions === 1 ? "" : "s"} to add
            </span>
          )}
          {hasWords && (
            <span className="rounded-full bg-sys-gray4 px-2 py-0.5 text-[10px] text-label-2">
              1 line of words for the first 3 seconds
            </span>
          )}
          {fixes > 0 && (
            <span className="rounded-full bg-sys-gray4 px-2 py-0.5 text-[10px] text-label-2">
              {fixes} caption fix{fixes === 1 ? "" : "es"}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function WordsCard(props: { text: string; why: string }) {
  const { text, why } = props;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <div data-testid="coach-suggest-words" className="rounded-xl border border-sys-gray4 bg-sys-gray5 p-3">
      <p className="text-[10px] uppercase tracking-wide text-label-3">Words on screen in the first 3 seconds</p>
      <div className="mt-2 rounded-lg bg-black/70 px-3 py-4 text-center text-[16px] font-extrabold uppercase tracking-wide text-white">
        {text}
      </div>
      <p className="mt-2 text-label-2">{why}</p>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            } catch {
              // ignore
            }
          }}
          className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
        >
          {copied ? "Copied ✓" : "Copy words"}
        </button>
        <span className="text-[11px] text-label-3">Then add it in the Text tool.</span>
      </div>
    </div>
  );
}

export function FixList(props: { fix: { at: number; from: string; to: string }[] }) {
  const { fix } = props;
  if (fix.length === 0) return null;
  return (
    <div data-testid="coach-suggest-fixes" className="rounded-xl border border-sys-gray4 bg-sys-gray5 p-3">
      <div className="flex items-center justify-between">
        <p className="text-[10px] uppercase tracking-wide text-label-3">Still to fix before you post</p>
        <span className="rounded-full bg-sys-gray4 px-2 py-0.5 text-[10px] text-label-2">{fix.length}</span>
      </div>
      {fix.map((f, i) => (
        <div key={i} className="mt-2 flex items-center gap-2">
          <span className="rounded bg-sys-gray4 px-1.5 py-0.5 text-[11px] font-mono text-label-1">{mmss(f.at)}</span>
          <span className="line-through text-red-400">“{f.from}”</span>
          <span>→</span>
          <span className="font-semibold text-emerald-400">“{f.to}”</span>
          <button
            type="button"
            onClick={() => useEditor.getState().seek(f.at)}
            className="ml-auto rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
          >
            Jump
          </button>
        </div>
      ))}
      <p className="mt-2 text-[11px] text-label-3">Jump takes the playhead to each spot so you can fix it in the Captions.</p>
    </div>
  );
}
