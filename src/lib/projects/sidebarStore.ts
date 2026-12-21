import { create } from "zustand";
import { createProject, type VideoProject } from "@/lib/models/project";
import { FRAME_FORMATS } from "@/lib/models/formats";
import { listProjects, getProject, saveProject, deleteProject, duplicateProject, getProjectThumb, requestPersistentStorage } from "@/lib/storage/db";
import { uid } from "@/lib/utils/id";
import { inDesktopApp } from "@/lib/ai/keyGate";
import { useEditor, flushSave } from "@/store/editorStore";
import { usePhone } from "@/lib/phone/phoneStore";
import { busyJobs } from "@/lib/utils/busy";
import { jobNames } from "@/lib/chat/jobs";
import { stopNow } from "@/lib/chat/runJobs";
import { getCleanJob } from "@/lib/audio/cleanJob";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { useRecap } from "@/lib/recap/recapStore";
import { useReelTiles } from "@/lib/reels/tilesStore";
import { usePastedPicture } from "@/lib/chat/pastedPicture";
import { useChatPost } from "@/lib/phone/chatPost";
import { useChatPointer } from "@/lib/chat/pointer";
import { useVoiceDraft } from "@/lib/chat/voiceInput";
import { useTimelinePick } from "@/lib/coach/timelinePickStore";
import { sortProjects, readSidebarOpen, writeSidebarOpen, decideProjectSwitch, type SwitchDecision } from "@/lib/projects/sidebarRules";

interface ProjectsSidebarState {
  open: boolean;
  hydrated: boolean;
  projects: VideoProject[];
  thumbs: Record<string, string>;
  loadingList: boolean;
  init: () => void;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  refresh: () => Promise<void>;
  checkSwitch: (targetProjectId: string) => SwitchDecision;
  prepareSwitch: (opts?: { stopRunning?: boolean; closeMoment?: boolean }) => Promise<void>;
  createNewProject: () => Promise<string>;
  renameProject: (id: string, rawName: string) => Promise<void>;
  duplicateById: (p: VideoProject) => Promise<string | null>;
  deleteById: (id: string) => Promise<string | null>;
}

export const useProjectsSidebar = create<ProjectsSidebarState>((set, get) => ({
  open: false,
  hydrated: false,
  projects: [],
  thumbs: {},
  loadingList: false,

  init: () => {
    if (typeof window === "undefined") {
      return;
    }
    if (!get().hydrated) {
      set({ open: readSidebarOpen(window.innerWidth), hydrated: true });
    }
    void get().refresh();
  },

  setOpen: (open: boolean) => {
    writeSidebarOpen(open);
    set({ open, hydrated: true });
  },

  toggle: () => {
    get().setOpen(!get().open);
  },

  refresh: async () => {
    set({ loadingList: true });
    const list = sortProjects(await listProjects());
    const nextThumbs: Record<string, string> = {};
    for (const p of list) {
      const t = await getProjectThumb(p.id);
      if (t) {
        nextThumbs[p.id] = URL.createObjectURL(t.blob);
      }
    }
    const oldThumbs = get().thumbs;
    for (const url of Object.values(oldThumbs)) {
      URL.revokeObjectURL(url);
    }
    set({ projects: list, thumbs: nextThumbs, loadingList: false });
  },

  checkSwitch: (targetProjectId: string): SwitchDecision => {
    const editor = useEditor.getState();
    const phone = usePhone.getState();
    return decideProjectSwitch({
      currentProjectId: editor.project?.id ?? null,
      targetProjectId,
      instagramRun: phone.instagramRun,
      busyCount: busyJobs(),
      chatJobNames: jobNames(),
      reelRun: editor.reelRun,
      cleaningAudio: getCleanJob() !== null,
      phoneRendering: phone.rendering,
      momentOpen: activeMoment() !== null,
    });
  },

  prepareSwitch: async (opts?: { stopRunning?: boolean; closeMoment?: boolean }) => {
    if (opts?.stopRunning) {
      stopNow();
      useEditor.getState().setReelRun(false);
    }
    if (opts?.closeMoment) {
      useRecap.getState().closeMoment();
    }
    useReelTiles.getState().setShown(false);
    usePastedPicture.getState().forget();
    useChatPointer.getState().clear();
    useTimelinePick.getState().clear();
    useVoiceDraft.getState().setSpoken(false);
    useChatPost.getState().drop();
    await flushSave();
  },

  createNewProject: async (): Promise<string> => {
    const presetId = inDesktopApp() ? "tiktok" : "yt-landscape";
    const preset = FRAME_FORMATS.find((f) => f.id === presetId) ?? FRAME_FORMATS[0];
    const project = createProject({ name: "Untitled reel", formatId: preset.id });
    await saveProject(project);
    await requestPersistentStorage();
    await get().refresh();
    return project.id;
  },

  renameProject: async (id: string, rawName: string): Promise<void> => {
    const name = rawName.trim() || "Untitled reel";
    const editor = useEditor.getState();
    if (editor.project && editor.project.id === id) {
      if (editor.project.name !== name) {
        editor.update((p) => {
          p.name = name;
        });
        await flushSave();
      }
    } else {
      const p = await getProject(id);
      if (p && p.name !== name) {
        await saveProject({ ...p, name, updatedAt: Date.now() });
      }
    }
    await get().refresh();
  },

  duplicateById: async (p: VideoProject): Promise<string | null> => {
    const copy = await duplicateProject(p.id, uid("proj"), `${p.name} (copy)`);
    await get().refresh();
    return copy ? copy.id : null;
  },

  deleteById: async (id: string): Promise<string | null> => {
    await deleteProject(id);
    await get().refresh();
    const remaining = get().projects;
    return remaining.length > 0 ? remaining[0].id : null;
  },
}));
