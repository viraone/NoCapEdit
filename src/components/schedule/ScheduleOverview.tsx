"use client";

import { useEffect, useState } from "react";
import { countdownText, nextUp, weekDays } from "@/lib/schedule/dashboard";
import { scheduleBridge, type ScheduledItem, type ScheduleReady } from "@/lib/schedule/scheduleBridge";

export function ScheduleOverview({ items }: { items: ScheduledItem[] }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const next = nextUp(items, now);
  const days = weekDays(items, now);
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);

  return (
    <div className="flex w-0 min-w-full flex-col gap-3">
      {next && (
        <div data-schedule-next className="rounded-2xl border border-white/10 bg-white/[0.035] p-3">
          <p className="text-[11px] uppercase tracking-wide text-white/40">Next up</p>
          <div className="mt-2 flex items-center gap-3">
            {next.thumb ? (
              <img src={next.thumb} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
            ) : (
              <div className="h-10 w-10 shrink-0 rounded-lg bg-white/10" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-white">{next.name}</p>
              <p className="text-[11px] text-white/50">
                {new Date(next.at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}
              </p>
            </div>
            <p className="shrink-0 text-lg font-semibold text-white">{countdownText(next.at, now)}</p>
          </div>
        </div>
      )}

      <div data-schedule-week className="rounded-2xl border border-white/10 bg-white/[0.035] p-3">
        <p className="text-[11px] uppercase tracking-wide text-white/40">Week</p>
        <div className="mt-2 grid grid-cols-7 gap-1">
          {days.map((d) => {
            const isToday = d.at === todayStart.getTime();
            const title = d.items
              .map((it) => `${new Date(it.at).toLocaleString([], { hour: "numeric", minute: "2-digit" })} ${it.name}`)
              .join("\n");
            const shown = d.items.slice(0, 3);
            const extra = d.items.length - shown.length;
            return (
              <div
                key={d.at}
                title={title}
                className={`flex flex-col items-center gap-1 rounded-lg px-1 py-1 ${
                  isToday ? "outline outline-1 outline-white/40" : ""
                }`}
              >
                <span className="text-[10px] text-white/50">{d.label}</span>
                <span className="text-[12px] text-white">{d.date}</span>
                <span className="flex h-2 items-center gap-[3px]">
                  {shown.map((it) => (
                    <span
                      key={it.id}
                      className={`h-1.5 w-1.5 rounded-full ${
                        it.status === "needsYou" || it.status === "missed" ? "bg-orange-400" : "bg-blue-400"
                      }`}
                    />
                  ))}
                  {extra > 0 && <span className="text-[9px] text-white/50">+{extra}</span>}
                </span>
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}

export function ScheduleReadyCard() {
  const [ready, setReady] = useState<ScheduleReady | null>(null);
  const [readyState, setReadyState] = useState<"idle" | "checking" | "failed">("checking");

  useEffect(() => {
    const api = scheduleBridge();
    if (!api) return;
    let alive = true;
    api.ready().then(
      (r) => {
        if (!alive) return;
        setReady(r);
        setReadyState("idle");
      },
      () => {
        if (!alive) return;
        setReadyState("failed");
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  const checkAgain = () => {
    const api = scheduleBridge();
    if (!api) return;
    setReadyState("checking");
    api.ready().then(
      (r) => {
        setReady(r);
        setReadyState("idle");
      },
      () => setReadyState("failed"),
    );
  };

  return (
    <div className="flex w-0 min-w-full flex-col gap-3">
      <div data-schedule-ready className="rounded-2xl border border-white/10 bg-white/[0.035] p-3">
        <p className="text-[11px] uppercase tracking-wide text-white/40">Ready check</p>
        {readyState === "checking" ? (
          <p className="mt-2 text-[13px] text-white/60">Checking…</p>
        ) : readyState === "failed" ? (
          <p className="mt-2 text-[13px] text-white/60">Could not check.</p>
        ) : ready ? (
          <div className="mt-2 flex flex-col gap-1">
            {[
              { label: "Emulator on", ok: ready.running },
              { label: "Instagram on the emulator", ok: ready.instagram },
              { label: "Mac plugged in", ok: ready.onPower },
            ].map((row) => (
              <div key={row.label} className="flex items-center gap-2 text-[13px] text-white">
                <span className={`h-2 w-2 shrink-0 rounded-full ${row.ok ? "bg-green-400" : "bg-red-400"}`} />
                <span className="min-w-0 truncate">{row.label}</span>
              </div>
            ))}
          </div>
        ) : null}
        <button
          type="button"
          onClick={checkAgain}
          disabled={readyState === "checking"}
          className="mt-2 rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10 disabled:opacity-50"
        >
          Check again
        </button>
        <p className="mt-2 text-[11px] text-white/40">
          Rehearse a Story to check that Instagram is signed in and every step works.
        </p>
      </div>
    </div>
  );
}
