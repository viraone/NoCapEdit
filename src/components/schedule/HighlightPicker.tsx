"use client";

import { useEffect, useRef, useState } from "react";
import type { ScheduleBridge } from "@/lib/schedule/scheduleBridge";

const KEY = "nocap.schedule.highlights";

interface SavedHighlights {
  at: number;
  names: { name: string; count: number }[];
}

function readSaved(): SavedHighlights | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as { at?: unknown; names?: unknown };
    if (typeof obj.at !== "number" || !Array.isArray(obj.names)) return null;
    const names = obj.names.filter(
      (n): n is { name: string; count: number } =>
        !!n && typeof n === "object" &&
        typeof (n as { name?: unknown }).name === "string" &&
        typeof (n as { count?: unknown }).count === "number",
    );
    return { at: obj.at, names };
  } catch {
    return null;
  }
}

function writeSaved(list: SavedHighlights) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function sameName(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function HighlightPicker({
  api,
  value,
  onPick,
}: {
  api: Pick<ScheduleBridge, "highlights">;
  value: string;
  onPick: (name: string) => void;
}) {
  const [saved, setSaved] = useState<SavedHighlights | null>(() => readSaved());
  const [reading, setReading] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const mounted = useRef(true);
  const savedRef = useRef<SavedHighlights | null>(saved);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const read = async () => {
    setReading(true);
    setWhy(null);
    try {
      const res = await api.highlights();
      if (res.ok) {
        const list: SavedHighlights = { at: Date.now(), names: res.names };
        savedRef.current = list;
        writeSaved(list);
        if (mounted.current) {
          setSaved(list);
          setWhy(null);
        }
      } else {
        if (mounted.current) setWhy(res.why);
      }
    } catch {
      if (mounted.current) setWhy("The app did not answer.");
    } finally {
      if (mounted.current) setReading(false);
    }
  };

  const names = saved?.names ?? [];
  const hasList = names.length > 0;
  const dup = names.find((n) => n.count > 1 && sameName(n.name, value));
  const hasDup = names.some((n) => n.count > 1);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-highlight-read
          onClick={read}
          disabled={reading}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10 disabled:opacity-50"
        >
          {hasList ? "Read again" : "Pick from my Highlights"}
        </button>
      </div>

      {reading && (
        <p className="mt-1 text-[11px] text-white/40">
          Reading your Highlights… this takes about half a minute. Leave the phone alone.
        </p>
      )}

      {why && (
        <p className="mt-1 text-[11px] text-white/40" data-highlight-why>
          {why}
        </p>
      )}

      {hasList && !reading && (
        <>
          <div className="mt-2 flex flex-wrap gap-2">
            {names.map((n) => {
              const selected = sameName(n.name, value);
              const multi = n.count > 1;
              return (
                <button
                  key={n.name}
                  type="button"
                  data-highlight-name
                  disabled={multi}
                  onClick={() => {
                    if (!multi) onPick(n.name);
                  }}
                  className={
                    "rounded-lg border px-3 py-1.5 text-[12px] " +
                    (multi
                      ? "border-white/10 text-white/30"
                      : selected
                        ? "border-white/30 bg-white/10 text-white"
                        : "border-white/10 text-white hover:bg-white/10")
                  }
                >
                  {multi ? `${n.name} ×${n.count}` : n.name}
                </button>
              );
            })}
          </div>

          {hasDup && (
            <p className="mt-1 text-[11px] text-white/40">
              Greyed names belong to more than one Highlight, so the app cannot tell which to add to.
              Rename them on Instagram, then Read again.
            </p>
          )}

          {dup && (
            <p className="mt-1 text-[11px] text-sys-orange">
              {dup.count} Highlights are called “{dup.name}”, so the Story will not be added to any of them.
            </p>
          )}

          <p className="mt-1 text-[11px] text-white/40">
            Read{" "}
            {new Date(saved!.at).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "numeric",
            })}
          </p>
        </>
      )}

      {saved && !hasList && !reading && !why && (
        <p className="mt-1 text-[11px] text-white/40">No Highlights were found on your profile.</p>
      )}
    </div>
  );
}
