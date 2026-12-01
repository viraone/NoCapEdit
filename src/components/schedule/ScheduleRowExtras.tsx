"use client";

import { useState } from "react";
import { scheduleBridge, type ScheduledItem } from "@/lib/schedule/scheduleBridge";
import { templateFrom } from "@/lib/schedule/dashboard";

const REHEARSE_STATUSES: ScheduledItem["status"][] = ["scheduled", "needsYou", "missed"];
const DUPLICATE_STATUSES: ScheduledItem["status"][] = ["scheduled", "needsYou", "missed"];
const OUT_OF_DATE_STATUSES: ScheduledItem["status"][] = ["scheduled", "needsYou", "missed"];

export function ScheduleRowExtras(props: {
  item: ScheduledItem;
  rehearsing: string | null;
  step: string;
  busy: boolean;
  outOfDate: boolean;
  swapWarning: string | null;
  onDuplicate: () => void;
  onUseAgain: () => void;
  onSwapVideo: () => void;
}) {
  const { item, rehearsing, step, busy, outOfDate, swapWarning, onDuplicate, onUseAgain, onSwapVideo } = props;

  const [confirmSwap, setConfirmSwap] = useState(false);
  const [rehearseWhy, setRehearseWhy] = useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [templateMsg, setTemplateMsg] = useState<string | null>(null);

  const api = scheduleBridge();

  const isPost = item.kind === "post";
  const showRehearse = REHEARSE_STATUSES.includes(item.status);
  const showDuplicate = !isPost && DUPLICATE_STATUSES.includes(item.status);
  const showPostAgain = !isPost && item.status === "shared";
  const showOutOfDate = !isPost && outOfDate && OUT_OF_DATE_STATUSES.includes(item.status);
  const isRehearsing = rehearsing === item.id;

  const startRehearse = async () => {
    if (!api) return;
    setRehearseWhy(null);
    const res = await api.rehearse(item.id).catch(() => ({ ok: false as const, why: "Could not reach the app." }));
    if (res && res.ok === false) setRehearseWhy(res.why);
  };

  const stopRehearse = () => {
    if (!api) return;
    api.stop().catch(() => undefined);
  };

  const openTemplate = () => {
    setTemplateName(item.name);
    setTemplateMsg(null);
    setSavingTemplate(true);
  };

  const saveTemplate = async () => {
    if (!api) return;
    const trimmed = templateName.trim();
    if (!trimmed) return;
    const id = "t" + Math.random().toString(36).slice(2, 10);
    const res = await api
      .saveTemplate(templateFrom(item, trimmed, id))
      .catch(() => ({ ok: false as const, why: "Could not reach the app." }));
    if (res && res.ok === false) setTemplateMsg(res.why);
    else setTemplateMsg("Saved. See Weekly templates.");
  };

  const confirmSwapClick = () => {
    setConfirmSwap(true);
  };

  const cancelSwapClick = () => {
    setConfirmSwap(false);
  };

  const yesSwapClick = () => {
    setConfirmSwap(false);
    onSwapVideo();
  };

  return (
    <div className="mt-2 flex flex-col gap-2">
      {!isPost && item.repeat && item.status !== "shared" && (
        <p className="text-[11px] text-white/50">
          Repeats weekly: after it is shared, next week&apos;s copy waits for your OK.
        </p>
      )}

      {showOutOfDate && (
        <div className="flex flex-col gap-2">
          <p className="rf-read-note rf-warn text-[11px]" data-schedule-outofdate>
            You edited the project after scheduling. This Story still has the old video.
          </p>
          {confirmSwap ? (
            <div className="flex flex-col gap-2">
              {swapWarning && (
                <p className="rf-read-note rf-warn" data-schedule-swap-warning>
                  {swapWarning}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-white/70">Replace the scheduled video with the project as it is now?</span>
                <button
                  type="button"
                  onClick={yesSwapClick}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={cancelSwapClick}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
                >
                  No
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={confirmSwapClick}
              className="self-start rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
            >
              Use the new video
            </button>
          )}
        </div>
      )}

      {item.rehearsal && (
        <div className="flex flex-col gap-1" data-schedule-rehearsal>
          <p className={`text-[11px] ${item.rehearsal.ok ? "text-green-400" : "text-orange-400"}`}>
            {item.rehearsal.ok ? "Rehearsal passed" : "Rehearsal found a problem"}
          </p>
          <p className="text-[11px] text-white/50">
            {new Date(item.rehearsal.at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}
          </p>
          {item.rehearsal.notes.map((note, i) => (
            <p key={i} className="text-[11px] text-white/40">
              {note}
            </p>
          ))}
          {item.rehearsal.ok && !isPost && (
            <p className="text-[11px] text-white/40">
              Mentions and the Highlight happen after sharing, so they were not rehearsed.
            </p>
          )}
        </div>
      )}

      {isRehearsing ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="animate-pulse text-[12px] text-white/80">{`${step || "Rehearsing"}…`}</p>
          <button
            type="button"
            onClick={stopRehearse}
            className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
          >
            Stop
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {showRehearse && (
            <button
              type="button"
              data-schedule-action="rehearse"
              disabled={busy || rehearsing !== null}
              onClick={startRehearse}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10 disabled:opacity-50"
            >
              Rehearse
            </button>
          )}
          {showDuplicate && (
            <button
              type="button"
              data-schedule-action="duplicate"
              onClick={onDuplicate}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
            >
              Duplicate
            </button>
          )}
          {showPostAgain && (
            <button
              type="button"
              data-schedule-action="useAgain"
              onClick={onUseAgain}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
            >
              Post again
            </button>
          )}
          {!isPost && (
            <button
              type="button"
              data-schedule-action="template"
              onClick={openTemplate}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
            >
              Save as template
            </button>
          )}
        </div>
      )}

      {rehearseWhy && <p className="text-[11px] text-orange-400">{rehearseWhy}</p>}

      {savingTemplate && (
        <div className="flex flex-col gap-2">
          <input
            type="text"
            value={templateName}
            maxLength={60}
            onChange={(e) => setTemplateName(e.target.value)}
            className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[12px] text-white"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!templateName.trim()}
              onClick={saveTemplate}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10 disabled:opacity-50"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setSavingTemplate(false);
                setTemplateMsg(null);
              }}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
            >
              Cancel
            </button>
          </div>
          {templateMsg && <p className="text-[11px] text-white/60">{templateMsg}</p>}
        </div>
      )}
    </div>
  );
}
