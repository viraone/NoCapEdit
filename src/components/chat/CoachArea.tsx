"use client";
import { useState } from "react";
import { useEditor } from "@/store/editorStore";
import { HookReport } from "@/components/chat/HookReport";
import { VideoReport } from "@/components/chat/VideoReport";
import { OpeningVersions } from "@/components/chat/OpeningVersions";
import { CoverPicker } from "./CoverPicker";
import { PostPackage } from "./PostPackage";
import { ReadyCheck } from "./ReadyCheck";
import { ResultsEntry } from "./ResultsEntry";
import { WhatWorks } from "./WhatWorks";
import { MatchReel } from "./MatchReel";
import { TrendingUp, Send, ChartColumn } from "lucide-react";
import { isTikTok } from "@/lib/coach/audience";

type Tab = "hook" | "video" | "openings" | "cover" | "post" | "ready" | "results" | "works";
type StageId = "improve" | "publish" | "learn";

interface Stage {
  id: StageId;
  label: string;
  icon: React.ElementType;
  tabs: { id: Tab; label: string }[];
}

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

  if (!project || project.clips.length === 0) return null;

  const currentStage = stages.find((s) => s.id === effectiveStage)!;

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
                "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-medium transition-colors " +
                (isActive
                  ? "bg-white text-coach-bg"
                  : "text-coach-mute hover:text-white")
              }
            >
              <Icon size={14} />
              {stage.label}
            </button>
          );
        })}
      </div>

      {/* Tab Pills */}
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
                "rounded-full border px-3 py-1 text-[12px] font-medium transition-colors " +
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

      {/* Content */}
      <div hidden={activeTab !== "hook"}>
        <HookReport />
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
      {activeTab === "results" && <ResultsEntry />}
      {activeTab === "works" && <WhatWorks />}
    </div>
  );
}
