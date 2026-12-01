"use client";

import { SwitchRow } from "@/components/phone/dialogParts";

export function NightlyRow({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.035] p-3" data-schedule-nightly>
      <SwitchRow
        data={{}}
        checked={on}
        onChange={onChange}
        label="Rehearse the night before"
        hint={
          on
            ? "At 8 PM, tomorrow's Stories are tried on the phone without Share. You are told only if one fails. Posts are not tried at night yet."
            : "Off. Use Rehearse on a Story to try it yourself."
        }
      />
    </div>
  );
}
