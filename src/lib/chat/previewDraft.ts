import { create } from "zustand";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { applyChanges } from "@/lib/chat/applyChanges";
import { doneInfo } from "@/lib/chat/doneInfo";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import type { VideoProject } from "@/lib/models/project";

interface PreviewState {
  draft: VideoProject | null;
  changes: PlannedChange[] | null;
  planId: number | null;
}

export const useChatPreview = create<PreviewState>(() => ({
  draft: null,
  changes: null,
  planId: null,
}));

let running = false;
let realProject: VideoProject | null = null;
let rememberedTime = 0;
let unsubscribe: (() => void) | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;
let pointerdownHandler: ((e: PointerEvent) => void) | null = null;

export function previewStart(spot: number | null): number {
  if (spot === null) {
    return 0;
  }
  return Math.max(0, spot - 2);
}

function beginPreview(draft: VideoProject, changes: PlannedChange[] | null, planId: number | null): boolean {
  const state = useEditor.getState();
  const project = state.project;
  if (!project) {
    return false;
  }

  realProject = project;
  rememberedTime = state.currentTime;

  const assetUrls = state.assetUrls;
  const spot = doneInfo(project, draft).spot;
  const startAt = previewStart(spot);

  engine.pause();
  engine.setProject(draft, assetUrls);
  useChatPreview.setState({ draft, changes, planId });
  engine.seek(startAt);
  engine.play();

  running = true;

  unsubscribe = useEditor.subscribe((s) => {
    if (s.project !== realProject) {
      stopPreview();
    }
  });

  keydownHandler = (e: KeyboardEvent) => {
    if (e.code !== "Space") {
      stopPreview();
    }
  };
  window.addEventListener("keydown", keydownHandler, true);

  pointerdownHandler = (e: PointerEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target || !target.closest("[data-chat-preview]")) {
      stopPreview();
    }
  };
  window.addEventListener("pointerdown", pointerdownHandler, true);

  return true;
}

export function startPreview(changes: PlannedChange[]): boolean {
  if (running) {
    stopPreview();
  }

  const state = useEditor.getState();
  const project = state.project;
  if (!project) {
    return false;
  }

  let draft: VideoProject;
  try {
    draft = structuredClone(project);
    applyChanges(draft, changes);
  } catch {
    realProject = null;
    return false;
  }

  return beginPreview(draft, changes, null);
}

/** Plays `draft` (a changed copy of the open project) as a preview. `planId` is the chat message the plan belongs to. */
export function startPlanPreview(planId: number, draft: VideoProject): boolean {
  if (running) {
    stopPreview();
  }

  return beginPreview(draft, null, planId);
}

export function stopPreview(): void {
  if (!running) {
    return;
  }

  running = false;

  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
  if (keydownHandler) {
    window.removeEventListener("keydown", keydownHandler, true);
    keydownHandler = null;
  }
  if (pointerdownHandler) {
    window.removeEventListener("pointerdown", pointerdownHandler, true);
    pointerdownHandler = null;
  }

  engine.pause();

  const state = useEditor.getState();
  const project = state.project;
  if (project) {
    engine.setProject(project, state.assetUrls);
    engine.seek(rememberedTime);
    useEditor.getState().setTime(rememberedTime);
  }

  useChatPreview.setState({ draft: null, changes: null, planId: null });
  realProject = null;
}
