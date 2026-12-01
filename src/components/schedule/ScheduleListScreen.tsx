"use client";

import { Button } from "@/components/ui/Button";
import { scheduleBridge, type ScheduleResult, type ScheduleState, type ScheduledItem, type ScheduleTemplate } from "@/lib/schedule/scheduleBridge";
import { bakedMusicName, shouldWarnBakedMusic } from "@/lib/phone/bakedMusic";
import { statusLabel, whenText } from "@/lib/schedule/scheduleForm";
import { SwitchRow } from "@/components/phone/dialogParts";
import { ScheduleOverview, ScheduleReadyCard } from "./ScheduleOverview";
import { ScheduleRowExtras } from "./ScheduleRowExtras";
import { ScheduleTemplates } from "./ScheduleTemplates";
import { Thumb, smallAction, statusPill } from "./ScheduleParts";
import { NightlyRow } from "./NightlyRow";
import { ResultsRow } from "./ResultsRow";

type Confirm = { kind: "postNow" | "remove"; id: string };

interface ScheduleListScreenProps {
  state: ScheduleState | null;
  items: ScheduledItem[];
  grouped: { key: string; title: string; items: ScheduledItem[] }[];
  now: number;
  busy: string | null;
  making: number;
  reuse: { label: string; wanted: import("@/lib/schedule/scheduleBridge").ScheduleWanted } | null;
  confirm: Confirm | null;
  setConfirm: (value: Confirm | null) => void;
  canUseProject: boolean;
  projectRef: { id: string; stamp: number } | null;
  openProject: Parameters<typeof bakedMusicName>[0] | null;
  bestLine: string | null;
  run: (what: string, fn: () => Promise<ScheduleResult>) => Promise<void>;
  togglePause: () => void | Promise<void>;
  onRefresh?: () => void;
  setReuse: (value: { label: string; wanted: import("@/lib/schedule/scheduleBridge").ScheduleWanted } | null) => void;
  onUse: (template: ScheduleTemplate) => void | Promise<void>;
  onUseAgain: (item: ScheduledItem) => void | Promise<void>;
  onDuplicate: (item: ScheduledItem) => void | Promise<void>;
  onSwapVideo: (item: ScheduledItem) => void | Promise<void>;
  postNow: (item: ScheduledItem) => void | Promise<void>;
  change: (item: ScheduledItem) => void | Promise<void>;
  remove: (item: ScheduledItem) => void | Promise<void>;
  yes: () => void | Promise<void>;
  stop: () => void | Promise<void>;
}

export function ScheduleListScreen(props: ScheduleListScreenProps) {
  const {
    state,
    items,
    grouped,
    now,
    busy,
    making,
    reuse,
    confirm,
    setConfirm,
    canUseProject,
    projectRef,
    openProject,
    bestLine,
    run,
    togglePause,
    onRefresh,
    setReuse,
    onUse,
    onUseAgain,
    onDuplicate,
    onSwapVideo,
    postNow,
    change,
    remove,
    yes,
    stop,
  } = props;

  const when = (at: number) => (now ? whenText(at, now) : "—");

  return (
    <div className="space-y-2.5">
      <p className="rf-read-note rounded-2xl border border-white/10 bg-white/[0.035] p-3">
        The app posts these through the Android emulator. Keep this Mac awake and NoCap Edit open (closing the window is fine). More than 30 minutes late, it is not posted.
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
                      <span className="rf-read-face block text-[12px] text-white/55">
                        {item.kind === "post" && <span data-schedule-kind="post">Post · </span>}
                        {when(item.at)}
                      </span>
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
                          ? item.kind === "post"
                            ? "Remove this post? It will not be posted."
                            : "Remove this Story? It will not be posted."
                          : item.maybePosted
                            ? "This may already have been posted. Check Instagram first. Post it again?"
                            : item.kind === "post"
                              ? "Post to your feed now?"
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

                  {item.status === "shared" && item.kind !== "post" && (() => {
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
  );
}
