"use client";
import { useState, useEffect } from "react";
import { useEditor } from "@/store/editorStore";
import { HookReport } from "@/components/chat/HookReport";
import { RunReportPrompt } from "@/components/chat/RunReportPrompt";
import { VideoReport } from "@/components/chat/VideoReport";
import { OpeningVersions } from "@/components/chat/OpeningVersions";
import { CoverPicker } from "./CoverPicker";
import { PostPackage } from "./PostPackage";
import { ReadyCheck } from "./ReadyCheck";
import { SendStep } from "./SendStep";
import { ResultsEntry } from "./ResultsEntry";
import { TikTokResults } from "./TikTokResults";
import { WhatWorks } from "./WhatWorks";
import { MatchReel } from "./MatchReel";
import { PublishBar, NextStepButton } from "./PublishBar";
import { TrendingUp, Send, ChartColumn, Info } from "lucide-react";
import {
  publishStates,
  nextPublishStep,
  nextLabel,
  usePublishProgress,
  type PublishStepKey,
} from "@/lib/coach/publishProgress";
import { hasPostWords, usePackage } from "@/lib/coach/packageStore";
import { useReadyItems } from "./useReadyItems";
import { ReportCard } from "./ReportCard";
import type { GradeKey } from "@/lib/coach/reportCard";
import { isTikTok } from "@/lib/coach/audience";
import { checkReady, publishLeft, type PublishLeftInput } from "@/lib/coach/publishLeft";
import { tickedFor, unticked } from "@/lib/coach/tiktokReminders";
import { loadVoice } from "@/lib/coach/postVoice";
import { useReminderBus } from "@/lib/coach/reminderBus";
import { usePosted, postedLabel } from "@/lib/coach/posted";
import { PlaybookLine } from "./PlaybookLine";
import { ViewerAsksLine } from "./ViewerAsksLine";
import { StepChips } from "./StepChips";
import { coachSteps, litStep, pressStep, startCollapsed, doneSteps, type CoachStep } from "@/lib/coach/coachSteps";
import { useReelChat } from "@/lib/chat/chatStore";
import { useCoach } from "@/lib/coach/coachStore";
import { coachPrint } from "@/lib/coach/banner";

type Tab = "hook" | "video" | "openings" | "cover" | "post" | "ready" | "send" | "results" | "works";
type StageId = "improve" | "publish" | "learn";

interface Stage {
  id: StageId;
  label: string;
  icon: React.ElementType;
  tabs: { id: Tab; label: string }[];
}

const IMPROVE_HELP: Record<string, string> = {
  hook: "Hook checks the first seconds, where people decide to watch or scroll.",
  video: "Whole video finds quiet or still spots where people may leave.",
  openings: "Openings shows other ways to start. Nothing changes until you apply one.",
};

const STAGES: Stage[] = [
  {
    id: "improve",
    label: "Improve",
    icon: TrendingUp,
    tabs: [
      { id: "hook", label: "Hook" },
      { id: "video", label: "Whole video" },
      { id: "openings", label: "Openings" },
    ],
  },
  {
    id: "publish",
    label: "Publish",
    icon: Send,
    tabs: [
      { id: "cover", label: "Cover" },
      { id: "post", label: "Post words" },
      { id: "ready", label: "Ready check" },
      { id: "send", label: "Send" },
    ],
  },
  {
    id: "learn",
    label: "Learn",
    icon: ChartColumn,
    tabs: [
      { id: "results", label: "Results" },
      { id: "works", label: "What works" },
    ],
  },
];

export function CoachArea() {
  const project = useEditor((s) => s.project);
  const tiktok = isTikTok(project);
  const [activeStage, setActiveStage] = useState<StageId>("improve");
  const [lastTabPerStage, setLastTabPerStage] = useState<Record<StageId, Tab>>({
    improve: "hook",
    publish: "cover",
    learn: "results",
  });

  const effectiveStage: StageId = activeStage;
  const activeTab: Tab = tiktok && effectiveStage === "learn" ? "results" : lastTabPerStage[effectiveStage];
  const [collapsed, setCollapsed] = useState(() => startCollapsed(useReelChat.getState().quiet));
  const lit = litStep({ collapsed, stage: effectiveStage, improveTab: lastTabPerStage.improve as "hook" | "video" | "openings" });
  const handlePressStep = (id: CoachStep) => {
    const next = pressStep(lit, id);
    setCollapsed(next.collapsed);
    if (next.stage) setActiveStage(next.stage);
    if (next.improveTab) {
      const tab = next.improveTab;
      setLastTabPerStage((prev) => ({ ...prev, improve: tab }));
    }
  };

  const handleTabClick = (tabId: Tab) => {
    setLastTabPerStage((prev) => ({
      ...prev,
      [activeStage]: tabId,
    }));
  };

  const coverSaved = usePublishProgress((s) => s.coverSaved);
  const packageCaption = usePackage((s) => s.caption);
  const packageHashtags = usePackage((s) => s.hashtags);
  const packageProjectId = usePackage((s) => s.projectId);
  const voiceSpeaker = usePackage((s) => s.voice.speaker);

  const openProjectId = project?.id ?? null;
  useEffect(() => {
    if (openProjectId) usePackage.getState().open(openProjectId);
  }, [openProjectId]);

  const readyItems = useReadyItems();
  useReminderBus((s) => s.n);

  const coachStatus = useCoach((s) => s.status);
  const coachProjectId = useCoach((s) => s.projectId);
  const coachPrintSaved = useCoach((s) => s.print);

  const postedMap = usePosted((s) => s.posted);
  const [openedAt] = useState(() => Date.now());

  if (!project || project.clips.length === 0) return null;

  const currentStage = STAGES.find((s) => s.id === effectiveStage)!;

  const coverFlag = coverSaved[project.id] === true;
  const wordsFlag = hasPostWords({ projectId: packageProjectId, caption: packageCaption, hashtags: packageHashtags }, project.id);
  const speaker = packageProjectId === project.id ? voiceSpeaker : loadVoice(project.id).speaker;
  const leftInput: PublishLeftInput = {
    tiktok,
    cover: coverFlag,
    words: wordsFlag,
    itemsKnown: readyItems !== null,
    warn: readyItems ? readyItems.filter((i) => i.level === "warn").length : 0,
    untickedReminders: tiktok ? unticked(tickedFor(project), speaker) : 0,
  };
  const checkFlag = checkReady(leftInput);
  const left = publishLeft(leftInput);

  const postedAt = tiktok ? postedMap[project.id] : undefined;
  const posted = postedAt !== undefined;

  const reportReady = coachStatus === "done" && coachProjectId === project.id && coachPrint(project) === coachPrintSaved;
  const done = doneSteps({ reportReady, cover: coverFlag, words: wordsFlag, check: checkFlag, tiktok, posted });

  const activePublishStep: PublishStepKey | null =
    effectiveStage === "publish"
      ? activeTab === "cover"
        ? "cover"
        : activeTab === "post"
          ? "words"
          : activeTab === "ready"
            ? "check"
            : "send"
      : null;

  const states = activePublishStep
    ? publishStates({ cover: coverFlag, words: wordsFlag, check: checkFlag, send: posted }, activePublishStep)
    : [];

  const handlePickStep = (key: PublishStepKey) => {
    const tabId: Tab =
      key === "cover" ? "cover" : key === "words" ? "post" : key === "check" ? "ready" : "send";
    setLastTabPerStage((prev) => ({ ...prev, publish: tabId }));
  };

  const handleNextStep = () => {
    if (!activePublishStep) return;
    const next = nextPublishStep(activePublishStep);
    if (next) {
      handlePickStep(next);
    } else {
      useEditor.getState().setTool("export");
    }
  };

  const handleOpenGrade = (key: GradeKey) => {
    setCollapsed(false);
    if (key === "hook" || key === "payoff") {
      setActiveStage("improve");
      setLastTabPerStage((prev) => ({ ...prev, improve: "hook" }));
    } else if (key === "flow") {
      setActiveStage("improve");
      setLastTabPerStage((prev) => ({ ...prev, improve: "video" }));
    } else if (key === "fit") {
      setActiveStage("publish");
      setLastTabPerStage((prev) => ({ ...prev, publish: "ready" }));
    }
  };

  return (
    <>
      <div data-coach-steps-bar className="sticky -top-3 z-10 -mx-3 -mt-3 bg-coach-bg px-3 py-2">
        <StepChips steps={coachSteps(tiktok)} lit={lit} onPress={handlePressStep} done={done} />
      </div>
      <div className="mb-3 space-y-2">

      {/* Tab Pills */}
      {!collapsed && !tiktok && effectiveStage === "learn" && (
        <div className="flex flex-wrap gap-2">
          {currentStage.tabs.map((t) => {
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-coach-tab={t.id}
                role="tab"
                aria-selected={isActive}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleTabClick(t.id)}
                className={
                  "rounded-full border px-4 py-2.5 text-[14px] font-medium transition-colors " +
                  (isActive
                    ? "border-coach-blue bg-[#1c2c4d] text-[#cfe0ff]"
                    : "border-coach-edge bg-coach-raise text-white")
                }
              >
                {t.label}
              </button>
            );
          })}
        </div>
      )}

      {!collapsed && effectiveStage === "publish" && (
        <PublishBar
          states={states}
          onPick={handlePickStep}
          left={left}
          postedText={postedAt !== undefined ? postedLabel(postedAt, openedAt) : undefined}
        />
      )}

      {!collapsed && effectiveStage === "improve" && (
        <div className="flex items-start gap-3 rounded-lg border border-[#3b82f6] bg-[#172744] px-3.5 py-3">
          <Info size={22} className="shrink-0 text-[#7db0ff]" aria-hidden />
          <div>
            <p className="text-[16px] font-medium leading-snug text-white">
              Make the video better before you post it.
            </p>
            <p className="mt-1.5 text-[14px] leading-normal text-[#dbe7fb]">
              {IMPROVE_HELP[activeTab]}
            </p>
            <PlaybookLine />
            <ViewerAsksLine />
          </div>
        </div>
      )}

      <RunReportPrompt />

      {/* Content */}
      <div hidden={collapsed || activeTab !== "hook"}>
        <HookReport card={<ReportCard onOpen={handleOpenGrade} />} />
      </div>
      {!collapsed && activeTab === "video" && (
        <>
          <VideoReport />
          <MatchReel />
        </>
      )}
      {!collapsed && activeTab === "openings" && <OpeningVersions />}
      {!collapsed && activeTab === "cover" && <CoverPicker onNext={handleNextStep} nextLabel={nextLabel("cover")} />}
      {!collapsed && activeTab === "post" && <PostPackage />}
      {!collapsed && activeTab === "ready" && <ReadyCheck />}
      {!collapsed && activeTab === "send" && <SendStep onGo={handlePickStep} />}
      {!collapsed && activeTab === "results" && (tiktok ? <TikTokResults /> : <ResultsEntry />)}
      {!collapsed && activeTab === "works" && <WhatWorks />}

      {!collapsed && effectiveStage === "publish" && activePublishStep && activePublishStep !== "cover" && nextLabel(activePublishStep) && (
        <div className="mt-2">
          <NextStepButton
            label={nextLabel(activePublishStep)!}
            onClick={handleNextStep}
            done={activePublishStep === "words" ? wordsFlag : checkFlag}
          />
        </div>
      )}
      </div>
    </>
  );
}
