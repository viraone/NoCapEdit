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

type Tab = "hook" | "video" | "openings" | "cover" | "post" | "ready" | "results" | "works";

export function CoachArea() {
  const project = useEditor((s) => s.project);
  const [tab, setTab] = useState<Tab>("hook");

  if (!project || project.clips.length === 0) return null;

  const tabs: { id: Tab; label: string }[] = [
    { id: "hook", label: "Hook" },
    { id: "video", label: "Whole video" },
    { id: "openings", label: "Openings" },
    { id: "cover", label: "Cover" },
    { id: "post", label: "Post words" },
    { id: "ready", label: "Ready check" },
    { id: "results", label: "Results" },
    { id: "works", label: "What works" },
  ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            data-coach-tab={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setTab(t.id)}
            className={
              "rounded px-2 py-0.5 text-[11px] font-medium " +
              (tab === t.id ? "bg-sys-blue text-white" : "bg-sys-gray4 text-label-1")
            }
          >
            {t.label}
          </button>
        ))}
      </div>
      <div hidden={tab !== "hook"}>
        <HookReport />
      </div>
      {tab === "video" && <VideoReport />}
      {tab === "openings" && <OpeningVersions />}
      {tab === "cover" && <CoverPicker />}
      {tab === "post" && <PostPackage />}
      {tab === "ready" && <ReadyCheck />}
      {tab === "results" && <ResultsEntry />}
      {tab === "works" && <WhatWorks />}
    </div>
  );
}
