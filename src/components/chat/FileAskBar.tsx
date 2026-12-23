"use client";
import { useFileAsk } from "@/lib/chat/fileAsk";

export function FileAskBar() {
  const pending = useFileAsk((s) => s.pending);
  if (!pending) {
    return null;
  }

  return (
    <div data-file-ask className="mb-2 space-y-2 rounded-lg border border-[#ffd60a]/50 bg-[#ffd60a]/10 px-3 py-2">
      <p className="text-[12px] text-[#ffd60a]">
        Waiting for you: {pending.label}.
        The rest of the plan is done; this step needs a file from you.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-file-ask-choose
          onClick={() => pending.choose()}
          className="min-h-11 rounded bg-[#ffd60a] px-3 py-1 text-[12px] font-semibold text-black hover:bg-[#ffd60a]/90"
        >
          Choose file
        </button>
        <button
          type="button"
          data-file-ask-skip
          onClick={() => pending.skip()}
          className="min-h-11 rounded bg-sys-gray4 px-3 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
        >
          Skip this step
        </button>
      </div>
    </div>
  );
}
