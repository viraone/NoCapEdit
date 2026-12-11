"use client";
import "@/lib/coach/coverFonts"; // registers the cover-only fonts titles can use
import { useEffect, useState } from "react";
import { CaseSensitive, X } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { useReelChat } from "@/lib/chat/chatStore";
import { useTitlePanel } from "@/lib/coach/titlePanelStore";
import { titleBySelection, applyDefaultTitleStyle } from "@/lib/coach/titleEdit";
import { clearTitleY, addTitleAt } from "@/lib/coach/titlePlace";
import { createTextOverlay } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { cx } from "@/lib/utils/cx";
import { TitleEditCard } from "@/components/chat/TitleEditCard";

export function TitlePanelButton() {
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const open = useTitlePanel((s) => s.open);
  const setOpen = useTitlePanel((s) => s.setOpen);

  const titleId = (project ? titleBySelection(project, selection) : null)?.id ?? null;

  useEffect(() => {
    if (titleId && useReelChat.getState().open) {
      useTitlePanel.getState().setOpen(true);
    }
  }, [titleId]);

  if (!project) return null;

  const onClick = () => {
    if (open) {
      setOpen(false);
      useEditor.getState().select(null);
      return;
    }
    setOpen(true);
    if (!titleBySelection(project, selection)) {
      const first = project.overlays.find((o) => o.kind === "text" && o.variant === "title");
      if (first) useEditor.getState().select({ kind: "overlay", id: first.id });
    }
  };

  return (
    <button
      type="button"
      data-title-panel-open={open}
      aria-label="Your title"
      title="Your title"
      onClick={onClick}
      className={cx(
        "card flex h-[38px] w-[38px] shrink-0 items-center justify-center text-label-2 hover:text-white",
        open && "ring-2 ring-sys-blue",
      )}
    >
      <CaseSensitive size={18} />
    </button>
  );
}

export function TitlePanel() {
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const open = useTitlePanel((s) => s.open);
  const setOpen = useTitlePanel((s) => s.setOpen);
  const [adding, setAdding] = useState(false);

  if (!open || !project) return null;

  const overlay = titleBySelection(project, selection);
  const duration = layoutClips(project.clips).reduce((max, l) => Math.max(max, l.end), 0);
  const hasTitleOverlay = project.overlays.some((o) => o.kind === "text" && o.variant === "title");

  const close = () => {
    setOpen(false);
    useEditor.getState().select(null);
  };

  const addTitle = async () => {
    if (adding) return;
    const s = useEditor.getState();
    if (!s.project) return;
    const projectBefore = s.project;
    setAdding(true);
    try {
      const o = createTextOverlay("title", 0, Math.min(5, duration));
      applyDefaultTitleStyle(o);
      o.y = 0.32;
      o.x = 0.5;
      const add = (d: typeof s.project) => {
        d!.overlays.push(structuredClone(o));
      };
      const measure = (d: typeof s.project) => {
        const m = structuredClone(o);
        m.text = "Your title\nYour title";
        d!.overlays.push(m);
      };
      const y = await clearTitleY(s.project, s.assetUrls, measure);
      const s2 = useEditor.getState();
      if (s2.project !== projectBefore) return;
      s2.update((draft) => addTitleAt(draft, add, y));
      s2.select({ kind: "overlay", id: o.id });
    } finally {
      setAdding(false);
    }
  };

  return (
    <aside
      data-title-panel
      className="flex w-[340px] shrink-0 flex-col overflow-hidden rounded-xl border border-coach-edge bg-coach-card text-[12px] text-white"
    >
      <div className="flex items-center justify-between border-b border-coach-edge px-3 py-2">
        <span className="font-medium">Your title</span>
        <button type="button" aria-label="Close title panel" onClick={close} className="text-label-2 hover:text-white">
          <X size={16} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {overlay ? (
          <TitleEditCard />
        ) : hasTitleOverlay ? (
          <p className="text-coach-mute">Click a title on the video.</p>
        ) : (
          <>
            <p className="text-coach-mute">No title yet.</p>
            <button
              type="button"
              disabled={adding}
              onClick={addTitle}
              className="mt-2 rounded-lg border border-coach-edge bg-coach-bg px-2.5 py-1 text-[12px] text-white hover:text-white"
            >
              {adding ? "Looking for the face…" : "Add a title"}
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
