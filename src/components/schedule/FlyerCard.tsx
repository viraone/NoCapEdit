"use client";

import { useEffect, useRef, useState } from "react";
import { showAt, weekdayNote, suggestTimes, suggestWords, type Flyer } from "@/lib/schedule/flyer";
import type { ScheduleBridge } from "@/lib/schedule/scheduleBridge";

export function FlyerCard({
  api,
  id,
  flyer,
  onFlyer,
  onTime,
  onWords,
}: {
  api: Pick<ScheduleBridge, "flyerReady" | "readFlyer">;
  id: string;
  flyer: Flyer | null;
  onFlyer: (flyer: Flyer) => void;
  onTime: (at: number) => void;
  onWords: (words: string) => void;
}) {
  const [ready, setReady] = useState(false);
  const [reading, setReading] = useState(false);
  const [why, setWhy] = useState("");
  const [now] = useState(() => Date.now());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    api.flyerReady().then(
      (ok) => {
        if (alive.current) setReady(ok);
      },
      () => {
        if (alive.current) setReady(false);
      },
    );
    return () => {
      alive.current = false;
    };
  }, [api]);

  if (!ready) return null;

  const read = () => {
    setReading(true);
    setWhy("");
    api.readFlyer(id).then(
      (res) => {
        if (!alive.current) return;
        setReading(false);
        if (res.ok) onFlyer(res.flyer);
        else setWhy(res.why);
      },
      () => {
        if (!alive.current) return;
        setReading(false);
        setWhy("The app did not answer.");
      },
    );
  };

  const at = flyer ? showAt(flyer, now) : null;
  const note = flyer ? weekdayNote(flyer, now) : "";
  const times = flyer && at !== null ? suggestTimes(at, now) : [];
  const words = flyer ? suggestWords(flyer, now) : [];
  const passed = at !== null && at <= now;
  const found = flyer ? [flyer.title, flyer.venue].filter((s) => s.trim()).join(" · ") : "";
  const showText =
    at !== null
      ? new Date(at).toLocaleString(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
          ...(flyer && flyer.time ? { hour: "numeric", minute: "2-digit" } : {}),
        })
      : null;

  return (
    <div data-flyer-card className="rounded-2xl border border-white/10 bg-white/[0.035] p-3">
      <p className="text-[13px] font-semibold text-white">Flyer</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          data-flyer-read
          onClick={read}
          disabled={reading}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10 disabled:opacity-50"
        >
          {reading ? "Reading the flyer…" : flyer ? "Read it again" : "Read the flyer"}
        </button>
      </div>
      <p className="mt-1 text-[11px] text-white/40">
        Sends this picture to DeepSeek, only when you press the button.
      </p>
      {why && (
        <p data-flyer-why className="mt-1 text-[11px] text-white/40">
          {why}
        </p>
      )}
      {flyer && (
        <div data-flyer-result className="mt-2">
          {found && <p className="text-[11px] text-white/40">{found}</p>}
          <p className="mt-1 text-[11px] text-white/40">
            {showText !== null ? `Show: ${showText}` : "No date found on this flyer."}
          </p>
          {note && <p className="mt-1 text-[11px] text-sys-orange">{note}</p>}
          {passed && <p className="mt-1 text-[11px] text-sys-orange">That date has passed.</p>}
          {times.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {times.map((t) => (
                <button
                  key={t.at}
                  type="button"
                  data-flyer-time
                  onClick={() => onTime(t.at)}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
                >
                  Post: {t.label}
                </button>
              ))}
            </div>
          )}
          {words.length > 0 && (
            <>
              <div className="mt-2 flex flex-wrap gap-2">
                {words.map((w) => (
                  <button
                    key={w}
                    type="button"
                    data-flyer-words
                    onClick={() => onWords(w)}
                    className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
                  >
                    Words: {w}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-white/40">
                Use TONIGHT only if it posts on the show day.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
