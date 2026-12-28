"use client";

import { Check } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { usePublishProgress, type PublishStepKey } from "@/lib/coach/publishProgress";
import { hasPostWords, usePackage } from "@/lib/coach/packageStore";
import { useReadyItems } from "@/components/chat/useReadyItems";
import { phoneBridge } from "@/lib/phone/phoneBridge";
import { useScheduleWindow } from "@/lib/schedule/scheduleStore";
import { isTikTok } from "@/lib/coach/audience";
import { TikTokSend } from "@/components/chat/TikTokSend";
import { OnThePhone } from "@/components/chat/OnThePhone";
import { tiktokTags } from "@/lib/coach/tiktokTags";
import { tickedFor, unticked } from "@/lib/coach/tiktokReminders";
import { useReminderBus } from "@/lib/coach/reminderBus";
import { loadVoice } from "@/lib/coach/postVoice";

export function SendStep({ onGo }: { onGo: (key: PublishStepKey) => void }) {
  const project = useEditor((s) => s.project);
  const coverSaved = usePublishProgress((s) => s.coverSaved);
  const packageProjectId = usePackage((s) => s.projectId);
  const caption = usePackage((s) => s.caption);
  const hashtags = usePackage((s) => s.hashtags);
  const voiceSpeaker = usePackage((s) => s.voice.speaker);
  const readyItems = useReadyItems();
  const tiktok = isTikTok(project);
  useReminderBus((s) => s.n);

  if (!project) return null;

  const desktop = phoneBridge() !== null;
  const showTikTok = desktop && tiktok;
  const coverOk = coverSaved[project.id] === true;
  const wordsOk = hasPostWords({ projectId: packageProjectId, caption, hashtags }, project.id);
  const tagCount = wordsOk ? hashtags.split(/\s+/).filter((t) => t.startsWith("#")).length : 0;
  const leftOut = wordsOk && tiktok ? tiktokTags(hashtags).left : [];
  const problems = (readyItems ?? []).filter((i) => i.level !== "ok");
  const okCount = (readyItems ?? []).filter((i) => i.level === "ok").length;
  const speaker = packageProjectId === project.id ? voiceSpeaker : loadVoice(project.id).speaker;
  const boxesLeft = tiktok ? unticked(tickedFor(project), speaker) : 0;

  return (
    <div data-send-step className="rounded-xl border border-coach-line p-4 space-y-3">
      <div className="text-[18px] font-medium text-white">
        {showTikTok ? "Ready to post on TikTok" : desktop ? "Ready to post as a Reel" : "Ready to export"}
      </div>

      <div className="space-y-1.5">
        <div data-send-row="cover" className="flex justify-between items-center gap-2 text-[14px] border-b border-coach-line py-2.5">
          {coverOk ? (
            <span className="flex items-center gap-1.5 text-sys-green">
              <Check size={14} />
              Cover saved
            </span>
          ) : (
            <span className="text-coach-warn">No cover saved yet</span>
          )}
          <button
            type="button"
            className="text-[14px] text-[#8fb8ff] px-3 py-1.5 rounded-lg border border-coach-line"
            onClick={() => onGo("cover")}
          >
            {coverOk ? "Change" : "Make cover"}
          </button>
        </div>

        <div data-send-row="words" className="flex justify-between items-center gap-2 text-[14px] border-b border-coach-line py-2.5">
          {wordsOk ? (
            <span className="flex items-center gap-1.5 text-sys-green">
              <Check size={14} />
              Caption and {tagCount} hashtag{tagCount === 1 ? "" : "s"} written
            </span>
          ) : (
            <span className="text-coach-warn">No caption written yet</span>
          )}
          <button
            type="button"
            className="text-[14px] text-[#8fb8ff] px-3 py-1.5 rounded-lg border border-coach-line"
            onClick={() => onGo("words")}
          >
            {wordsOk ? "Edit" : "Write it"}
          </button>
        </div>

        {leftOut.length > 0 && (
          <div data-send-tags-left className="text-[13px] text-coach-warn border-b border-coach-line py-2.5">
            TikTok takes 5 hashtags. {leftOut.length === 1 ? "This one is" : `These ${leftOut.length} are`} left out when the caption is typed: {leftOut.join(" ")}. Press Edit to choose which 5 to keep.
          </div>
        )}

        {readyItems !== null && problems.length === 0 ? (
          <div data-send-row="ready" className="flex justify-between items-center gap-2 text-[14px] border-b border-coach-line py-2.5">
            <span className="flex items-center gap-1.5 text-sys-green">
              <Check size={14} />
              {okCount} checks passed
            </span>
          </div>
        ) : (
          problems.map((item, i) => (
            <div key={i} data-send-row="ready" className="flex justify-between items-center gap-2 text-[14px] border-b border-coach-line py-2.5">
              <span className={item.level === "look" ? "text-coach-warn" : "text-sys-red"}>
                {item.text}
              </span>
              <button
                type="button"
                className="text-[14px] text-[#8fb8ff] px-3 py-1.5 rounded-lg border border-coach-line"
                onClick={() => onGo("check")}
              >
                Look
              </button>
            </div>
          ))
        )}

        {tiktok && (
          boxesLeft > 0 ? (
            <div data-send-row="boxes" className="flex justify-between items-center gap-2 text-[14px] border-b border-coach-line py-2.5">
              <span className="text-coach-warn">
                {boxesLeft} box{boxesLeft === 1 ? "" : "es"} to tick in Before you post
              </span>
              <button
                type="button"
                className="text-[14px] text-[#8fb8ff] px-3 py-1.5 rounded-lg border border-coach-line"
                onClick={() => onGo("check")}
              >
                Look
              </button>
            </div>
          ) : (
            <div data-send-row="boxes" className="flex justify-between items-center gap-2 text-[14px] border-b border-coach-line py-2.5">
              <span className="flex items-center gap-1.5 text-sys-green">
                <Check size={14} />
                Before you post: all ticked
              </span>
            </div>
          )
        )}
      </div>

      <div className="flex flex-wrap gap-2 justify-end pt-1">
        {desktop && !showTikTok && (
          <button
            type="button"
            data-send-schedule
            className="w-full rounded-xl bg-white/10 px-4 py-3 text-[15px] text-white"
            onClick={() => useScheduleWindow.getState().show()}
          >
            Schedule
          </button>
        )}
        <button
          type="button"
          data-send-settings
          className="w-full rounded-xl bg-white/10 px-4 py-3 text-[15px] text-white"
          onClick={() => useEditor.getState().setTool("export")}
        >
          Export settings
        </button>
        {showTikTok ? (
          <TikTokSend onWrite={() => onGo("words")} />
        ) : (
          <button
            type="button"
            data-send-go
            className="w-full rounded-xl bg-white px-4 py-3.5 text-[16px] font-medium text-black"
            onClick={() => {
              usePublishProgress.getState().requestSend();
              useEditor.getState().setTool("export");
            }}
          >
            {desktop ? "Export and open Instagram" : "Export video"}
          </button>
        )}
      </div>

      {showTikTok && <OnThePhone projectId={project.id} />}

      <p data-send-note className="text-[13px] text-coach-mute">
        {showTikTok
          ? "Makes the video, sends it to the virtual phone, opens TikTok and types your caption. You tap Post yourself."
          : desktop
            ? "When the export finishes, the Reel window opens with your caption filled in. Nothing is shared until you confirm."
            : "Your MP4 downloads when the export finishes. Post it from your phone."}
      </p>
    </div>
  );
}
