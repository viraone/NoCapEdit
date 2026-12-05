"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { CalendarClock, CheckCircle2, ChevronRight, Clapperboard, FolderOpen, PlusCircle, Send, Share } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { PanelHeader } from "@/components/ui/Panel";
import { CalmPanel, CalmGroup, calmPrimary, calmSecondary } from "@/components/ui/Calm";
import { emulatorIsOff } from "@/lib/phone/emulatorStart";
import { opensAsVideo } from "@/lib/phone/playable";
import { phoneBridge, sendToPhone, type PhoneInfo, type StorySlot } from "@/lib/phone/phoneBridge";
import { findStoryTitle, storyTitle } from "@/lib/phone/storyTitle";
import { useStoryReturn } from "@/lib/phone/storyReturn";
import { projectDuration } from "@/lib/models/timeline";
import { usePhone, type FinishedExport } from "@/lib/phone/phoneStore";
import { formatBytes } from "@/lib/utils/time";
import { useEditor } from "@/store/editorStore";
import { useAiStyle } from "@/lib/phone/aiStyle";
import { exportFits } from "@/lib/phone/exportFits";
import { bakedMusicName } from "@/lib/phone/bakedMusic";
import { exportForPhone } from "@/lib/phone/exportForPhone";
import { takeStill } from "@/lib/phone/projectStill";
import { scheduleBridge } from "@/lib/schedule/scheduleBridge";
import { useScheduleWindow } from "@/lib/schedule/scheduleStore";
import { friendlyExportError } from "@/lib/export/friendlyError";
import { EmulatorStart } from "./EmulatorStart";
import { PostReelDialog } from "./PostReelDialog";
import { StoryDialog } from "./StoryDialog";

const clean = (e: unknown, fallback: string) => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : fallback);

type Action = "reel" | "story" | "send";

/** One thing to do with the video: a tile with an icon, a name and a line saying what happens. */
function ActionCard({ icon, title, text, ...props }: { icon: ReactNode; title: string; text: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="group flex w-full items-center gap-3 rounded-[10px] border border-white/25 px-3 py-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 enabled:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
      {...props}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center text-white">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-white">{title}</span>
        <span className="rf-read-face mt-0.5 block text-[13px] leading-snug text-white/60">{text}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 text-white/40" />
    </button>
  );
}

/**
 * The Instagram tool (desktop app only): hand a finished export to the Android emulator and open
 * Instagram on it. It opens by itself when an export finishes. With no export yet, or to post
 * something else, a video file can be picked instead.
 */
export function InstagramPanel() {
  const done = usePhone((s) => s.lastExport);
  const round = usePhone((s) => s.exportRound);
  // A new export starts the panel afresh: no leftover status, no file picked for the one before.
  return <Body key={round} done={done} />;
}

function Body({ done }: { done: FinishedExport | null }) {
  const setPhoneOpen = usePhone((s) => s.setOpen);
  const setTool = useEditor((s) => s.setTool);
  const project = useEditor((s) => s.project);
  const music = useEditor((s) => s.project?.music ?? null);
  const [info, setInfo] = useState<PhoneInfo | null>(null);
  const [round, setRound] = useState(0);
  const [status, setStatus] = useState<{ text: string; kind: "busy" | "ok" | "error" } | null>(null);
  const [reelOpen, setReelOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  /** A file the user picked, or an export read back from disk. A picked file wins over the export. */
  const [picked, setPicked] = useState<{ video: Blob; name: string; chosen: boolean; of?: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const phoneRound = usePhone((s) => s.phoneRound);
  const [making, setMaking] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [posting, setPosting] = useState<{ video: Blob; name: string; fromProject: boolean; project: ReturnType<typeof useEditor.getState>["project"] } | null>(null);

  useEffect(() => {
    const api = phoneBridge();
    if (!api) return;
    let gone = false;
    void api
      .info()
      .then((i) => !gone && setInfo(i))
      .catch(() => !gone && setInfo({ available: false, reason: "The emulator did not answer." }));
    return () => {
      gone = true;
    };
  }, [round, phoneRound]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Opened again, so the Text tool's "Back to Instagram" button has done its job.
  useEffect(() => {
    useStoryReturn.getState().leave();
  }, []);

  // Scheduled Stories must not open over a Story or Post window: it would cover the countdown's Cancel.
  useEffect(() => {
    if (!reelOpen && !storyOpen) return;
    useScheduleWindow.getState().setHeld(true);
    return () => useScheduleWindow.getState().setHeld(false);
  }, [reelOpen, storyOpen]);

  if (!phoneBridge()) {
    return (
      <>
        <PanelHeader title="Instagram" description="Posting from the editor works in the NoCap Edit desktop app." />
      </>
    );
  }

  const current = done && exportFits(done, project) ? done : null;
  const source = picked?.chosen ? picked.video : (current?.video ?? (current && picked?.of === current.at ? picked.video : null));
  const name = picked?.chosen ? picked.name : (current?.fileName ?? "video.mp4");
  const busy = status?.kind === "busy";
  const ready = !!info?.available;

  /** Copies the video to the phone unless it is there already; returns its gallery address. */
  const ensureSent = async (from: Blob, fileName: string, onLabel: (label: string) => void) => {
    const already = usePhone.getState().sent;
    if (already?.video === from) return already.uri;
    const api = phoneBridge();
    if (!api) throw new Error("The phone connection is not available.");
    if (!(await opensAsVideo(from))) throw new Error(`${fileName} does not open as a video, so it was not sent to the phone. Pick another file.`);
    onLabel("Sending the video to the phone");
    const { uri } = await sendToPhone(api, from, fileName);
    usePhone.getState().setSent({ video: from, uri });
    return uri;
  };

  /** "Style it" in the Story window: the words become an editor title, selected in the Text tool. */
  const styleText = (text: string, slot: StorySlot, ai: boolean) => {
    const editor = useEditor.getState();
    if (!editor.project) return;
    let title = findStoryTitle(editor.project.overlays, text);
    if (!title) {
      const made = storyTitle(text, slot, projectDuration(editor.project.clips));
      editor.update((p) => void p.overlays.push(made));
      title = made;
    }
    editor.select({ kind: "overlay", id: title.id });
    useStoryReturn.getState().arrive(editor.project.id);
    editor.setTool("text");
    if (ai && posting) void useAiStyle.getState().start({ overlayId: title.id, words: text, slot, video: posting.video });
  };

  const act = async (what: Action) => {
    let from = source;
    let fromName = name;
    const fromProject = !picked?.chosen;
    if (!from && current?.loadVideo) {
      try {
        from = await current.loadVideo();
        fromName = current.fileName;
        setPicked({ video: from, name: current.fileName, chosen: false, of: current.at });
      } catch {
        from = null;
      }
    }
    if (!from) {
      if (usePhone.getState().rendering) {
        setStatus({ text: "A video is already being made in the Export panel. Wait for it to finish.", kind: "error" });
        return;
      }
      const controller = new AbortController();
      abortRef.current = controller;
      usePhone.getState().setRendering(true);
      setMaking(0);
      setStatus({ text: "Making the video", kind: "busy" });
      try {
        const made = await exportForPhone((p) => setMaking(Math.round(p.progress * 100)), controller.signal);
        if (controller.signal.aborted) {
          setStatus(null);
          return;
        }
        usePhone.getState().setOwnExport(made);
        if (!exportFits(made, useEditor.getState().project)) {
          setStatus({ text: "The project changed while the video was being made. Press the button again.", kind: "error" });
          return;
        }
        from = made.video;
        fromName = made.fileName;
      } catch (e) {
        setStatus(controller.signal.aborted ? null : { text: friendlyExportError(e), kind: "error" });
        return;
      } finally {
        usePhone.getState().setRendering(false);
        abortRef.current = null;
        setMaking(null);
      }
    }
    if (!from) return;
    const video = from;
    if (what === "reel" || what === "story") {
      if (useScheduleWindow.getState().open) {
        setStatus({ text: "Close Scheduled Stories, then press the button again.", kind: "error" });
        return;
      }
      setStatus(null);
      setPosting({ video, name: fromName, fromProject, project: fromProject ? useEditor.getState().project : null });
      if (what === "reel") setReelOpen(true);
      else setStoryOpen(true);
      return;
    }
    setStatus({ text: "Sending the video to the phone", kind: "busy" });
    try {
      await ensureSent(video, fromName, () => undefined);
      setStatus({ text: `Sent. ${fromName} is the newest video in the phone's gallery.`, kind: "ok" });
    } catch (e) {
      setStatus({ text: clean(e, "The emulator did not answer."), kind: "error" });
    }
  };

  return (
    <>
      <div className="rf-skin">
      <PanelHeader title="Instagram" description="Post it from the phone on the right." />
      <CalmPanel bar={
        <>
        {status && (
          <div className="flex items-center gap-2">
            <p className={`rf-read-note ${status.kind === "ok" ? "rf-ok" : status.kind === "error" ? "rf-error" : ""}`} data-instagram-status>
              {making !== null ? `${status.text}… ${making}%` : status.text}
              {status.kind === "busy" && making === null ? "…" : ""}
            </p>
            {making !== null && (
              <Button variant="outline" size="xs" onClick={() => abortRef.current?.abort()} data-instagram-stop-export>Stop</Button>
            )}
          </div>
        )}
        <button type="button" className={calmPrimary} disabled={!ready || !info?.instagram || busy} onClick={() => void act("reel")} title="A picture post or a Reel: caption, location, tags." data-instagram-reel><Clapperboard size={18} /> Post / Reel</button>
        </>
      }>
        {info && emulatorIsOff(info) && (
          <EmulatorStart
            info={info}
            onCheck={() => setRound((r) => r + 1)}
            onStart={() => setPhoneOpen(true)}
          />
        )}
        {picked?.chosen ? (
          <div className="flex items-center gap-3 border-b border-white/10 py-3" data-instagram-video>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sys-blue"><FolderOpen size={17} /></span>
            <span className="min-w-0">
              <span className="rf-read-face block truncate text-[13.5px] font-semibold text-white" title={picked.name}>{picked.name}</span>
              <span className="rf-read-face block text-[12px] text-white/60">Your file · {formatBytes(picked.video.size)}</span>
            </span>
          </div>
        ) : current ? (
          <div className="flex items-center gap-3 border-b border-white/10 py-3" data-instagram-video>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sys-green"><CheckCircle2 size={18} /></span>
            <span className="min-w-0">
              <span className="rf-read-face block truncate text-[13.5px] font-semibold text-white" title={current.fileName}>{current.fileName}</span>
              <span className="rf-read-face block text-[12px] text-sys-green">Exported · {formatBytes(current.bytes)} · {current.inApp ? "kept in the app" : current.streamed ? "saved where you chose" : "saved to Downloads"}</span>
              {current.savedTo && (
                <span className="rf-read-face block text-[12px] text-white/60" data-instagram-saved>
                  Saved in {current.savedTo} as {current.fileName}
                </span>
              )}
            </span>
          </div>
        ) : (
          <p className="rf-read-note border-b border-white/10 py-3" data-instagram-video>
            {done && done.project.id === project?.id
              ? "The project changed since the last video was made, so a new one is made when you press a button below."
              : "The buttons below use this project: the video is made first. Or pick a different video file below."}
          </p>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="video/mp4,video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            e.target.value = "";
            if (!file) return;
            setPicked({ video: file, name: file.name, chosen: true });
            setStatus(null);
          }}
        />

        <div className="flex flex-col gap-2">
          <ActionCard icon={<PlusCircle size={20} />} title="Story" text="Link, text, Highlight." disabled={!ready || !info?.instagram || busy} onClick={() => void act("story")} data-instagram-story />
          {scheduleBridge() && (
            <>
              <ActionCard icon={<CalendarClock size={19} />} title="Schedule a Story" text="This project or a file, posted at the time you set." onClick={() => useScheduleWindow.getState().show()} data-instagram-schedule />
              <ActionCard icon={<CalendarClock size={19} />} title="Schedule a Post" text="A flyer picture, posted to your feed at the time you set." onClick={() => useScheduleWindow.getState().show("post")} data-instagram-schedule-post />
            </>
          )}
          <ActionCard icon={<Send size={19} />} title="Send to phone" text="Copy to the gallery." disabled={!ready || busy} onClick={() => void act("send")} data-instagram-send />
        </div>

        {info && !info.available && !emulatorIsOff(info) && (
          <p className="rf-read-note rf-warn" data-instagram-missing>
            {info.reason ?? "Start the Android emulator first."}{" "}
            <button type="button" className="underline hover:text-white" onClick={() => setRound((r) => r + 1)}>
              Check again
            </button>
          </p>
        )}
        {info?.available && !info.instagram && <p className="rf-read-note">Instagram is not installed on the emulator, so only Send to phone works.</p>}
        <CalmGroup>
          <div className="flex flex-col gap-2">
            <button type="button" className={calmSecondary} disabled={busy} onClick={() => fileRef.current?.click()} data-instagram-pick>
              <FolderOpen size={13} /> Another video
            </button>
            {picked?.chosen && current && (
              <button type="button" className={calmSecondary} disabled={busy} onClick={() => setPicked(null)} data-instagram-unpick>
                Back to the export
              </button>
            )}
            <button type="button" className={calmSecondary} onClick={() => setTool("export")} data-instagram-to-export>
              <Share size={13} /> Export again
            </button>
          </div>
        </CalmGroup>
      </CalmPanel>
      </div>

      {posting && (
        <PostReelDialog
          open={reelOpen}
          onClose={() => setReelOpen(false)}
          prepare={async (onLabel) => {
            if (posting.fromProject && !exportFits(usePhone.getState().lastExport ?? null, useEditor.getState().project)) throw new Error("The project changed since this window opened. Close it and press the button again.");
            setPhoneOpen(true);
            return ensureSent(posting.video, posting.name, onLabel);
          }}
          onShowPhone={() => setPhoneOpen(true)}
          projectStill={posting.project ? () => takeStill(posting.video, posting.project!) : undefined}
        />
      )}
      {posting && (
        <StoryDialog
          video={posting.video}
          open={storyOpen}
          onClose={() => setStoryOpen(false)}
          onStyle={posting.fromProject ? styleText : undefined}
          bakedMusic={bakedMusicName({ music }, posting.fromProject)}
          prepare={async (onLabel) => {
            if (posting.fromProject && !exportFits(usePhone.getState().lastExport ?? null, useEditor.getState().project)) throw new Error("The project changed since this window opened. Close it and press the button again.");
            setPhoneOpen(true);
            return ensureSent(posting.video, posting.name, onLabel);
          }}
        />
      )}
    </>
  );
}
