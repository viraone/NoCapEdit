"use client";

import { useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useRuleGuard } from "./useRuleGuard";
import { brokenRules, type Broken } from "@/lib/coach/ruleCheck";
import { RuleBox } from "./RuleWarning";

export function RuleGate({
  part,
  words,
  start,
  end,
  judged,
  overlay,
  className,
  hideWarning = false,
  children,
}: {
  part: string;
  words: string;
  start: number;
  end: number;
  judged?: { start: number; end: number }[];
  overlay?: boolean;
  className?: string;
  hideWarning?: boolean;
  children: (guard: (run: () => void) => void, broken: Broken[]) => React.ReactNode;
}) {
  const projectId = useEditor((s) => s.project?.id);
  const rules = useRuleGuard(projectId);
  const [open, setOpen] = useState(false);
  // Stored as { run } because a bare function given to a state setter is called, not stored.
  const [pending, setPending] = useState<{ run: () => void } | null>(null);

  const broken = brokenRules(
    { words, seconds: end - start, label: part, start, end },
    rules.off,
    judged
  );

  function guard(run: () => void) {
    if (broken.length === 0) {
      run();
    } else {
      setPending({ run });
      setOpen((o) => !o);
    }
  }

  const shorts = broken.map((b) => b.short).join(", ");
  const count = broken.length;
  const warningText =
    count === 1
      ? `⚠ Breaks 1 rule: ${shorts}`
      : `⚠ Breaks ${count} rules: ${shorts}`;

  return (
    <div className={className || "flex flex-col gap-1"}>
      {!hideWarning && broken.length > 0 && (
        <div data-testid="coach-choice-warning" className="text-[15px] text-amber-200">
          {warningText}
        </div>
      )}
      {children(guard, broken)}
      {open && overlay && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-full max-w-md rounded-[10px] bg-neutral-900">
            <RuleBox
              broken={broken}
              use={true}
              onProject={() => {
                rules.allow(broken.map((b) => b.id));
                setOpen(false);
                pending?.run();
              }}
              onFuture={() => {
                rules.future(broken.map((b) => b.id));
                setOpen(false);
                pending?.run();
              }}
              onCancel={() => setOpen(false)}
            />
          </div>
        </div>
      )}
      {open && !overlay && (
        <RuleBox
          broken={broken}
          use={true}
          onProject={() => {
            rules.allow(broken.map((b) => b.id));
            setOpen(false);
            pending?.run();
          }}
          onFuture={() => {
            rules.future(broken.map((b) => b.id));
            setOpen(false);
            pending?.run();
          }}
          onCancel={() => setOpen(false)}
        />
      )}
    </div>
  );
}
