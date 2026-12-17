"use client";
import { playbookLine, usePlaybook } from "@/lib/coach/playbook";

/** One muted line under the Improve help: which playbook the coach follows (desktop app only; nothing on the website). */
export function PlaybookLine() {
  const state = usePlaybook();
  const line = playbookLine(state);
  if (!line) return null;
  const warn = state.status === "missing" || state.status === "partial";
  return (
    <p
      data-testid="playbook-line"
      title={state.problems.join("\n") || undefined}
      className={"mt-1.5 text-[13px] leading-normal " + (warn ? "text-[#f5c26b]" : "text-[#9fb6dc]")}
    >
      {line}
    </p>
  );
}
