"use client";
import { useState } from "react";
import { useProject } from "@/components/panels/shared";
import { useEditor } from "@/store/editorStore";
import { Toggle } from "@/components/ui/Toggle";
import { CalmPanel } from "@/components/ui/Calm";
import { CaptionLooks, CaptionSizeSliders, CaptionWordOptions, CaptionColours } from "@/components/panels/style/CaptionStyleSections";

type Tab = "looks" | "size" | "colour";

export function CaptionStyleTabs() {
  const project = useProject();
  const update = useEditor((s) => s.update);
  const [tab, setTab] = useState<Tab>("looks");
  const [shown, setShown] = useState(true);

  if (!project) return null;

  const cueCount = project.cues.length;
  const bannerText = cueCount === 1
    ? "Everything below changes every caption"
    : `Everything below changes all ${cueCount} captions`;

  const selectTab = (next: Tab) => {
    setTab(next);
    setShown(true);
  };

  const toggleShown = () => {
    setShown((s) => !s);
  };

  return (
    <div className="px-3 pb-2">
      <div className="sticky top-0 z-10 bg-coach-raise py-1">
      <div
        data-testid="caption-style-banner"
        className="flex items-center justify-between gap-2 rounded-md bg-amber-500/15 px-2 py-1.5 text-[12px] text-amber-200"
      >
        <span>{bannerText}</span>
        <div className="w-48 shrink-0 whitespace-nowrap">
          <Toggle
            label="Show captions"
            checked={project.captions.visible}
            onChange={(v) => update((p) => void (p.captions.visible = v))}
          />
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          data-testid="caption-tab-looks"
          aria-selected={tab === "looks"}
          onClick={() => selectTab("looks")}
          className="rounded-md border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[12px] text-white aria-selected:border-sys-blue aria-selected:bg-sys-blue"
        >
          Looks
        </button>
        <button
          type="button"
          data-testid="caption-tab-size"
          aria-selected={tab === "size"}
          onClick={() => selectTab("size")}
          className="rounded-md border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[12px] text-white aria-selected:border-sys-blue aria-selected:bg-sys-blue"
        >
          Size and place
        </button>
        <button
          type="button"
          data-testid="caption-tab-colour"
          aria-selected={tab === "colour"}
          onClick={() => selectTab("colour")}
          className="rounded-md border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[12px] text-white aria-selected:border-sys-blue aria-selected:bg-sys-blue"
        >
          Colour and words
        </button>
        <button
          type="button"
          data-testid="caption-style-collapse"
          onClick={toggleShown}
          className="ml-auto rounded-md border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[12px] text-white"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      </div>
      {shown ? (
        <div className="mt-2">
          <CalmPanel>
            <div className="flex flex-col gap-2 p-2">
              {tab === "looks" ? <CaptionLooks /> : null}
              {tab === "size" ? <CaptionSizeSliders /> : null}
              {tab === "colour" ? (
                <>
                  <CaptionWordOptions />
                  <CaptionColours />
                </>
              ) : null}
            </div>
          </CalmPanel>
        </div>
      ) : null}
    </div>
  );
}
