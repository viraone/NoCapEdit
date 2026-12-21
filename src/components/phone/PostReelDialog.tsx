"use client";

import { useChatPost, type ChatReel } from "@/lib/phone/chatPost";
import { usePhone } from "@/lib/phone/phoneStore";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Clapperboard, MapPin, MessageSquare, Music, Scissors, Send, Sparkles, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Input, textareaClass } from "@/components/ui/Field";
import { afterRun } from "@/lib/phone/afterRun";
import { parsePeople, phoneBridge, type ReelOptions, type ReelOutcome } from "@/lib/phone/phoneBridge";
import { tagNames, pictureFrom } from "@/lib/phone/postPicture";
import { peopleWith } from "@/lib/phone/rickshawPost";
import { loadReelChoices, saveReelChoices, typeableNote } from "@/lib/phone/reelChoices";
import { Card, DialogHeader, SwitchRow, dialogClass, goButtonClass, segment, segmentRow } from "./dialogParts";
import { PostPictureCard, type ChosenPicture } from "./PostPictureCard";
import { LineupButton } from "./LineupButton";
import RickshawButton from "./RickshawButton";
import { ALWAYS_TAGGED_TEXT, SHOW_PLACE, withAlwaysTagged } from "@/lib/phone/lineup";
import { CHANGED, type Still } from "@/lib/phone/projectStill";
import { projectMusicName, songFromFileName } from "@/lib/phone/projectSong";
import { SongSuggestions } from "@/components/schedule/SongSuggestions";
import { SilentPostWarning } from "./SilentPostWarning";
import { TagSuggestions } from "./TagSuggestions";
import { usePublishProgress } from "@/lib/coach/publishProgress";
import { sendCaption } from "@/lib/coach/sendCaption";
import { usePackage } from "@/lib/coach/packageStore";
import { useEditor } from "@/store/editorStore";

/** Seconds the final Instagram screen is shown before Share is tapped, with a button to cancel. */
const SHARE_COUNTDOWN = 6;

type Run = { cancelled: boolean; busy: boolean; mode: "post" | "reel" };

type Phase = { kind: "form" } | { kind: "running"; label: string } | { kind: "countdown"; left: number; outcome: ReelOutcome } | { kind: "done"; headline: string; outcome: ReelOutcome | null; ok: boolean };

/**
 * The Post / Reel window: what Instagram should be walked through on the phone, then Go.
 * `prepare` copies the video to the phone (once) and returns its gallery address.
 */
export function PostReelDialog({ open, onClose, prepare, onShowPhone, projectStill }: { open: boolean; onClose: () => void; prepare: (onLabel: (label: string) => void) => Promise<string>; onShowPhone?: () => void; projectStill?: () => Promise<Still> }) {
  const saved = useRef(loadReelChoices());
  const [keepFull, setKeepFull] = useState(saved.current.keepFull);
  const [next, setNext] = useState(saved.current.next);
  const [share, setShare] = useState(saved.current.share);
  const [overlay, setOverlay] = useState("");
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState(saved.current.location);
  const [peoplePost, setPeoplePost] = useState(ALWAYS_TAGGED_TEXT);
  const [peopleReel, setPeopleReel] = useState("");
  const [fromMusic] = useState(() => songFromFileName(projectMusicName(useEditor.getState().project)));
  const [song, setSong] = useState(fromMusic?.title ?? "");
  const [artist, setArtist] = useState(fromMusic?.artist ?? "");
  const [mode, setMode] = useState<"post" | "reel">("post");
  const people = mode === "post" ? peoplePost : peopleReel;
  const setPeople = mode === "post" ? setPeoplePost : setPeopleReel;
  const [picture, setPicture] = useState<ChosenPicture | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "form" });
  const [ai, setAi] = useState<{ available: boolean; busy: boolean; error: string | null; before: string | null }>({ available: false, busy: false, error: null, before: null });
  const runRef = useRef<Run | null>(null);
  const rickshawTags = useRef<string[]>([]);

  // Report an active Instagram run or countdown so project switching is refused while it runs.
  useEffect(() => {
    const label =
      phase.kind === "countdown"
        ? "An Instagram countdown to Share is running."
        : phase.kind === "running"
          ? "An Instagram run is in progress."
          : null;
    usePhone.getState().setInstagramRun(label);
    return () => {
      if (label) usePhone.getState().setInstagramRun(null);
    };
  }, [phase.kind]);

  // The window can be taken away mid-run (another tool opened, the project closed): the steps stop
  // then, and nothing is shared (the countdown's timer goes with the window).
  useEffect(
    () => () => {
      const run = runRef.current;
      if (!run?.busy) return;
      run.cancelled = true;
      void phoneBridge()?.cancel().catch(() => undefined);
    },
    [],
  );

  useEffect(() => {
    if (!open) return;
    let gone = false;
    void window.nocapDesktop?.caption
      ?.info()
      .then((i) => !gone && setAi((a) => ({ ...a, available: i.available })))
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (usePublishProgress.getState().reelWanted) setMode("reel");
    const project = useEditor.getState().project;
    const pkg = usePackage.getState();
    if (project && pkg.written && pkg.projectId === project.id) {
      const text = sendCaption({ caption: pkg.caption, hashtags: pkg.hashtags });
      if (text) setCaption((c) => (c.trim() ? c : text));
    }
  }, [open]);

  // The countdown before Share: the final screen is on the phone panel; Cancel leaves it there.
  useEffect(() => {
    if (phase.kind !== "countdown") return;
    if (phase.left > 0) {
      const t = setTimeout(() => setPhase((p) => (p.kind === "countdown" ? { ...p, left: p.left - 1 } : p)), 1000);
      return () => clearTimeout(t);
    }
    const outcome = phase.outcome;
    const api = phoneBridge();
    const run = runRef.current;
    if (!run) return;
    void (async () => {
      const show = (p: Phase) => {
        if (runRef.current === run) setPhase(p);
      };
      run.busy = true;
      try {
        if (run.mode === "post") {
          show({ kind: "running", label: "Sharing the post (Instagram can take a minute)" });
          const r = await api!.sharePost();
          show({ kind: "done", ok: r.shared, outcome, headline: r.shared ? "Shared. Instagram is uploading the post." : r.why || "Share was tapped, but Instagram was still on the New post screen 90 seconds later, so it may not have posted. Look at the phone panel before sharing again, or it could post twice." });
        } else {
          show({ kind: "running", label: "Sharing the reel (Instagram can take a minute)" });
          const r = await api!.share();
          show({ kind: "done", ok: r.shared, outcome, headline: r.shared ? "Shared. Instagram is uploading the reel." : r.why || "Share was tapped, but Instagram was still on the caption screen 90 seconds later, so it may not have posted. Look at the phone panel before sharing again, or it could post twice." });
        }
      } catch (e) {
        show({ kind: "done", ok: false, outcome, headline: e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Share could not be tapped. Finish in the phone panel." });
      } finally {
        run.busy = false;
      }
    })();
  }, [phase]);

  const polish = async () => {
    const api = window.nocapDesktop?.caption;
    if (!api || !caption.trim()) return;
    setAi((a) => ({ ...a, busy: true, error: null }));
    try {
      const better = await api.polish(caption);
      setAi((a) => ({ ...a, busy: false, before: caption }));
      setCaption(better);
    } catch (e) {
      setAi((a) => ({ ...a, busy: false, error: e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "The caption could not be polished." }));
    }
  };

  const go = async () => {
    if (mode === "post" && picture?.stillFits && !picture.stillFits()) {
      setPicture(null);
      setPhase({ kind: "done", ok: false, outcome: null, headline: CHANGED });
      return;
    }
    const api = phoneBridge();
    if (!api) return;
    if (mode === "post" && !picture) return;
    const run: Run = { cancelled: false, busy: true, mode };
    runRef.current = run;
    const show = (p: Phase) => {
      if (runRef.current === run) setPhase(p);
    };
    saveReelChoices({ keepFull, next, share, location });
    api.onStep((label) => {
      if (runRef.current === run) setPhase((p) => (p.kind === "running" ? { kind: "running", label } : p));
    });
    try {
      let outcome: ReelOutcome;
      if (mode === "post") {
        onShowPhone?.();
        show({ kind: "running", label: "Sending the picture to the phone" });
        const uri = await api.picture(picture!.data);
        if (run.cancelled) throw new Error("Stopped.");
        outcome = await api.post(uri, { caption: caption.trim(), location: location.trim(), people: tagNames(people), song: song.trim(), artist: artist.trim() });
      } else {
        const options: ReelOptions = { keepFull, next, overlay: overlay.trim(), caption: caption.trim(), location: location.trim(), people: parsePeople(people) };
        show({ kind: "running", label: "Sending the video to the phone" });
        const uri = await prepare((label) => show({ kind: "running", label }));
        if (run.cancelled) throw new Error("Stopped.");
        outcome = await api.reel(uri, options);
      }
      const after = afterRun(outcome, share, run.cancelled);
      if (after === "countdown") show({ kind: "countdown", left: SHARE_COUNTDOWN, outcome });
      else if (after === "ready") show({ kind: "done", ok: true, outcome, headline: mode === "post" ? "Ready on the New post screen. Tap Share in the phone panel when you want to post." : "Ready on the caption screen. Tap Share in the phone panel when you want to post." });
      else if (after === "held") show({ kind: "done", ok: false, outcome, headline: "Not shared, because something did not go through. Check it in the phone panel, and share it there if it looks right." });
      else if (after === "trim") show({ kind: "done", ok: true, outcome, headline: "Instagram's trim tools are open. Finish in the phone panel." });
      else if (after === "editor") show({ kind: "done", ok: true, outcome, headline: "Stopped on the Reel editor. Finish in the phone panel." });
      else if (after === "stopped") show({ kind: "done", ok: false, outcome, headline: "Stopped. Instagram is where it was left, in the phone panel." });
      else show({ kind: "done", ok: false, outcome, headline: outcome.error ?? "A step failed. Finish in the phone panel." });
    } catch (e) {
      show({ kind: "done", ok: false, outcome: null, headline: e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "The emulator did not answer." });
    } finally {
      run.busy = false;
      if (runRef.current === run && !run.cancelled) api.onStep(null);
    }
  };

  // A Reel asked for in the chat (the user pressed Apply on its card): switch to Reel, fill in the
  // caption and start the same run Go starts. It is taken once, so one Apply never runs twice; the
  // countdown, the checks and Stop work as always.
  const chatAsk = useRef<ChatReel | null>(null);
  const chatWant = useChatPost((s) => s.request);
  const [autoGo, setAutoGo] = useState(0);
  useEffect(() => {
    if (!open) return;
    chatAsk.current = useChatPost.getState().take("reel") ?? chatAsk.current;
    if (!chatAsk.current) return;
    const id = setTimeout(() => {
      const asked = chatAsk.current;
      chatAsk.current = null;
      // Never a second run on top of one that is going.
      if (!asked || runRef.current?.busy) return;
      // The card said "post", so this run goes through to Share after the countdown.
      setMode("reel");
      setNext(true);
      setShare(true);
      setOverlay("");
      setCaption(asked.caption);
      setAutoGo((n) => n + 1);
    }, 0);
    return () => clearTimeout(id);
  }, [open, chatWant]);
  useEffect(() => {
    if (!autoGo) return;
    const id = setTimeout(() => void go(), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGo]);

  const stop = () => {
    if (runRef.current) runRef.current.cancelled = true;
    void phoneBridge()?.cancel();
  };
  const close = () => {
    if (phase.kind === "running" || phase.kind === "countdown") stop();
    setPhase({ kind: "form" });
    onClose();
  };

  const captionNote = typeableNote(caption);
  const busy = phase.kind === "running" || phase.kind === "countdown";
  const songHalfFilled = mode === "post" && ((song.trim() === "") !== (artist.trim() === ""));

  const fillLineup = (text: string) => {
    setAi((a) => ({ ...a, before: caption || null }));
    setCaption(text);
    setPeople(withAlwaysTagged(people));
    if (!location.trim()) setLocation(SHOW_PLACE);
  };

  const fillRickshaw = (text: string, handles: string[]) => {
    setAi((a) => ({ ...a, before: caption || null }));
    setCaption(text);
    setPeople(peopleWith(people, handles, rickshawTags.current));
    rickshawTags.current = handles;
    if (!location.trim()) setLocation(SHOW_PLACE);
  };

  const takePicture = projectStill
    ? async () => {
        const still = await projectStill();
        const next = await pictureFrom(still.file, still.stillFits);
        setPicture(next);
        return next;
      }
    : null;

  if (!open) return null;
  // On the page itself, not inside the Export column, which would show through it and box it in.
  return createPortal(
    // A floating window with no backdrop, on the left: the phone panel on the right has to stay in view while this runs.
    <div
      role="dialog"
      aria-label="Post / Reel"
      style={{ background: "var(--color-sys-gray6)" }}
      className={dialogClass}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") close();
      }}
      data-reel-dialog
    >
      <DialogHeader icon={<Clapperboard size={20} />} title="Post / Reel" onClose={close} closeData={{ "data-reel-close": "" }} />
      <div className="min-h-0 overflow-y-auto p-3">
        <div className={segmentRow}>
          <button type="button" data-post-mode="post" aria-pressed={mode === "post"} className={segment(mode === "post")} disabled={busy} onClick={() => { setMode("post"); setPhase({ kind: "form" }); }}>
            Post
          </button>
          <button type="button" data-post-mode="reel" aria-pressed={mode === "reel"} className={segment(mode === "reel")} disabled={busy} onClick={() => { setMode("reel"); setPhase({ kind: "form" }); }}>
            Reel
          </button>
        </div>
        <fieldset disabled={busy} className="space-y-2.5 disabled:opacity-60">
          {mode === "post" && <PostPictureCard picture={picture} onChange={setPicture} projectStill={projectStill} />}
          {mode === "reel" && (
          <Card icon={<Scissors size={16} />} tone="bg-sys-blue/15 text-sys-blue">
            <SwitchRow data={{ "data-reel-check": "keepFull" }} checked={keepFull} onChange={setKeepFull} label="Keep the full clip" hint="Off: stop on the trim tools to cut it there." />
            <Field label="Text on the video" hint="Optional. Placed in the middle of the picture.">
              <Input value={overlay} onChange={(e) => setOverlay(e.target.value)} placeholder="Friday night open mic" maxLength={200} data-reel-overlay />
            </Field>
            <SwitchRow data={{ "data-reel-check": "next" }} checked={next} onChange={setNext} label="Tap Next" hint="Off: stop on the Reel editor." />
          </Card>
          )}
          <Card icon={<MessageSquare size={16} />} tone="bg-sys-pink/15 text-sys-pink">
            <Field
              label="Caption"
              hint={captionNote ?? undefined}
              right={
                ai.available ? (
                  <span className="flex items-center gap-1.5">
                    {ai.before !== null && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-label-2 hover:text-white normal-case"
                        onClick={() => {
                          setCaption(ai.before ?? "");
                          setAi((a) => ({ ...a, before: null }));
                        }}
                        data-reel-polish-undo
                      >
                        <Undo2 size={11} /> My notes
                      </button>
                    )}
                    <button type="button" className="inline-flex items-center gap-1 rounded-full bg-linear-to-r from-sys-purple to-sys-pink px-2.5 py-1 text-[11px] font-bold normal-case text-white transition enabled:hover:brightness-110 disabled:opacity-45" onClick={() => void polish()} disabled={ai.busy || !caption.trim()} data-reel-polish>
                      <Sparkles size={11} /> {ai.busy ? "Polishing" : "AI polish"}
                    </button>
                  </span>
                ) : undefined
              }
            >
              <textarea className={`${textareaClass} min-h-28 rounded-xl [field-sizing:content] max-h-96`} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Nov 28, open mic, 12 comics, packed room" maxLength={2200} data-reel-caption />
              {mode === "post" && <LineupButton onFill={fillLineup} />}
            </Field>
            {mode === "post" && <RickshawButton picture={picture} takePicture={takePicture} onFill={fillRickshaw} />}
            {ai.error && <p className="rf-read-note rf-error">{ai.error}</p>}
          </Card>
          {mode === "post" && (
            <Card icon={<Music size={16} />} tone="bg-sys-purple/15 text-sys-purple">
              <Field label="Song" hint="Optional. Added only when Instagram has exactly this song by this artist. If it cannot be added, the setup stops and nothing is shared.">
                <Input value={song} onChange={(e) => setSong(e.target.value)} placeholder="Song title" data-post-song />
              </Field>
              <Field label="Artist">
                <Input value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="Artist name" data-post-artist />
              </Field>
              <SongSuggestions artist={artist} song={song} onPick={(s) => { setSong(s.title); setArtist(s.artist); }} />
              {fromMusic && song === fromMusic.title && artist === fromMusic.artist && (
                <p className="rf-read-note" data-song-from-music>Filled from the project&apos;s music file. Check it, or clear both boxes for no music.</p>
              )}
              {songHalfFilled && <p className="rf-read-note rf-warn">Type both the song and the artist.</p>}
            </Card>
          )}
          <Card icon={<MapPin size={16} />} tone="bg-sys-green/15 text-sys-green">
            <Field label="Location" hint={mode === "post" ? "Optional. The place's name on Instagram, or its first words if only one place starts that way. If none or several fit, nothing is shared." : "Optional. The exact match, or else the first result."}>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Name of the venue" maxLength={80} data-reel-location />
            </Field>
            <Field label="Tag people" hint={mode === "post" ? "Optional. Up to 15 usernames with spaces between. Exact matches only: if one is not tagged, nothing is shared by itself." : "Optional. Usernames with spaces between. Exact matches only."}>
              <Input value={people} onChange={(e) => setPeople(e.target.value)} placeholder="@name @another" data-reel-people />
            </Field>
            <TagSuggestions text={people} onPick={setPeople} />
          </Card>
          <Card icon={<Send size={16} />} tone="bg-sys-orange/15 text-sys-orange">
            <SwitchRow data={{ "data-reel-check": "share" }} checked={share} onChange={setShare} label="Tap Share" hint={mode === "post" ? `Posts publicly to the feed. Facebook and Threads are switched off for this post. Waits ${SHARE_COUNTDOWN} seconds first so you can cancel. Off: stop on the New post screen.` : `Posts publicly, and to Threads and Facebook if "Also share on" is on. Waits ${SHARE_COUNTDOWN} seconds first so you can cancel. Off: stop on the caption screen.`} />
          </Card>
        </fieldset>
      </div>
      <div className="shrink-0 space-y-2.5 border-t border-white/10 bg-black/20 p-3">
        {mode === "post" && phase.kind !== "running" && phase.kind !== "done" && <SilentPostWarning song={song} artist={artist} />}

        {phase.kind === "running" && (
          <p className="rf-read-note animate-pulse" data-reel-status>
            {phase.label}…
          </p>
        )}
        {phase.kind === "countdown" && (
          <div className="space-y-2 rounded-2xl border border-sys-orange/40 bg-sys-orange/10 p-2.5" data-reel-countdown>
            <p className="rf-read-note">Everything is filled in. Check the phone panel{mode === "post" ? "" : <>, including &ldquo;Also share on&rdquo; further down</>}. Tapping Share in {phase.left} s.</p>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setPhase({ kind: "done", ok: true, outcome: phase.outcome, headline: runRef.current?.mode === "post" ? "Not shared. Instagram is on the New post screen; tap Share in the phone panel when you want to post." : "Not shared. Instagram is on the caption screen; tap Share in the phone panel when you want to post." })}
              data-reel-countdown-cancel
            >
              Cancel, do not share
            </Button>
            {/* Under Cancel and scrolling on their own, so a long list never pushes Cancel off a small window. */}
            {phase.outcome.notes.length > 0 && (
              <div className="max-h-20 space-y-1 overflow-y-auto">
              {phase.outcome.notes.map((n) => (
                <p key={n} className="rf-read-note [overflow-wrap:anywhere]">
                  {n}
                </p>
              ))}
              </div>
            )}
          </div>
        )}
        {phase.kind === "done" && (
          <div className={`space-y-1 rounded-2xl border p-2.5 max-h-40 overflow-y-auto ${phase.ok ? "border-sys-green/40 bg-sys-green/10" : "border-sys-red/40 bg-sys-red/10"}`} data-reel-result>
            <p className={`rf-read-note ${phase.ok ? "rf-ok" : "rf-error"}`}>{phase.headline}</p>
            {phase.outcome?.problems?.map((p) => (
              <p key={p} className="rf-read-note rf-warn [overflow-wrap:anywhere]">
                {p}
              </p>
            ))}
            {phase.outcome?.notes.map((n) => (
              <p key={n} className="rf-read-note [overflow-wrap:anywhere]">
                {n}
              </p>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          {phase.kind === "running" ? (
            <Button variant="outline" size="md" onClick={stop} data-reel-stop className="rounded-full px-5">
              Stop
            </Button>
          ) : (
            <Button variant="ghost" size="md" onClick={close} className="rounded-full px-5">
              Close
            </Button>
          )}
          <button type="button" onClick={() => void go()} disabled={busy || (mode === "post" && !picture) || songHalfFilled} data-reel-go className={goButtonClass}>
            <Send size={15} /> {phase.kind === "done" ? "Go again" : "Go"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
