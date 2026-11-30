"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, Film, PlusCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { StorySlot } from "@/lib/phone/phoneBridge";
import { scheduleBridge, uploadForSchedule, type ScheduleDraft, type ScheduleOptions, type ScheduleResult, type ScheduleState, type ScheduleTemplate, type ScheduledItem, type ScheduleWanted } from "@/lib/schedule/scheduleBridge";
import { projectVideo } from "@/lib/schedule/projectVideo";
import { bakedMusicName, shouldWarnBakedMusic } from "@/lib/phone/bakedMusic";
import { useEditor } from "@/store/editorStore";
import { DEFAULT_LINK_URL, DEFAULT_MENTIONS, fromLocalInput, mentionList, nextHour, statusLabel, summaryLines, toLocalInput, whenText } from "@/lib/schedule/scheduleForm";
import { useScheduleWindow } from "@/lib/schedule/scheduleStore";
import { DialogHeader, SwitchRow, dialogClass, goButtonClass } from "@/components/phone/dialogParts";
import { ScheduleOverview, ScheduleReadyCard } from "./ScheduleOverview";
import { ScheduleRowExtras } from "./ScheduleRowExtras";
import { projectStamp, sections, templateSlot } from "@/lib/schedule/dashboard";
import { ScheduleTemplates } from "./ScheduleTemplates";
import { ScheduleFormScreen } from "./ScheduleFormScreen";
import { LinkCheck } from "./LinkCheck";
import { readRecent, remember, saveRecent } from "@/lib/schedule/recent";
import { addCopies, extraTimes } from "@/lib/schedule/extraTimes";
import { Thumb, clean, smallAction, statusPill } from "./ScheduleParts";
import { NightlyRow } from "./NightlyRow";
import { ResultsRow } from "./ResultsRow";
import { bestTime, resultsLine } from "@/lib/schedule/results";
import type { Flyer } from "@/lib/schedule/flyer";
import { FlyerWarning } from "./FlyerWarning";

type Screen = "list" | "form" | "review";

/** The wanted time if it is still to come, else the next full hour. (Outside the component: it reads the clock.) */
const timeText = (at: number) => toLocalInput(at > Date.now() ? at : nextHour(Date.now()));

interface Pending {
  wanted: ScheduleWanted;
  draft: ScheduleDraft | null;
  changing: ScheduledItem | null;
  /** Further times the same Story is posted. */
  extra: number[];
}

type Confirm = { kind: "postNow" | "remove"; id: string };

/**
 * The Schedule window (desktop app only): Stories waiting to be posted by the app, and the form
 * for a new one. The host passes the queue and reloads it when it changes; the window never keeps
 * a queue of its own.
 */
export function ScheduleDialog({ state, onRefresh }: { state: ScheduleState | null; onRefresh?: () => void }) {
  const hide = useScheduleWindow((s) => s.hide);
  const [screen, setScreen] = useState<Screen>("list");
  const [draft, setDraft] = useState<ScheduleDraft | null>(null);
  const [changing, setChanging] = useState<ScheduledItem | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reuse, setReuse] = useState<{ label: string; wanted: ScheduleWanted } | null>(null);
  /** A clock for Today / Tomorrow, refreshed every 20 seconds; 0 until the first tick. */
  const [now, setNow] = useState(0);
  const [flyer, setFlyer] = useState<Flyer | null>(null);

  const projectOpen = useEditor((s) => !!s.project && s.project.clips.length > 0);
  const canUseProject = projectOpen && typeof window !== "undefined" && window.location.pathname.startsWith("/editor");
  const openProject = useEditor((s) => s.project);
  const projectRef = useMemo(() => (openProject ? { id: openProject.id, stamp: projectStamp(openProject) } : null), [openProject]);
  const [making, setMaking] = useState(0);
  const [bakedSong, setBakedSong] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const heldId = changing?.id ?? (confirm?.kind === "remove" ? confirm.id : null);
  useEffect(() => {
    if (!heldId) return;
    return () => {
      void scheduleBridge()?.release(heldId).catch(() => undefined);
    };
  }, [heldId]);

  const [atText, setAtText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [linkAt, setLinkAt] = useState<StorySlot>("bottom");
  const [overlay, setOverlay] = useState("");
  const [overlayAt, setOverlayAt] = useState<StorySlot>("top");
  const [musicTitle, setMusicTitle] = useState("");
  const [musicArtist, setMusicArtist] = useState("");
  const [mute, setMute] = useState(false);
  const [audience, setAudience] = useState<"story" | "close">("story");
  const [highlight, setHighlight] = useState("");
  const [mentionText, setMentionText] = useState("");
  const [repeat, setRepeat] = useState(false);
  const [extraAt, setExtraAt] = useState<string[]>([]);

  /** The picked file that has not been scheduled yet, so leaving the form can throw it away. */
  const draftRef = useRef<ScheduleDraft | null>(null);
  const draftProjectRef = useRef<{ id: string; stamp: number } | null>(null);
  /** The app is taking the draft right now; it must not be thrown away under it. */
  const inFlightRef = useRef(false);

  useEffect(
    () => () => {
      const gone = draftRef.current;
      if (!gone || inFlightRef.current) return;
      draftRef.current = null;
      void scheduleBridge()?.discard(gone.draftId).catch(() => undefined);
    },
    [],
  );

  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const wantsSong = musicTitle.trim() !== "" && musicArtist.trim() !== "";
  const halfSong = (musicTitle.trim() !== "") !== (musicArtist.trim() !== "");
  const source = draft?.source ?? changing?.source ?? "video";
  const isPicture = source === "picture";
  const name = draft?.name ?? changing?.name ?? "Story";
  const thumb = draft?.thumb ?? changing?.thumb ?? "";

  const dropDraft = () => {
    const gone = draftRef.current;
    if (!gone || inFlightRef.current) return;
    draftRef.current = null;
    setDraft(null);
    void scheduleBridge()?.discard(gone.draftId).catch(() => undefined);
  };

  const close = () => {
    dropDraft();
    hide();
  };

  const openForm = (nextDraft: ScheduleDraft | null, item: ScheduledItem | null, prefill?: ScheduleWanted) => {
    if (item) abortRef.current?.abort();
    setBakedSong(null);
    setRepeat(item?.repeat === true);
    draftProjectRef.current = null;
    setExtraAt([]);
    setFlyer(null);
    if (item) {
      setAtText(toLocalInput(item.at));
      setLinkUrl(item.options.linkUrl);
      setLinkLabel(item.options.linkLabel);
      setLinkAt(item.options.linkAt);
      setOverlay(item.options.overlay);
      setOverlayAt(item.options.overlayAt);
      setMusicTitle(item.options.music?.title ?? "");
      setMusicArtist(item.options.music?.artist ?? "");
      setMute(item.options.mute);
      setAudience(item.audience);
      setHighlight(item.highlight);
      setMentionText((item.options.mentions ?? []).map((m) => `@${m}`).join(" "));
    } else {
      const from = prefill ?? reuse?.wanted;
      if (from) {
        setAtText(timeText(from.at));
        setLinkUrl(from.options.linkUrl);
        setLinkLabel(from.options.linkLabel);
        setLinkAt(from.options.linkAt);
        setOverlay(from.options.overlay);
        setOverlayAt(from.options.overlayAt);
        setMusicTitle(from.options.music?.title ?? "");
        setMusicArtist(from.options.music?.artist ?? "");
        setMute(from.options.mute);
        setAudience(from.audience);
        setHighlight(from.highlight);
        setMentionText((from.options.mentions ?? []).map((m) => `@${m}`).join(" "));
      } else {
        setAtText(timeText(0));
        setLinkUrl(DEFAULT_LINK_URL);
        setLinkLabel("");
        setLinkAt("bottom");
        setOverlay("");
        setOverlayAt("top");
        setMusicTitle("");
        setMusicArtist("");
        setMute(false);
        setAudience("story");
        setHighlight("");
        setMentionText(DEFAULT_MENTIONS);
      }
    }
    draftRef.current = nextDraft;
    setDraft(nextDraft);
    setChanging(item);
    setPending(null);
    setConfirm(null);
    setError(null);
    setScreen("form");
  };

  const backToList = () => {
    dropDraft();
    setChanging(null);
    setPending(null);
    setConfirm(null);
    setError(null);
    setScreen("list");
  };

  const onUse = (template: ScheduleTemplate) => {
    setReuse({
      label: template.name,
      wanted: {
        at: templateSlot(template, Date.now()),
        audience: template.audience,
        highlight: template.highlight,
        options: template.options,
      },
    });
  };

  const onUseAgain = (item: ScheduledItem) => {
    setReuse({
      label: item.name,
      wanted: {
        at: item.at,
        audience: item.audience,
        highlight: item.highlight,
        options: item.options,
      },
    });
  };

  const onDuplicate = async (item: ScheduledItem) => {
    if (busy) return;
    setBusy("duplicate");
    setError(null);
    try {
      const api = scheduleBridge();
      if (!api) return;
      const draft = await api.duplicate(item.id);
      if (!draft) {
        setError("That Story's file is gone. Pick it again with Post again or New Story.");
        return;
      }
      openForm(draft, null, {
        at: item.at + 86400000,
        audience: item.audience,
        highlight: item.highlight,
        options: item.options,
      });
    } catch (e) {
      setError(clean(e, "The app did not answer."));
    } finally {
      setBusy(null);
    }
  };

  const onSwapVideo = async (item: ScheduledItem) => {
    const api = scheduleBridge();
    if (!api || busy || !canUseProject || !projectRef || item.project?.id !== projectRef.id) return;
    const ref = projectRef;
    setBusy("swap");
    setError(null);
    let draft: ScheduleDraft | null = null;
    let draftUsed = false;
    const controller = new AbortController();
    abortRef.current = controller;
    setMaking(0);
    try {
      const held = await api.hold(item.id);
      if (!held.ok) {
        setError(held.why);
        setBusy(null);
        return;
      }
      const { video, name } = await projectVideo(setMaking, controller.signal);
      draft = await uploadForSchedule(api, video, name, controller.signal);
      const r = await api.swapVideo(item.id, draft.draftId, ref);
      if (!r.ok) {
        setError(r.why);
        await api.discard(draft.draftId);
      } else {
        draftUsed = true;
        onRefresh?.();
      }
    } catch (e) {
      if (draft && !draftUsed) {
        void api.discard(draft.draftId).catch(() => undefined);
      }
      if (!controller.signal.aborted) setError(clean(e, "The video could not be made."));
    } finally {
      await api.release(item.id);
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(null);
    }
  };

  const pick = async () => {
    const api = scheduleBridge();
    if (!api || busy) return;
    setBusy("pick");
    setError(null);
    try {
      const picked = await api.pick();
      if (!picked) return;   // cancelled
      openForm(picked, null);
    } catch (e) {
      setError(clean(e, "The file window could not be opened."));
    } finally {
      setBusy(null);
    }
  };

  const takeProject = async () => {
    const api = scheduleBridge();
    if (!api || busy) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy("project");
    setMaking(0);
    setError(null);
    try {
      const { video, name } = await projectVideo(setMaking, controller.signal);
      const draft = await uploadForSchedule(api, video, name, controller.signal);
      openForm(draft, null);
      draftProjectRef.current = projectRef;
      setBakedSong(bakedMusicName(useEditor.getState().project, true));
    } catch (e) {
      if (!controller.signal.aborted) setError(clean(e, "The video could not be made."));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(null);
    }
  };

  const run = async (what: string, fn: () => Promise<ScheduleResult>) => {
    setBusy(what);
    setError(null);
    try {
      const result = await fn();
      if (!result.ok) setError(result.why);
      else onRefresh?.();
    } catch (e) {
      setError(clean(e, "The app did not answer."));
    } finally {
      setBusy(null);
    }
  };

  const postNow = (item: ScheduledItem) => setConfirm({ kind: "postNow", id: item.id });

  const change = async (item: ScheduledItem) => {
    const api = scheduleBridge();
    if (!api) return;
    setError(null);
    try {
      const result = await api.hold(item.id);
      if (!result.ok) {
        setError(result.why);
        return;
      }
      openForm(null, item);
    } catch (e) {
      setError(clean(e, "The app did not answer."));
    }
  };

  const remove = async (item: ScheduledItem) => {
    const api = scheduleBridge();
    if (!api) return;
    if (item.status === "scheduled") {
      setError(null);
      try {
        const result = await api.hold(item.id);
        if (!result.ok) {
          setError(result.why);
          return;
        }
        setConfirm({ kind: "remove", id: item.id });
      } catch (e) {
        setError(clean(e, "The app did not answer."));
      }
      return;
    }
    void run("remove", () => api.remove(item.id));
  };

  const yes = () => {
    const api = scheduleBridge();
    const asked = confirm;
    if (!api || !asked) return;
    setConfirm(null);
    void run(asked.kind, () => (asked.kind === "postNow" ? api.postNow(asked.id) : api.remove(asked.id)));
  };

  const togglePause = async () => {
    const api = scheduleBridge();
    if (!api || busy) return;
    setBusy("pause");
    setError(null);
    try {
      await api.setPaused(!(state?.paused ?? false));
      onRefresh?.();
    } catch (e) {
      setError(clean(e, "The app did not answer."));
    } finally {
      setBusy(null);
    }
  };

  const stop = () => {
    const api = scheduleBridge();
    if (!api) return;
    setError(null);
    void api.stop().catch((e) => setError(clean(e, "The app did not answer.")));
  };

  const review = () => {
    if (halfSong) return;
    const at = fromLocalInput(atText);
    if (at === null) {
      setError("Pick a day and time.");
      return;
    }
    const options: ScheduleOptions = {
      mute: wantsSong ? true : isPicture ? false : mute,
      overlay: overlay.trim(),
      overlayAt,
      linkUrl: linkUrl.trim(),
      linkLabel: linkLabel.trim(),
      linkAt,
      music: wantsSong ? { title: musicTitle.trim(), artist: musicArtist.trim() } : null,
      mentions: mentionList(mentionText),
    };
    const extra = extraTimes(at, changing ? [] : extraAt, Date.now());
    if (!extra.ok) {
      setError(extra.why);
      return;
    }
    setError(null);
    setPending({ wanted: { at, audience, highlight: highlight.trim(), options }, draft, changing, extra: extra.times });
    setScreen("review");
  };

  const backToForm = () => {
    setError(null);
    setScreen("form");
  };

  const schedule = async () => {
    const api = scheduleBridge();
    if (!api || !pending || busy) return;
    setBusy("schedule");
    setError(null);
    inFlightRef.current = true;
    try {
      const result = pending.changing
        ? await api.change(pending.changing.id, pending.wanted)
        : pending.draft
          ? await api.add(pending.draft.draftId, pending.wanted)
          : null;
      if (!result) {
        setError("Nothing to schedule.");
        return;
      }
      if (!result.ok) {
        setError(result.why);
        return;
      }
      // The song and sticker words are offered as one-tap choices next time.
      saveRecent(remember(readRecent(), { song: pending.wanted.options.music, words: pending.wanted.options.linkLabel }));
      const id = pending.changing ? pending.changing.id : pending.draft?.draftId;
      if (id) {
        try {
          await api.setMeta(id, pending.draft && draftProjectRef.current ? { repeat, project: draftProjectRef.current } : { repeat });
        } catch {
          setError("It is scheduled, but the repeat setting was not saved.");
        }
        const failed = await addCopies(api, id, pending.wanted, pending.extra, draftProjectRef.current ? { repeat, project: draftProjectRef.current } : { repeat });
        if (failed.length > 0) setError(`The first one is scheduled. Check these: ${failed.map((f) => `${when(f.at)} (${f.why})`).join("; ")}`);
      }
      // The app owns the file now, so closing the window must not throw it away.
      if (pending.draft) {
        draftRef.current = null;
        setDraft(null);
      }
      setPending(null);
      setChanging(null);
      setReuse(null);
      setScreen("list");
      onRefresh?.();
    } catch (e) {
      setError(clean(e, "The app did not answer."));
    } finally {
      inFlightRef.current = false;
      setBusy(null);
    }
  };

  const when = (at: number) => (now ? whenText(at, now) : "—");

  const errorNote = error && (
    <p className="rf-read-note rf-error [overflow-wrap:anywhere]" data-schedule-error role="alert">
      {error}
    </p>
  );

  const items = state?.items ?? [];
  const grouped = sections(items, now);

  const best = bestTime(items.map((i) => i.results).filter((r): r is NonNullable<typeof r> => !!r));
  const bestLine = best
    ? `Best so far: posted ${new Date(best.postedAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })} got ${resultsLine(best)}.`
    : null;

  return createPortal(
    // A floating window on the left, like the Story window: the phone panel on the right stays in view.
    <div
      role="dialog"
      aria-label="Schedule"
      style={{ background: "var(--color-sys-gray6)" }}
      className={dialogClass}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") close();
      }}
      data-schedule-dialog
    >
      <DialogHeader icon={<CalendarClock size={20} />} title="Schedule" subtitle="Stories the app posts for you." onClose={close} closeData={{ "data-schedule-close": "" }} />

      <div className="min-h-0 overflow-y-auto p-3">
        {screen === "list" && (
          <div className="space-y-2.5">
            <p className="rf-read-note rounded-2xl border border-white/10 bg-white/[0.035] p-3">
              The app posts these through the Android emulator. Keep this Mac awake and NoCap Edit open (closing the window is fine). More than 30 minutes late, a Story is not posted.
            </p>

            <SwitchRow
              data={{ "data-schedule-pause": "" }}
              checked={state?.paused ?? false}
              onChange={() => void togglePause()}
              disabled={!state || !!busy}
              label="Pause all"
              hint={state?.paused ? "Everything is paused. Turn this off to resume." : "Turn on to stop every scheduled Story from posting."}
            />

            {state && (
              <NightlyRow
                on={state.nightly ?? true}
                onChange={(value) => {
                  void scheduleBridge()?.setNightly(value);
                  onRefresh?.();
                }}
              />
            )}

            {reuse && (
              <div data-schedule-reuse className="sticky top-0 z-10 backdrop-blur-xl flex items-center justify-between gap-2 rounded-2xl border border-sys-blue/40 bg-neutral-900 p-3">
                <p className="rf-read-note">Using the settings of &ldquo;{reuse.label}&rdquo;. Now pick the picture or video.</p>
                <Button variant="ghost" size="xs" onClick={() => setReuse(null)}>Cancel</Button>
              </div>
            )}

            <ScheduleOverview items={items} />

            {bestLine && (
              <p className="rf-read-note" data-results-best>
                {bestLine}
              </p>
            )}

            {busy === "swap" && (
              <p className="rf-read-note animate-pulse">
                Making the new video{making > 0 && making < 100 ? ` ${making}%` : ""}… the Story is held until it is ready.
              </p>
            )}

            {!state && <p className="rf-read-note animate-pulse">Reading the queue…</p>}

            {state && items.length === 0 && (
              <p className="rf-read-note rounded-2xl border border-dashed border-white/15 p-3">
                {canUseProject
                  ? "Nothing is scheduled yet. Use this project, or pick a picture or video file."
                  : "Nothing is scheduled yet. Press New Story to pick a picture or a video."}
              </p>
            )}

            {grouped.map((section) => (
              <div key={section.key} className="space-y-2.5">
                <p className="rf-read-face px-1 text-[11px] font-semibold uppercase tracking-wide text-white/40" data-schedule-section={section.key}>
                  {section.title}
                </p>
                {section.items.map((item) => {
                  const running = state?.running === item.id || item.status === "posting" || item.status === "sharing";
                  const asked = confirm?.id === item.id ? confirm : null;
                  return (
                    <div key={item.id} className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-3" data-schedule-item={item.id}>
                      <Thumb src={item.thumb} name={item.name} />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="min-w-0">
                            <span className="block truncate text-[13.5px] font-semibold text-white" title={item.name}>
                              {item.name}
                            </span>
                            <span className="rf-read-face block text-[12px] text-white/55">{when(item.at)}</span>
                          </span>
                          <span className={statusPill(item.status)}>{statusLabel(item)}</span>
                        </div>

                        {item.maybePosted && item.status !== "shared" && (
                          <p className="rf-read-note rf-warn" data-schedule-maybe>May already have been posted. Check Instagram.</p>
                        )}

                        {item.note && <p className="rf-read-note [overflow-wrap:anywhere]">{item.note}</p>}
                        {item.details.map((line, i) => (
                          <p key={`${item.id}-detail-${i}`} className="rf-read-note [overflow-wrap:anywhere]">
                            {line}
                          </p>
                        ))}

                        {running ? (
                          <div className="space-y-1.5">
                            <p className="rf-read-note animate-pulse" data-schedule-step>
                              {state?.step || "Working"}…
                            </p>
                            <Button variant="outline" size="xs" onClick={stop} data-schedule-action="stop">
                              Stop
                            </Button>
                          </div>
                        ) : asked ? (
                          <div className="space-y-2 rounded-xl border border-sys-orange/40 bg-sys-orange/10 p-2.5">
                            <p className="rf-read-note">
                              {asked.kind === "remove"
                                ? "Remove this Story? It will not be posted."
                                : item.maybePosted
                                  ? "This may already have been posted. Check Instagram first. Post it again?"
                                  : "Post to your story now?"}
                            </p>
                            <div className="flex items-center gap-2">
                              <Button variant="primary" size="xs" onClick={yes} disabled={!!busy} data-schedule-action="yes">
                                Yes
                              </Button>
                              <Button variant="ghost" size="xs" onClick={() => setConfirm(null)} disabled={!!busy} data-schedule-action="no">
                                No
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(item.status === "scheduled" || item.status === "needsYou" || item.status === "missed") && (
                              <>
                                <button type="button" className={smallAction} onClick={() => postNow(item)} disabled={!!busy} data-schedule-action="postNow">
                                  Post now
                                </button>
                                <button type="button" className={smallAction} onClick={() => void change(item)} disabled={!!busy} data-schedule-action="change">
                                  Change
                                </button>
                              </>
                            )}
                            {item.status === "scheduled" && (
                              <button
                                type="button"
                                className={smallAction}
                                onClick={() => {
                                  const api = scheduleBridge();
                                  if (api) void run("postpone", () => api.postpone(item.id));
                                }}
                                disabled={!!busy}
                                data-schedule-action="postpone"
                              >
                                +15 min
                              </button>
                            )}
                            {(item.status === "scheduled" || item.status === "needsYou" || item.status === "missed" || item.status === "shared") && (
                              <button type="button" className={smallAction} onClick={() => void remove(item)} disabled={!!busy} data-schedule-action="remove">
                                Remove
                              </button>
                            )}
                          </div>
                        )}

                        <ScheduleRowExtras
                          item={item}
                          rehearsing={state?.rehearsing ?? null}
                          step={state?.step ?? ""}
                          busy={!!busy}
                          outOfDate={item.project != null && projectRef != null && item.project.id === projectRef.id && item.project.stamp !== projectRef.stamp}
                          swapWarning={(() => {
                            const isOutOfDate = item.project != null && projectRef != null && item.project.id === projectRef.id && item.project.stamp !== projectRef.stamp;
                            if (!isOutOfDate || !openProject) return null;
                            const name = bakedMusicName(openProject, true);
                            const wantsSong = !!(item.options.music?.title || item.options.music?.artist);
                            if (shouldWarnBakedMusic(name, wantsSong, item.options.mute)) {
                              return `This video has "${name}" baked in and no Instagram song is chosen, so the Story may post silent.`;
                            }
                            return null;
                          })()}
                          onDuplicate={() => void onDuplicate(item)}
                          onUseAgain={() => onUseAgain(item)}
                          onSwapVideo={() => void onSwapVideo(item)}
                        />

                        {item.status === "shared" && (() => {
                          const api = scheduleBridge();
                          return api ? <ResultsRow key={item.id} api={api} id={item.id} results={item.results ?? null} /> : null;
                        })()}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}

            <ScheduleTemplates templates={state?.templates ?? []} onUse={onUse} disabled={!!busy} />

            <ScheduleReadyCard />
          </div>
        )}

        {screen === "form" && (
          <ScheduleFormScreen
            {...{ extraAt, setExtraAt, busy, changing, thumb, name, isPicture, atText, setAtText, linkUrl, setLinkUrl, linkLabel, setLinkLabel, linkAt, setLinkAt, overlay, setOverlay, overlayAt, setOverlayAt, musicTitle, setMusicTitle, musicArtist, setMusicArtist, mute, setMute, audience, setAudience, highlight, setHighlight, mentionText, setMentionText, repeat, setRepeat, wantsSong, halfSong, bakedSong, flyer, setFlyer, flyerId: changing?.id ?? draft?.draftId ?? "" }}
          />
        )}

        {screen === "review" && pending && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-3">
              <Thumb src={pending.draft?.thumb ?? pending.changing?.thumb ?? ""} name={pending.draft?.name ?? pending.changing?.name ?? "Story"} size="h-16 w-16" />
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-semibold text-white" title={pending.draft?.name ?? pending.changing?.name ?? "Story"}>
                  {pending.draft?.name ?? pending.changing?.name ?? "Story"}
                </span>
                <span className="rf-read-face block text-[12px] font-semibold text-sys-blue" data-schedule-when>
                  {when(pending.wanted.at)}
                </span>
              </span>
            </div>

            <div className="space-y-1 rounded-2xl border border-white/10 bg-white/[0.035] p-3">
              {summaryLines(pending.wanted).map((line) => (
                <p key={line} className="rf-read-face text-[13px] leading-snug text-white/80">
                  {line}
                </p>
              ))}
              {repeat && (
                <p className="rf-read-face text-[13px] leading-snug text-white/80">
                  Repeats weekly. Each copy waits for your OK.
                </p>
              )}
              {pending.extra.map((at) => (
                <p key={at} className="rf-read-face text-[13px] font-semibold leading-snug text-sys-blue" data-schedule-extra-when>
                  Also posts: {when(at)}
                </p>
              ))}
            </div>

            {(() => {
              const api = scheduleBridge();
              return api ? <LinkCheck key={pending.wanted.options.linkUrl} api={api} url={pending.wanted.options.linkUrl} /> : null;
            })()}

            {pending.changing?.maybePosted && (
              <p className="rf-read-note rounded-2xl border border-sys-red/40 bg-sys-red/10 p-3 font-semibold" data-schedule-maybe>This may already have been posted. Check Instagram first: scheduling it again can post it twice.</p>
            )}

            <FlyerWarning flyer={flyer} times={[pending.wanted.at, ...pending.extra]} />

            <p className="rf-read-note rounded-2xl border border-sys-orange/40 bg-sys-orange/10 p-3">
              NoCap Edit will tap Share by itself at {pending.extra.length > 0 ? "each of these times" : "that time"}. If anything is not exactly as above, it will not share and will tell you.
            </p>
          </div>
        )}
      </div>

      <div className="shrink-0 space-y-2.5 border-t border-white/10 bg-black/20 p-3">
        {errorNote}
        {screen === "form" && !isPicture && !wantsSong && !mute && (
          <p className="rf-read-note rounded-2xl border border-sys-orange/40 bg-sys-orange/10 p-2.5">If this video has a well-known song in it, Instagram may post it silent.</p>
        )}

        <div className="flex items-center gap-2">
          {screen === "list" ? (
            canUseProject ? (
              <div className="flex w-full flex-col gap-2">
                <button type="button" className={goButtonClass} data-schedule-project disabled={!!busy} onClick={() => void takeProject()}>
                  <Film size={15} /> {busy === "project" ? (making > 0 && making < 100 ? `Making the video ${making}%` : "Preparing the video…") : "Use this project"}
                </button>
                <button type="button" onClick={() => void pick()} disabled={!!busy} data-schedule-new className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 py-2.5 text-sm font-semibold text-white/90 hover:bg-white/5 disabled:opacity-50">
                  <PlusCircle size={15} /> {busy === "pick" ? "Choosing…" : "Pick a file"}
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => void pick()} disabled={!!busy} data-schedule-new className={goButtonClass}>
                <PlusCircle size={15} /> {busy === "pick" ? "Choosing…" : "New Story"}
              </button>
            )
          ) : (
            <>
              <Button variant="ghost" size="md" className="rounded-full px-5" onClick={screen === "review" ? backToForm : backToList} disabled={!!busy}>
                Back
              </Button>
              {screen === "review" ? (
                <button type="button" onClick={() => void schedule()} disabled={!!busy} data-schedule-confirm className={goButtonClass}>
                  <Send size={15} /> {busy === "schedule" ? "Scheduling…" : pending?.changing?.maybePosted ? "Schedule anyway" : "Schedule"}
                </button>
              ) : (
                <button type="button" onClick={review} disabled={!!busy || halfSong} data-schedule-review className={goButtonClass}>
                  <CalendarClock size={15} /> Review
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
