"use client";

import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { useEditor } from "@/store/editorStore";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { FixConfirm } from "@/components/chat/FixConfirm";
import { titleBox } from "@/lib/coach/titleCoverCheck";
import { clearSpot } from "@/lib/coach/hookRules";
import type { TextOverlay } from "@/lib/models/project";

export function FixTitleSpot({ measures }: { measures: HookMeasures }) {
  const onYes = (): string | null => {
    if (activeMoment() !== null) return "Close the open moment first.";
    const s = useEditor.getState();
    if (!s.project) return "Open a project first.";

    const project = s.project;
    const faces = measures.titleCover?.faces ?? [];

    const overlays = project.overlays.filter(
      (o): o is TextOverlay => o.kind === "text" && o.text.trim() !== "" && o.start < 3
    );

    const updates: { id: string; newY: number }[] = [];
    let hasError = false;

    for (const overlay of overlays) {
      const rectAt = (y: number) => titleBox(project, { ...overlay, y }, overlay.start);
      const currentRect = rectAt(overlay.y);

      // Check if current rect covers any face
      let coversAny = false;
      for (const face of faces) {
        const rect = currentRect;
        if (rect.x < face.x + face.w && rect.x + rect.w > face.x &&
            rect.y < face.y + face.h && rect.y + rect.h > face.y) {
            coversAny = true;
            break;
        }
      }
      
      if (!coversAny) continue;

      const newY = clearSpot(rectAt, overlay.y, faces);
      if (newY === null) {
        hasError = true;
        break;
      }
      updates.push({ id: overlay.id, newY });
    }

    if (hasError) {
      return "No clear spot at this size. Make the title smaller, then press Measure again.";
    }

    if (updates.length === 0) {
      return null;
    }

    s.update((draft) => {
      for (const update of updates) {
        const overlay = draft.overlays.find((o) => o.id === update.id);
        if (overlay && overlay.kind === "text") {
          const oldY = overlay.y;
          const newY = update.newY;
          const delta = newY - oldY;
          
          overlay.y = newY;
          
          // Check for position keyframes (track)
          if (overlay.track && overlay.track.keyframes.length) {
            for (const kf of overlay.track.keyframes) {
              kf.y += delta;
            }
          }
        }
      }
    });
    s.seek(0);
    return null;
  };

  return (
    <FixConfirm
      summary="Move my title off my face"
      onYes={onYes}
      doneText="Done. Your title is moved. Press Measure again to check."
    />
  );
}
