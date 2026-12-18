"use client";
import { useEditor } from "@/store/editorStore";
import { useProject } from "./shared";
import { PanelHeader } from "@/components/ui/Panel";
import { CalmPanel, CalmGroup, CalmRow } from "@/components/ui/Calm";
import { Toggle } from "@/components/ui/Toggle";
import { CaptionColours, CaptionLooks, CaptionSizeSliders, CaptionWordOptions } from "./style/CaptionStyleSections";

export function StylePanel() {
  const project = useProject();
  const update = useEditor((s) => s.update);

  return (
    <>
      <PanelHeader
        title="Caption style"
        body={<p className="rf-read-note">Pick a look. It applies to every caption.</p>}
      />
      <CalmPanel>
        <CaptionLooks />
        <CalmRow id="style-adjust" title="Size and position" summary="Size, position, case">
          <CaptionSizeSliders />
          <CaptionWordOptions />
        </CalmRow>
        <CalmRow id="style-colours" title="Colours and extras" summary="Colours, emoji, speakers">
          <CaptionColours />
        </CalmRow>
        <CalmGroup>
          <Toggle checked={project.captions.visible} onChange={(v) => update((p) => void (p.captions.visible = v))} label="Show captions" />
        </CalmGroup>
      </CalmPanel>
    </>
  );
}
