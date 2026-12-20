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
import { usePackage } from "@/lib/coach/packageStore";
import { useReadyItems } from "./useReadyItems";
import { ReportCard } from "./ReportCard";
import type { GradeKey } from "@/lib/coach/reportCard";
import { isTikTok } from "@/lib/coach/audience";
import { PlaybookLine } from "./PlaybookLine";
import { ViewerAsksLine } from "./ViewerAsksLine";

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

  const stages = tiktok ? STAGES.filter((s) => s.id !== "learn") : STAGES;
  const effectiveStage: StageId = tiktok && activeStage === "learn" ? "improve" : activeStage;
  const activeTab = lastTabPerStage[effectiveStage];

  const handleStageClick = (stageId: StageId) => {
    setActiveStage(stageId);
  };

  const handleTabClick = (tabId: Tab) => {
    setLastTabPerStage((prev) => ({
      ...prev,
      [activeStage]: tabId,
    }));
  };

  const coverSaved = usePublishProgress((s) => s.coverSaved);
  const packageWritten = usePackage((s) => s.written);
  const packageProjectId = usePackage((s) => s.projectId);

  const openProjectId = project?.id ?? null;
  useEffect(() => {
    if (openProjectId) usePackage.getState().open(openProjectId);
  }, [openProjectId]);

  const readyItems = useReadyItems();
  const checkDone = readyItems !== null && !readyItems.some((i) => i.level === "warn");

  if (!project || project.clips.length === 0) return null;

  const currentStage = stages.find((s) => s.id === effectiveStage)!;

  const coverFlag = coverSaved[project.id] === true;
  const wordsFlag = packageWritten && packageProjectId === project.id;
  const checkFlag = checkDone;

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
    ? publishStates({ cover: coverFlag, words: wordsFlag, check: checkFlag, send: false }, activePublishStep)
    : [];

  const handlePickStep = (key: PublishStepKey) => {
    const tabId: Tab =
      key === "cover" ? "cover" : key === "words" ? "post" : key === "check" ? "ready" : "send";
    setLastTabPerStage((prev) => ({ ...prev, publish: tabId }));
  };

  const handleBackToImprove = () => {
    setActiveStage("improve");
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

  const handleNextToPublish = () => {
    setActiveStage("publish");
    setLastTabPerStage((prev) => ({ ...prev, publish: "cover" }));
  };

  const handleOpenGrade = (key: GradeKey) => {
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
    <div className="space-y-2">
      {/* Stage Segmented Control */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-coach-card p-1">
        {stages.map((stage) => {
          const Icon = stage.icon;
          const isActive = effectiveStage === stage.id;
          return (
            <button
              key={stage.id}
              type="button"
              data-coach-stage={stage.id}
              onClick={() => handleStageClick(stage.id)}
              className={
                "flex items-center justify-center gap-2 rounded-xl py-3 text-[15px] font-medium transition-colors " +
                (isActive
                  ? "bg-white text-coach-bg"
                  : "text-coach-mute hover:text-white")
              }
            >
              <Icon size={18} />
              {stage.label}
            </button>
          );
        })}
      </div>

      {/* Tab Pills */}
      {effectiveStage !== "publish" && (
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

      {effectiveStage === "publish" && (
        <PublishBar
          states={states}
          onPick={handlePickStep}
          onBackToImprove={handleBackToImprove}
        />
      )}

      {effectiveStage === "improve" && (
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
      <div hidden={activeTab !== "hook"}>
        <HookReport card={<ReportCard onOpen={handleOpenGrade} />} />
      </div>
      {activeTab === "video" && (
        <>
          <VideoReport />
          <MatchReel />
        </>
      )}
      {activeTab === "openings" && <OpeningVersions />}
      {activeTab === "cover" && <CoverPicker />}
      {activeTab === "post" && <PostPackage />}
      {activeTab === "ready" && <ReadyCheck />}
      {activeTab === "send" && <SendStep onGo={handlePickStep} />}
      {activeTab === "results" && <ResultsEntry />}
      {activeTab === "works" && <WhatWorks />}

      {effectiveStage === "publish" && activePublishStep && nextLabel(activePublishStep) && (
        <div className="mt-2">
          <NextStepButton
            label={nextLabel(activePublishStep)!}
            onClick={handleNextStep}
          />
        </div>
      )}

      {effectiveStage === "improve" && (
        <div className="mt-2">
          <NextStepButton label="Next: Publish" onClick={handleNextToPublish} />
        </div>
      )}
    </div>
  );
}
