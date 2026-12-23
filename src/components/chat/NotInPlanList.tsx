"use client";
import type { MissedState } from "@/lib/chat/missedCheck";

export function NotInPlanList({ missed }: { missed?: MissedState }) {
  if (!missed) return null;

  if (missed.state === "checking") {
    return (
      <p data-chat-not-in-plan-checking className="text-[11px] text-label-3">
        Checking what this plan leaves out…
      </p>
    );
  }

  if (missed.state === "failed") {
    return (
      <p data-chat-not-in-plan-failed className="text-[11px] text-label-3">
        Could not check what this plan leaves out.
      </p>
    );
  }

  if (missed.items.length === 0) {
    return (
      <p data-chat-not-in-plan className="text-[11px] text-label-3">
        Checked: nothing you asked for looks left out.
      </p>
    );
  }

  return (
    <div data-chat-not-in-plan className="space-y-0.5">
      <p className="text-[11px] font-semibold text-[#ffd60a]">Not in this plan:</p>
      {missed.items.map((item, i) => (
        <p key={i} data-chat-not-in-plan-item className="text-[11px] text-label-1">
          • <span className="font-medium">{item.asked}</span> — {item.why}
        </p>
      ))}
    </div>
  );
}
