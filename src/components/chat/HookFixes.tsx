"use client";

import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import type { CoachReply } from "@/lib/chat/chatBridge";
import { useReelChat } from "@/lib/chat/chatStore";
import { useEditor } from "@/store/editorStore";
import { useProductFix } from "@/components/chat/useProductFix";
import { ProductFrameRow } from "@/components/chat/ProductFrameRow";
import { videoPrint } from "@/lib/chat/planChanges";
import { canFixFromChat } from "@/lib/coach/fixDoable";
import { fixIsDone } from "@/lib/chat/fixDone";
import { fixAlreadyOnScreen } from "@/lib/coach/alreadyOnScreen";
import { usePromise } from "@/lib/coach/promiseStore";
import { openingKey, cutsPromise, fixTargetTime } from "@/lib/coach/promise";
import { isStartTrimFix, promiseLine } from "@/lib/coach/promiseMatch";
import { oneTitleFix, chosenTitleOnScreen } from "@/lib/coach/oneTitleFix";
import { ReplyBox } from "@/components/chat/ReplyBox";
import { ReplyThread } from "@/components/chat/ReplyThread";
import { replyThread } from "@/lib/coach/replyThread";
import { updatedFix } from "@/lib/coach/updatedFix";
import { plainFix } from "@/lib/coach/plainFix";
import { captionsTooLow } from "@/lib/coach/captionHeight";
import { CaptionHeightRow } from "@/components/chat/CaptionHeightRow";
import { useSmoothJoins } from "@/components/chat/useSmoothJoins";
import { JoinsRow } from "@/components/chat/JoinsRow";
import { useCoach } from "@/lib/coach/coachStore";
import { agreeFixes } from "@/lib/coach/agreeFixes";
import { isTikTok } from "@/lib/coach/audience";
import { storyRows } from "@/lib/coach/storyPlan";
import { clipsKey } from "@/lib/coach/listenVideo";
import { opensOnLaterFootage } from "@/lib/coach/hookView";
import { parseCutFirst } from "@/lib/coach/cutFirstFacts";

interface HookFixesProps {
  ai: CoachReply;
  source: string;
}

export default function HookFixes({ ai, source }: HookFixesProps) {
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [wasCaptionsLow, setWasCaptionsLow] = useState(false);
  const productRow = useProductFix();
  const joinsRow = useSmoothJoins();
  const askAbout = useReelChat((s) => s.askAbout);
  const setOpen = useReelChat((s) => s.setOpen);
  const send = useReelChat((s) => s.send);
  const project = useEditor((s) => s.project);
  const threads = useReelChat((s) => s.threads);
  const busyMap = useReelChat((s) => s.busy);
  const thread = project ? threads[project.id] ?? [] : [];
  const now = project ? videoPrint(project) : "";
  const byProject = usePromise((s) => s.byProject);
  const tooLong = useCoach((s) => s.verdict?.bad[0]?.startsWith("Cut it down first") ?? false);
  const watched = useCoach((s) => s.watched);
  const watchedClips = useCoach((s) => s.watchedClips);

  const saved = project ? byProject[project.id] : undefined;
  const locked = !!saved?.openingKey && !!project && saved.openingKey === openingKey(project);
  const line = project && saved?.promise ? promiseLine(project.cues, saved.promise) : null;

  const agreedFixes = agreeFixes(ai.fixes, tooLong, project ? isTikTok(project) : false);

  const visibleFixes = agreedFixes.filter((fix) => {
    const done = fixIsDone(thread, fix, now);
    if (done) return true;
    if (!isStartTrimFix(fix)) return true;
    const target = fixTargetTime(fix);
    if (locked) return false;
    if (target !== null && cutsPromise(target, line)) return false;
    return true;
  });

  const isDone = (fix: string) => {
    const doneApplied = fixIsDone(thread, fix, now);
    const alreadyOnScreen = project && !doneApplied && fixAlreadyOnScreen(project, fix);
    return !!doneApplied || !!alreadyOnScreen;
  };

  const appliedTitles: string[] = [];
  for (const msg of thread) {
    if (msg.proposal?.after) {
      for (const change of msg.proposal.changes) {
        if (change.type === "add_title") {
          appliedTitles.push(change.words);
        }
      }
    }
  }

  const onScreen: string[] = project
    ? project.overlays
        .filter((o) => o.kind === "text" && o.text)
        .map((o) => (o.kind === "text" ? o.text : ""))
    : [];

  const shown = oneTitleFix(visibleFixes, isDone, chosenTitleOnScreen(appliedTitles, onScreen));

  const hiddenCount = agreedFixes.length - visibleFixes.length; // the note below is about start trims only
  const cutFirstText = "Cut it down first: use Length, at the top of Why each check.";
  const cutFirstFacts = parseCutFirst(useCoach((s) => s.verdict?.bad[0] ?? ""));
  const storyOk = !!project && isTikTok(project) && !tooLong && !!watched && watched.kind === "review" && watchedClips === clipsKey(project);
  const storyRowTexts = storyOk && watched ? storyRows(watched.scenes, watched.ending, !!project && opensOnLaterFootage(project.clips)) : [];
  const allRowTexts = [...shown, ...storyRowTexts.filter((r) => !shown.includes(r))];
  const aiShownCount = allRowTexts.length;
  const totalShownCount = tooLong ? aiShownCount + 1 : aiShownCount;

  const captionsLow = project ? captionsTooLow(project) : false;
  if (captionsLow && !wasCaptionsLow) setWasCaptionsLow(true);
  const showCaptionRow = captionsLow || wasCaptionsLow;
  const showList = totalShownCount > 0 || showCaptionRow || productRow.frame.state !== "hidden" || productRow.words.state !== "hidden" || !!joinsRow;

  return (
    <div data-hook-ai className="rounded-xl border border-coach-line bg-coach-card p-3">
      <div className="flex items-center justify-between">
        <span className="text-[16px] font-medium text-white">Fix these first</span>
        <span className="rounded-full bg-[#1c2c4d] text-[#8fb8ff] px-3 py-1 text-[13px]">{source}</span>
      </div>

      {!showList ? (
        <p className="mt-2 text-[14px] text-coach-mute">Nothing left to fix.</p>
      ) : (
        <>
          {tooLong && (
            cutFirstFacts === null ? (
              <div data-testid="coach-cut-first" className="mt-2">
                <div className="flex items-center gap-2.5 rounded-[10px] bg-coach-raise px-2.5 py-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1c2c4d] text-[#8fb8ff] text-[13px]">
                    1
                  </span>
                  <span className="flex-1 text-[14px] text-white">{cutFirstText}</span>
                </div>
              </div>
            ) : (
              <div data-testid="coach-cut-first" className="mt-3 rounded-xl border border-[#3b82f6] bg-[#172744] p-4">
                <div className="text-[13px] font-medium text-[#7db0ff]">Do this first</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-[32px] font-medium leading-none text-white">{Math.round(cutFirstFacts.seconds)} s</span>
                  <span className="text-[16px] text-coach-mute">aim for {cutFirstFacts.min} to {cutFirstFacts.max} s</span>
                </div>
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-amber-300/80">
                  <div className="h-full rounded-full bg-sys-green" style={{ width: `${Math.max(0, Math.min(100, (cutFirstFacts.max / cutFirstFacts.seconds) * 100))}%` }} />
                </div>
                <div className="mt-1.5 flex justify-between text-[13px] text-coach-mute">
                  <span>Keep up to {cutFirstFacts.max} s</span>
                  <span>Cut about {Math.max(0, Math.round(cutFirstFacts.seconds - cutFirstFacts.max))} s</span>
                </div>
                <p className="mt-3 text-[14px] text-white">{cutFirstText}</p>
                <button
                  type="button"
                  onClick={() => {
                    document.querySelector('[data-hook-check="length"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
                    const btn = document.querySelector('[data-testid="coach-pick-part"]') as HTMLButtonElement | null;
                    if (btn && !btn.disabled) btn.click();
                  }}
                  className="mt-3 w-full rounded-xl bg-sys-blue px-4 py-3 text-[15px] font-medium text-white hover:bg-sys-blue/90"
                >
                  Pick the best {Math.round(cutFirstFacts.max)} s cut for me
                </button>
                <p className="mt-2 text-[13px] text-coach-mute">You see the pieces before anything is cut.</p>
              </div>
            )
          )}
          {allRowTexts.map((fix, i) => {
            const isStory = fix.startsWith("Story: ");
            const isOpen = replyFor === fix;
            const replies = replyThread(
              thread.map((t) => ({
                id: t.id,
                role: t.role,
                text: t.text,
                proposal: t.proposal
                  ? { changes: t.proposal.changes.map((c) => ({ type: c.type, seconds: "seconds" in c ? c.seconds : undefined })) }
                  : undefined,
              })),
              fix,
            );
            const newText = updatedFix(fix, replies);
            const shownText = newText ?? fix;
            const doneApplied = fixIsDone(thread, fix, now) || (newText !== null && fixIsDone(thread, newText, now));
            const alreadyOnScreen = project && !doneApplied && fixAlreadyOnScreen(project, shownText);
            const displayNum = tooLong ? i + 2 : i + 1;

            const handleReplySend = (text: string): boolean => {
              if (!project) return false;
              if (useReelChat.getState().busy[project.id]) return false;
              setOpen(true);
              void send(project.id, text, project);
              setReplyFor(null);
              return true;
            };

            return (
              <div key={i} className="mt-2" data-story-row={isStory ? "" : undefined}>
                <div className="flex items-center gap-2.5 rounded-[10px] bg-coach-raise px-2.5 py-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1c2c4d] text-[#8fb8ff] text-[13px]">
                    {displayNum}
                  </span>
                  <span className={`flex-1 text-[14px] text-white${(doneApplied || alreadyOnScreen) ? " opacity-60" : ""}`}>{plainFix(shownText)}</span>
                  {newText !== null && (
                    <span className="text-[13px] text-sys-green whitespace-nowrap" title={`Was: ${plainFix(fix)}`}>Updated</span>
                  )}
                  <button
                    type="button"
                    aria-label="Reply to this suggestion"
                    onClick={() => setReplyFor(isOpen ? null : fix)}
                    className={`flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-bg px-3.5 py-2.5 text-[14px] whitespace-nowrap ${isOpen ? "text-white" : "text-coach-mute"}`}
                  >
                    {replies.length > 0 ? `Reply (${replies.length})` : "Reply"}
                  </button>
                  {doneApplied ? (
                    <span className="flex items-center gap-1 text-[14px] text-sys-green whitespace-nowrap">
                      <Check size={12} />
                      Done. Applied.
                    </span>
                  ) : alreadyOnScreen ? (
                    <span className="flex items-center gap-1 text-[14px] text-sys-green whitespace-nowrap">
                      <Check size={12} />
                      Done. Already on your video.
                    </span>
                  ) : !isStory && canFixFromChat(shownText) ? (
                    <button
                      data-hook-fix
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => askAbout(`Fix this in my video's opening: ${shownText}`)}
                      className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-bg px-3.5 py-2.5 text-[14px] text-white whitespace-nowrap"
                    >
                      <Sparkles size={12} />
                      Fix with AI
                    </button>
                  ) : (
                    <span className="text-[14px] text-coach-mute whitespace-nowrap">Do this by hand</span>
                  )}
                </div>
                {project && (
                  <ReplyThread
                    items={replies}
                    busy={Boolean(busyMap[project.id])}
                    projectId={project.id}
                    messages={thread}
                  />
                )}
                {isOpen && (
                  <div className="w-full">
                    <ReplyBox
                      fix={fix}
                      onSend={handleReplySend}
                      onCancel={() => setReplyFor(null)}
                    />
                  </div>
                )}
              </div>
            );
          })}
          <ProductFrameRow row={productRow.frame} number={totalShownCount + 1} />
          <ProductFrameRow row={productRow.words} number={totalShownCount + 1 + (productRow.frame.state !== "hidden" ? 1 : 0)} testId="coach-product-words" />
          <CaptionHeightRow number={totalShownCount + 1 + (productRow.frame.state !== "hidden" ? 1 : 0) + (productRow.words.state !== "hidden" ? 1 : 0)} />
          {joinsRow && (
            <JoinsRow
              row={joinsRow}
              number={
                totalShownCount +
                1 +
                (productRow.frame.state !== "hidden" ? 1 : 0) +
                (productRow.words.state !== "hidden" ? 1 : 0) +
                (showCaptionRow ? 1 : 0)
              }
            />
          )}
        </>
      )}

      {hiddenCount > 0 && (
        <div data-hook-fix-hidden className="mt-2 text-[13px] text-coach-mute">
          {locked ? (
            <>
              Your opening is set, so no more start trims are suggested.{" "}
              <button
                type="button"
                onClick={() => project && usePromise.getState().unlockOpening(project.id)}
                className="underline"
              >
                Suggest again
              </button>
            </>
          ) : (
            "A start trim was left out because it would cut the line your reel is about."
          )}
        </div>
      )}

    </div>
  );
}
