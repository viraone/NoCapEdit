"use client";

import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import type { CoachReply } from "@/lib/chat/chatBridge";
import { useReelChat } from "@/lib/chat/chatStore";
import { useEditor } from "@/store/editorStore";
import { videoPrint } from "@/lib/chat/planChanges";
import { canFixFromChat } from "@/lib/coach/fixDoable";
import { fixIsDone } from "@/lib/chat/fixDone";

interface HookFixesProps {
  ai: CoachReply;
  source: string;
}

export default function HookFixes({ ai, source }: HookFixesProps) {
  const [showFull, setShowFull] = useState(false);
  const askAbout = useReelChat((s) => s.askAbout);
  const project = useEditor((s) => s.project);
  const threads = useReelChat((s) => s.threads);
  const thread = project ? threads[project.id] ?? [] : [];
  const now = project ? videoPrint(project) : "";

  return (
    <div data-hook-ai className="rounded-xl border border-coach-line bg-coach-card p-3">
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-white">Fix these first</span>
        <span className="rounded-full bg-[#1c2c4d] text-[#8fb8ff] px-2.5 py-0.5 text-[11px]">{source}</span>
      </div>

      {ai.fixes.length === 0 ? (
        <p className="mt-2 text-[12px] text-coach-mute">Nothing to fix from the pictures.</p>
      ) : (
        ai.fixes.map((fix, i) => (
          <div key={i} className="mt-2 flex items-center gap-2.5 rounded-[10px] bg-coach-raise px-2.5 py-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1c2c4d] text-[#8fb8ff] text-[11px]">
              {i + 1}
            </span>
            <span className={`flex-1 text-[12px] text-white${canFixFromChat(fix) && fixIsDone(thread, fix, now) ? " opacity-60" : ""}`}>{fix}</span>
            {canFixFromChat(fix) ? (
              fixIsDone(thread, fix, now) ? (
                <span className="flex items-center gap-1 text-[12px] text-sys-green whitespace-nowrap">
                  <Check size={12} />
                  Done. Applied.
                </span>
              ) : (
                <button
                  data-hook-fix
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => askAbout(`Fix this in my video's opening: ${fix}`)}
                  className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-bg px-2.5 py-1.5 text-[12px] text-white whitespace-nowrap"
                >
                  <Sparkles size={12} />
                  Fix with AI
                </button>
              )
            ) : (
              <span className="text-[12px] text-coach-mute whitespace-nowrap">Do this by hand</span>
            )}
          </div>
        ))
      )}

      <button
        data-hook-full-toggle
        type="button"
        onClick={() => setShowFull((v) => !v)}
        className="mt-2 text-[12px] text-[#8fb8ff]"
      >
        {showFull ? "Hide the full take" : "Read the coach's full take"}
      </button>

      {showFull && (
        <>
          <p className="mt-2 text-[12px] text-coach-mute">{ai.sees}</p>
          <p className="mt-2 text-[12px] text-coach-mute">{ai.why}</p>
        </>
      )}
    </div>
  );
}
