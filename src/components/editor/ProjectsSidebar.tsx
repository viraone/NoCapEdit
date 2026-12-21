"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Plus, PanelLeftClose } from "lucide-react";
import type { VideoProject } from "@/lib/models/project";
import { useEditor } from "@/store/editorStore";
import { inDesktopApp } from "@/lib/ai/keyGate";
import { useProjectsSidebar } from "@/lib/projects/sidebarStore";
import { ProjectSidebarRow } from "@/components/editor/ProjectSidebarRow";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { nowMs } from "@/lib/utils/time";

export function ProjectsSidebar() {
  const desktop = useSyncExternalStore(() => () => {}, inDesktopApp, () => false);
  const router = useRouter();
  const openProject = useEditor((s) => s.project);
  const open = useProjectsSidebar((s) => s.open);
  const projects = useProjectsSidebar((s) => s.projects);
  const thumbs = useProjectsSidebar((s) => s.thumbs);
  const init = useProjectsSidebar((s) => s.init);
  const setOpen = useProjectsSidebar((s) => s.setOpen);
  const refresh = useProjectsSidebar((s) => s.refresh);

  const [refusedReason, setRefusedReason] = useState<string | null>(null);
  const [pendingSwitch, setPendingSwitch] = useState<{
    targetId: string | "new";
    what: string;
    closeMoment: boolean;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<VideoProject | null>(null);

  useEffect(() => {
    if (desktop) {
      init();
    }
  }, [desktop, init]);

  useEffect(() => {
    if (desktop && openProject?.id) {
      void refresh();
    }
  }, [
    desktop,
    openProject?.id,
    openProject?.name,
    openProject?.clips.length,
    openProject?.updatedAt,
    refresh,
  ]);

  if (!desktop || !open) {
    return null;
  }

  const performSwitch = async (
    targetId: string | "new",
    opts: { stopRunning?: boolean; closeMoment?: boolean }
  ) => {
    const store = useProjectsSidebar.getState();
    await store.prepareSwitch(opts);
    if (targetId === "new") {
      const newId = await store.createNewProject();
      router.push(`/editor?id=${newId}`);
    } else {
      router.push(`/editor?id=${targetId}`);
    }
  };

  const requestSwitch = (targetId: string | "new") => {
    const decision = useProjectsSidebar.getState().checkSwitch(targetId);
    if (decision.kind === "noop") {
      return;
    }
    if (decision.kind === "refuse") {
      setRefusedReason(decision.reason);
      return;
    }
    if (decision.kind === "confirm") {
      setPendingSwitch({
        targetId,
        what: decision.what,
        closeMoment: decision.closeMoment,
      });
      return;
    }
    void performSwitch(targetId, { closeMoment: decision.closeMoment });
  };

  const doDelete = async (p: VideoProject) => {
    setConfirmDelete(null);
    if (p.id === openProject?.id) {
      const decision = useProjectsSidebar.getState().checkSwitch("__delete__");
      if (decision.kind === "refuse") {
        setRefusedReason(decision.reason);
        return;
      }
      await useProjectsSidebar.getState().prepareSwitch({
        stopRunning: decision.kind === "confirm",
        closeMoment:
          decision.kind === "allow" || decision.kind === "confirm"
            ? decision.closeMoment
            : false,
      });
    }
    const nextId = await useProjectsSidebar.getState().deleteById(p.id);
    if (p.id === openProject?.id) {
      router.push(nextId ? `/editor?id=${nextId}` : "/");
    }
  };

  const doDuplicate = async (p: VideoProject) => {
    await useProjectsSidebar.getState().duplicateById(p);
  };

  const doRename = async (p: VideoProject, name: string) => {
    await useProjectsSidebar.getState().renameProject(p.id, name);
  };

  const now = nowMs();

  return (
    <aside
      data-projects-sidebar
      aria-label="Projects"
      className="flex w-[232px] shrink-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#141416]"
    >
      <div className="flex items-center gap-1.5 border-b border-white/10 p-2">
        <button
          type="button"
          data-sidebar-new
          onClick={() => requestSwitch("new")}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sys-blue px-2.5 py-2 text-[13px] font-semibold text-white hover:bg-sys-blue/90"
        >
          <Plus size={15} /> New project
        </button>
        <button
          type="button"
          data-sidebar-hide
          aria-label="Hide projects pane"
          title="Hide projects pane"
          onClick={() => setOpen(false)}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-sys-gray5 text-label-2 hover:bg-sys-gray4 hover:text-white"
        >
          <PanelLeftClose size={16} />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-1.5">
        {projects.map((p) => (
          <ProjectSidebarRow
            key={p.id}
            project={p}
            thumbUrl={thumbs[p.id]}
            active={p.id === openProject?.id}
            now={now}
            onSelect={(proj) => requestSwitch(proj.id)}
            onRename={doRename}
            onDuplicate={(proj) => void doDuplicate(proj)}
            onRequestDelete={(proj) => setConfirmDelete(proj)}
          />
        ))}
        {projects.length === 0 && (
          <p className="px-2 py-4 text-center text-[12px] text-label-3">
            No projects yet.
          </p>
        )}
      </div>

      <Modal
        open={!!refusedReason}
        onClose={() => setRefusedReason(null)}
        title="Cannot switch right now"
      >
        <p className="text-sm text-label-2">{refusedReason}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setRefusedReason(null)}>OK</Button>
        </div>
      </Modal>

      <Modal
        open={!!pendingSwitch}
        onClose={() => setPendingSwitch(null)}
        title="Work is still running"
      >
        <p className="text-sm text-label-2">
          {pendingSwitch?.what} is still running. Stay here to let it finish, or
          stop it and switch projects.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setPendingSwitch(null)}>
            Stay
          </Button>
          <Button
            variant="danger"
            data-sidebar-stop-switch
            onClick={() => {
              if (!pendingSwitch) {
                return;
              }
              const t = pendingSwitch;
              setPendingSwitch(null);
              void performSwitch(t.targetId, {
                stopRunning: true,
                closeMoment: t.closeMoment,
              });
            }}
          >
            Stop and switch
          </Button>
        </div>
      </Modal>

      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Delete project?"
      >
        <p className="text-sm text-label-2">
          “{confirmDelete?.name}” and its imported media will be removed from
          this device. This cannot be undone.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
            Keep
          </Button>
          <Button
            variant="danger"
            data-sidebar-confirm-delete
            onClick={() => confirmDelete && void doDelete(confirmDelete)}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </aside>
  );
}
