"use client";

import { ruleName, type Broken, type RuleId } from "@/lib/coach/ruleCheck";

export function RuleWarning({ broken }: { broken: Broken[] }) {
  if (broken.length === 0) {
    return null;
  }

  const shorts = broken.map((b) => b.short).join(", ");
  const count = broken.length;
  const text =
    count === 1
      ? `⚠ Breaks 1 rule: ${shorts}`
      : `⚠ Breaks ${count} rules: ${shorts}`;

  return (
    <div
      data-testid="coach-rule-warning"
      className="text-[15px] text-amber-200"
    >
      {text}
    </div>
  );
}

export function RuleBox({
  broken,
  onProject,
  onFuture,
  onCancel,
}: {
  broken: Broken[];
  onProject: () => void;
  onFuture: () => void;
  onCancel: () => void;
}) {
  const count = broken.length;
  const title =
    count === 1
      ? "This piece breaks 1 rule"
      : `This piece breaks ${count} rules`;
  const hasLocked = broken.some((b) => b.locked);

  return (
    <div
      data-testid="coach-rule-box"
      onClick={(e) => e.stopPropagation()}
      className="bg-amber-500/10 border border-amber-500/40 rounded-lg p-4 flex flex-col gap-3"
    >
      <div className="text-[15px] font-medium text-amber-100">{title}</div>

      <ol className="flex flex-col gap-2 list-decimal list-inside">
        {broken.map((b, index) => (
          <li key={index} className="flex flex-col gap-1">
            <div className="text-[15px] text-amber-100">
              <span className="font-bold">
                {b.from === "yours"
                  ? "Your rule (playbook)"
                  : "The app's guide (not in your playbook)"}
              </span>
              {" — "}
              {"\u201c"}
              {b.rule}
              {"\u201d"}
            </div>
            <div className="text-[13px] text-amber-200/70">Here: {b.here}</div>
          </li>
        ))}
      </ol>

      {hasLocked && (
        <>
          <div className="text-[15px] text-amber-100">
            A price can never be allowed.
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="w-full px-3 py-1.5 rounded-md text-[15px] font-medium bg-white/10 text-amber-100 hover:bg-white/20 transition-colors"
          >
            Cancel
          </button>
        </>
      )}

      {!hasLocked && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onProject}
            className="w-full px-3 py-1.5 rounded-md text-[15px] font-medium bg-sys-blue text-white hover:bg-sys-blue/90 transition-colors"
          >
            I understand. Allow it for this project only, and don&apos;t teach the coach
          </button>
          <button
            type="button"
            onClick={onFuture}
            className="w-full px-3 py-1.5 rounded-md text-[15px] font-medium bg-sys-blue text-white hover:bg-sys-blue/90 transition-colors"
          >
            I understand. Allow it, and turn these rules off for future projects
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="w-full px-3 py-1.5 rounded-md text-[15px] font-medium bg-white/10 text-amber-100 hover:bg-white/20 transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

export function RulesOffList({
  off,
  onTurnOn,
}: {
  off: RuleId[];
  onTurnOn: (id: RuleId) => void;
}) {
  if (off.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="coach-rules-off"
      className="flex flex-col gap-2"
    >
      <div className="text-[13px] text-amber-200/70">
        Rules you turned off for every project
      </div>
      {off.map((id) => (
        <div
          key={id}
          className="flex items-center justify-between gap-2"
        >
          <div className="text-[15px] text-amber-100">{ruleName[id]}</div>
          <button
            type="button"
            onClick={() => onTurnOn(id)}
            className="px-3 py-1.5 rounded-md text-[15px] font-medium bg-white/10 text-amber-100 hover:bg-white/20 transition-colors"
          >
            Turn back on
          </button>
        </div>
      ))}
    </div>
  );
}
