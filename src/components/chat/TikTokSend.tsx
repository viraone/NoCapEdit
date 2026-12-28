"use client";

import { useState } from "react";
import { useEditor } from "@/store/editorStore";
import { usePackage } from "@/lib/coach/packageStore";
import { tiktokText } from "@/lib/coach/sendCaption";
import { phoneBridge, sendToPhone } from "@/lib/phone/phoneBridge";
import { usePhone } from "@/lib/phone/phoneStore";
import { exportFits } from "@/lib/phone/exportFits";
import { exportForPhone } from "@/lib/phone/exportForPhone";
import { whileBusy } from "@/lib/utils/busy";
import { friendlyExportError } from "@/lib/export/friendlyError";

const STEPS = ["Copy the caption", "Make the video", "Send it to the phone", "Open TikTok"];

const clean = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : fallback;

type Status = { text: string; kind: "busy" | "ok" | "error" } | null;

/**
 * The Send step's button in the TikTok coach (desktop app only): hand the open project's finished
 * export to the Android emulator and open TikTok on it. The caption is copied to the clipboard
 * first so the user can paste it there; nothing is posted by itself.
 */
export function TikTokSend({ onWrite }: { onWrite?: () => void }) {
  const project = useEditor((s) => s.project);
  const done = usePhone((s) => s.lastExport);
  const written = usePackage((s) => s.written);
  const packageProjectId = usePackage((s) => s.projectId);
  const caption = usePackage((s) => s.caption);
  const hashtags = usePackage((s) => s.hashtags);
  const voice = usePackage((s) => s.voice);
  const [status, setStatus] = useState<Status>(null);
  const [making, setMaking] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState(0);
  const [copied, setCopied] = useState(false);
  const [hasCaption, setHasCaption] = useState(false);
  const [showWarning, setShowWarning] = useState(false);

  if (!project) return null;

  const wordsOk = written && packageProjectId === project.id;
  const busy = running;
  const text = wordsOk ? tiktokText({ caption, hashtags, voice }) : "";
  const hasDescription = !!text;

  const run = async () => {
    if (running) return;
    setRunning(true);
    setPhase(1);
    setCopied(false);
    setHasCaption(false);

    // a. Copy the caption first, before any await; a failure never stops the send.
    let copied = false;
    let hasCaption = false;
    if (wordsOk && text) {
      hasCaption = true;
      setHasCaption(true);
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
        setCopied(true);
      } catch {
        copied = false;
      }
    }

    try {
      await whileBusy(async () => {
        const api = phoneBridge();
        if (!api) throw new Error("The phone connection is not available.");

        // b. Get the video exactly as InstagramPanel does for the open project.
        setPhase(2);
        const current = done && exportFits(done, project) ? done : null;
        let video: Blob | null = current?.video ?? null;
        let fileName = current?.fileName ?? "video.mp4";
        if (!video && current?.loadVideo) {
          video = await current.loadVideo();
        }
        if (!video) {
          if (usePhone.getState().rendering) {
            throw new Error("A video is already being made in the Export panel. Wait for it to finish.");
          }
          usePhone.getState().setRendering(true);
          setMaking(0);
          setStatus({ text: "Making the video", kind: "busy" });
          try {
            const made = await exportForPhone((p) => setMaking(Math.round(p.progress * 100)), new AbortController().signal);
            usePhone.getState().setOwnExport(made);
            video = made.video;
            fileName = made.fileName;
          } finally {
            usePhone.getState().setRendering(false);
            setMaking(null);
          }
        }
        if (!video) throw new Error("The video could not be made.");
        const from = video;

        // c. Push it to the phone.
        setPhase(3);
        setStatus({ text: "Sending to the phone", kind: "busy" });
        setProgress(0);
        const { uri } = await sendToPhone(api, from, fileName, (p) => setProgress(Math.round(p * 100)));
        usePhone.getState().setSent({ video: from, uri });

        // d. Stop if the open project is no longer the one the video was made from.
        if (!exportFits(usePhone.getState().lastExport, useEditor.getState().project)) {
          throw new Error("The video changed while it was being made. Press the button again.");
        }

        // e. Open TikTok and show the phone panel.
        setPhase(4);
        setStatus({ text: text ? "Opening TikTok and typing your caption" : "Opening TikTok", kind: "busy" });
        setMaking(null);
        const res = await api.tiktok(uri, text);
        usePhone.getState().setOpen(true);
        setPhase(5);

        // Status line after success.
        if (!hasCaption) {
          if (res && res.problems.length > 0) {
            setStatus({ text: res.problems.join(" "), kind: "error" });
          } else {
            setStatus({ text: "TikTok is open on the Post screen. Add your caption there, then tap Post yourself.", kind: "ok" });
          }
        } else if (res && res.problems.length === 0) {
          setStatus({ text: "Your caption is typed in TikTok. Check it, then tap Post yourself.", kind: "ok" });
        } else if (res) {
          setStatus({ text: res.problems.join(" ") + (copied ? " Your caption is also copied." : ""), kind: "error" });
        } else if (copied) {
          setStatus({ text: "TikTok is open on the virtual phone. Paste your caption there, then tap Post yourself.", kind: "ok" });
        } else {
          setStatus({ text: "TikTok is open on the virtual phone. The caption was not copied: copy it from Post words.", kind: "ok" });
        }
      });
    } catch (e) {
      setStatus({ text: clean(e, friendlyExportError(e)), kind: "error" });
    } finally {
      setRunning(false);
      setMaking(null);
      setPhase((p) => (p === 5 ? 5 : 0));
    }
  };

  const label = running
    ? making !== null
      ? `${status?.text ?? "Working"}… ${making}%`
      : status?.text === "Sending to the phone"
        ? `${status.text}… ${progress}%`
        : `${status?.text ?? "Working"}…`
    : "Export and open TikTok";

  return (
    <div data-tiktok-send className="space-y-1.5">
      <button
        type="button"
        data-tiktok-go
        disabled={busy}
        className="w-full rounded-xl bg-white px-4 py-3.5 text-[16px] font-medium text-black disabled:opacity-50"
        onClick={() => {
          if (!hasDescription) {
            setShowWarning(true);
            return;
          }
          void run();
        }}
      >
        {label}
      </button>
      {showWarning && !hasDescription && (
        <div data-tiktok-nocaption className="rounded-xl border border-coach-line p-3 text-[14px] text-white">
          <p>No description yet. TikTok will open with an empty box.</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              data-tiktok-write
              className="min-h-11 flex-1 rounded-xl bg-white px-4 py-2 text-[14px] font-medium text-black"
              onClick={() => {
                setShowWarning(false);
                onWrite?.();
              }}
            >
              Write one
            </button>
            <button
              type="button"
              data-tiktok-anyway
              className="min-h-11 flex-1 rounded-xl border border-coach-line px-4 py-2 text-[14px] font-medium text-white"
              onClick={() => {
                setShowWarning(false);
                void run();
              }}
            >
              Send without it
            </button>
          </div>
        </div>
      )}
      {phase > 0 && (
        <ol data-tiktok-steps className="space-y-1.5">
          {STEPS.map((step, i) => {
            const n = i + 1;
            const isCaptionStep = n === 1;
            const done = isCaptionStep ? (phase > n && copied) : phase > n;
            const active = phase === n;
            const displayStep = isCaptionStep && phase > n && !hasCaption ? "No caption to copy" : step;
            return (
              <li key={step} data-tiktok-step={n} className={"flex items-center gap-3 text-[14px] " + (done ? "text-sys-green" : active ? "text-white" : "text-coach-mute")}>
                <span className={"flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[13px] font-medium " + (done ? "bg-sys-green/20 text-sys-green" : active ? "bg-white text-black" : "bg-white/10 text-coach-mute")}>
                  {done ? "✓" : n}
                </span>
                <span>{displayStep}{active && n === 2 && making !== null ? ` · ${making}%` : ""}{active && n === 3 ? ` · ${progress}%` : ""}</span>
              </li>
            );
          })}
        </ol>
      )}
      {status && (
        <p
          data-tiktok-status
          className={`text-[14px] leading-relaxed ${status.kind === "error" ? "text-sys-red" : status.kind === "ok" ? "text-coach-good" : "text-coach-mute"}`}
        >
          {status.text}
        </p>
      )}
    </div>
  );
}
