"use client";
import { PHONE_BUTTON_SLOT } from "@/components/phone/PhonePanel";
import { CHAT_BUTTON_SLOT } from "@/components/chat/ReelChatButton";
import { TitlePanelButton } from "@/components/chat/TitlePanel";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronDown, Undo2, Redo2, Upload, Share, Pencil, RefreshCw, Clapperboard, ArrowLeft, Check, Loader2, History, AlertTriangle, Mic, MessageSquare, PanelBottom, PanelLeft } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { useMomentActive } from "@/components/timeline/useActiveMoment";
import { useImportClips } from "@/components/panels/useImportClips";
import { importVideo, updateProjectThumbnail } from "@/lib/media/import";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Toggle } from "@/components/ui/Toggle";
import { VersionsModal } from "./VersionsModal";
import { RevoiceModal } from "./RevoiceModal";
import { cx } from "@/lib/utils/cx";
import { reelsHref } from "@/lib/edit/reelPlatform";
import { useReelChat } from "@/lib/chat/chatStore";
import { chatAvailable } from "@/lib/chat/chatBridge";
import { inDesktopApp } from "@/lib/ai/keyGate";
import { useProjectsSidebar } from "@/lib/projects/sidebarStore";

/** Keeps a link from leaving the editor while a Make reels run is going. */
function stayForReelRun(e: { preventDefault(): void }) {
  if (useEditor.getState().holdForReelRun()) e.preventDefault();
}

export function TopBar() {
  const project = useEditor((s) => s.project)!;
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  // Undo and redo of the project would change the clips under an open Recap moment: they wait until it is done.
  const momentActive = useMomentActive();
  const saveState = useEditor((s) => s.saveState);
  const journalFailed = useEditor((s) => s.journalFailed);
  const { undo, redo, update, setTool, saveNow } = useEditor.getState();
  const { onFiles, busy } = useImportClips();
  const fileRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [revoiceOpen, setRevoiceOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [keepCaptions, setKeepCaptions] = useState(false);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [replaceError, setReplaceError] = useState<string | null>(null);
  
  const composerOpen = useReelChat((s) => s.composerOpen);
  const toggleComposer = useReelChat((s) => s.toggleComposer);
  const available = useSyncExternalStore(() => () => {}, chatAvailable, () => false);
  const timelineCollapsed = useEditor((s) => s.timelineCollapsed);
  const setTimelineCollapsed = useEditor((s) => s.setTimelineCollapsed);
  const desktopApp = useSyncExternalStore(() => () => {}, inDesktopApp, () => false);
  const sidebarOpen = useProjectsSidebar((s) => s.open);
  const toggleSidebar = useProjectsSidebar((s) => s.toggle);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", key);
    };
  }, [menuOpen]);
  /** Swaps the whole video for a new file: one clip, same name/format/music/text; captions cleared unless kept. */
  const replaceVideo = async () => {
    if (!replaceFile) return;
    setReplaceError(null);
    setReplacing(`Reading ${replaceFile.name}`);
    try {
      const { clip, assetId, blob } = await importVideo(replaceFile, project.id, (m) => setReplacing(m));
      useEditor.getState().registerAsset(assetId, blob);
      update((p) => {
        const old = p.clips[0];
        p.clips = [{ ...clip, ...(old ? { background: old.background, look: old.look ?? null } : {}) }];
        if (!keepCaptions) p.cues = [];
      });
      updateProjectThumbnail(project.id, blob, Math.min(1, clip.duration / 2));
      useEditor.getState().setNotice(`Replaced the video with ${replaceFile.name}${keepCaptions ? "" : " and cleared the captions"}. Undo brings the old one back.`);
      setReplaceFile(null);
    } catch (e) {
      setReplaceError(e instanceof Error ? e.message : String(e));
    } finally {
      setReplacing(null);
    }
  };
  const [name, setName] = useState(project.name);
  const [prevName, setPrevName] = useState(project.name);
  if (prevName !== project.name) {
    setPrevName(project.name);
    setName(project.name);
  }
  const openRename = () => {
    setName(project.name);
    setEditing(true);
  };
  const commitName = () => {
    const n = name.trim() || "Untitled reel";
    if (n !== project.name) update((p) => void (p.name = n));
    setName(n);
    setEditing(false);
  };

  const handleComposerToggle = () => {
    if (!composerOpen) {
      useReelChat.getState().setOpen(true, { quiet: true });
    }
    toggleComposer();
  };

  return (
    <header className="-mx-2.5 -mt-2.5 mb-0.5 flex h-[56px] shrink-0 items-center gap-3 border-b border-white/10 bg-[#141416] px-[16px]" data-top-bar>
      <div className="flex min-w-0 items-center gap-[10px]">
        {desktopApp && (
          <button
            type="button"
            onClick={toggleSidebar}
            data-sidebar-toggle
            aria-label={sidebarOpen ? "Hide projects pane" : "Show projects pane"}
            aria-pressed={sidebarOpen}
            title={sidebarOpen ? "Hide projects pane" : "Show projects pane"}
            className={cx(
              "grid h-[40px] w-[40px] shrink-0 place-items-center rounded-[10px] border border-white/5 text-white hover:bg-sys-gray4",
              sidebarOpen ? "bg-sys-blue/25 border-sys-blue/40" : "bg-sys-gray5",
            )}
          >
            <PanelLeft size={18} />
          </button>
        )}
        <Link href="/" onClick={stayForReelRun} className="flex h-[40px] shrink-0 items-center gap-2 rounded-[10px] border border-white/5 bg-sys-gray5 px-[14px] text-[14px] font-semibold text-white hover:bg-sys-gray4" title="All projects" data-projects-link>
          <ArrowLeft size={17} /> Projects
        </Link>
        <span className="h-[24px] w-px shrink-0 bg-white/10" />
        {editing ? (
          <input
            autoFocus
            className="h-[40px] w-[300px] rounded-[10px] border border-sys-blue bg-sys-gray5 px-[10px] text-[19px] font-bold focus:outline-none"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitName();
              if (e.key === "Escape") {
                setName(project.name);
                setEditing(false);
              }
            }}
            aria-label="Project name"
          />
        ) : (
          <button type="button" className="group flex min-w-0 items-center gap-2 rounded-[10px] px-1.5 py-1 hover:bg-white/5" onClick={openRename} title="Rename" data-project-title>
            <span className="truncate text-[19px] font-bold tracking-tight">{project.name}</span>
            <Pencil size={15} className="shrink-0 text-label-2 opacity-0 transition-opacity group-hover:opacity-100" />
          </button>
        )}
        <span className="flex shrink-0 items-center gap-1 text-[12.5px] text-label-2" aria-live="polite" data-save-state={saveState}>
          {saveState === "saved" ? (
            <>
              <Check size={14} className="text-sys-green" /> Saved
            </>
          ) : saveState === "saving" ? (
            <>
              <Loader2 size={14} className="animate-spin" /> Saving…
            </>
          ) : saveState === "error" ? (
            <>
              <AlertTriangle size={14} className="text-sys-orange" />
              <span className="text-sys-orange">Couldn’t save — retrying</span>
              <button
                type="button"
                className="rounded-[6px] border border-sys-orange/40 px-[6px] py-[1px] text-[11.5px] font-semibold text-sys-orange hover:bg-sys-orange/15"
                onClick={() => saveNow()}
                data-retry-save
              >
                Retry now
              </button>
            </>
          ) : (
            <>Unsaved</>
          )}
        </span>
        {journalFailed && (
          <span className="flex shrink-0 items-center gap-1 text-[11.5px] text-sys-orange" data-journal-warning>
            <AlertTriangle size={13} /> Offline backup is full — keep this tab open until it says Saved
          </span>
        )}
        {project.sourceProjectId && (
          <Link href={reelsHref(project.sourceProjectId, project.reel?.platform)} onClick={stayForReelRun} className="flex h-[36px] shrink-0 items-center gap-1.5 rounded-[10px] bg-sys-pink/15 px-[12px] text-[13px] font-semibold text-sys-pink hover:bg-sys-pink/25" title="Back to the source video and the list of all its reels" data-back-to-source>
            <ArrowLeft size={15} /> All reels
          </Link>
        )}
        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            className={cx("flex h-[40px] items-center gap-1.5 rounded-[10px] px-[12px] text-[14px] font-semibold text-white hover:bg-sys-gray5", menuOpen && "bg-sys-gray5")}
            title="Project menu"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            data-project-menu
          >
            Project <ChevronDown size={16} className={cx("text-label-2 transition-transform", menuOpen && "rotate-180")} />
          </button>
          {menuOpen && (
            <div role="menu" className="card absolute left-0 top-[48px] z-40 w-[260px] p-1.5 text-[14px]">
              <button type="button" role="menuitem" className="flex w-full items-center gap-[10px] rounded-lg px-[10px] py-[8px] text-left hover:bg-sys-gray4" onClick={() => (setMenuOpen(false), openRename())}>
                <Pencil size={16} /> Rename video
              </button>
              <button type="button" role="menuitem" className="flex w-full items-center gap-[10px] rounded-lg px-[10px] py-[8px] text-left hover:bg-sys-gray4" onClick={() => (setMenuOpen(false), replaceRef.current?.click())}>
                <RefreshCw size={16} /> Replace entire video
              </button>
              <button type="button" role="menuitem" className="flex w-full items-center gap-[10px] rounded-lg px-[10px] py-[8px] text-left hover:bg-sys-gray4 disabled:opacity-50" disabled={!project.clips.length} onClick={() => (setMenuOpen(false), useEditor.getState().requestReels())}>
                <Clapperboard size={16} /> Make reels
              </button>
              {project.documentary && (
                <button type="button" role="menuitem" className="flex w-full items-center gap-[10px] rounded-lg px-[10px] py-[8px] text-left hover:bg-sys-gray4" onClick={() => (setMenuOpen(false), setRevoiceOpen(true))} data-revoice-open>
                  <Mic size={16} /> Change narrator voice…
                </button>
              )}
              <button type="button" role="menuitem" className="flex w-full items-center gap-[10px] rounded-lg px-[10px] py-[8px] text-left hover:bg-sys-gray4" onClick={() => (setMenuOpen(false), setVersionsOpen(true))} data-versions-open>
                <History size={16} /> Saved versions…
              </button>
            </div>
          )}
        </div>
        <input ref={replaceRef} type="file" accept="video/*" className="hidden" onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) {
            setKeepCaptions(false);
            setReplaceError(null);
            setReplaceFile(f);
          }
        }} />
        <VersionsModal open={versionsOpen} onClose={() => setVersionsOpen(false)} />
        <RevoiceModal open={revoiceOpen} onClose={() => setRevoiceOpen(false)} />
        <Modal open={!!replaceFile} onClose={() => !replacing && setReplaceFile(null)} title="Replace entire video?">
          <p className="text-sm text-label-2">
            “{replaceFile?.name}” becomes the only clip in <b className="text-white">{project.name}</b>. The name, frame format, music, text and stickers stay. Undo brings the old video back.
          </p>
          <div className="mt-3">
            <Toggle checked={keepCaptions} onChange={setKeepCaptions} label="Keep the captions" description="They were timed to the old audio; off clears them so you can generate new ones" />
          </div>
          {replaceError && <p className="mt-2 text-[11px] text-sys-red">{replaceError}</p>}
          <div className="mt-4 flex items-center justify-end gap-2">
            {replacing && <span className="mr-auto text-[11px] text-label-2">{replacing}</span>}
            <Button variant="ghost" onClick={() => setReplaceFile(null)} disabled={!!replacing}>
              Cancel
            </Button>
            <Button variant="primary" onClick={replaceVideo} disabled={!!replacing}>
              Replace
            </Button>
          </div>
        </Modal>
        <span className="h-[24px] w-px shrink-0 bg-white/10" />
        <Button variant="ghost" size="iconBar" onClick={undo} disabled={!canUndo || momentActive} title={momentActive ? "Finish editing the moment first" : "Undo (⌘Z)"} aria-label="Undo">
          <Undo2 size={18} />
        </Button>
        <Button variant="ghost" size="iconBar" onClick={redo} disabled={!canRedo || momentActive} title={momentActive ? "Finish editing the moment first" : "Redo (⇧⌘Z)"} aria-label="Redo">
          <Redo2 size={18} />
        </Button>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-[10px]">
        <input ref={fileRef} type="file" accept="video/*,image/*" multiple className="hidden" onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }} />
        <Button variant="secondary" size="bar" onClick={() => fileRef.current?.click()} disabled={busy}>
          <Upload size={17} /> Import clips
        </Button>
        <Button variant="primary" size="bar" onClick={() => setTool("export")}>
          <Share size={17} /> Export video
        </Button>
        <button
          type="button"
          onClick={() => setTimelineCollapsed(!timelineCollapsed)}
          aria-pressed={!timelineCollapsed}
          aria-label={timelineCollapsed ? "Show the timeline" : "Hide the timeline"}
          title={timelineCollapsed ? "Show timeline" : "Hide timeline"}
          data-timeline-toggle
          className={`card flex h-[38px] w-[38px] shrink-0 items-center justify-center text-label-2 hover:text-white ${timelineCollapsed ? "" : "ring-2 ring-sys-blue"}`}
        >
          <PanelBottom size={18} />
        </button>
        <TitlePanelButton />
        {/* The phone button, in the desktop app (PhonePanel puts it here). */}
        <div id={PHONE_BUTTON_SLOT} className="contents" />
        {available && (
          <button
            type="button"
            onClick={handleComposerToggle}
            aria-pressed={composerOpen}
            aria-label={composerOpen ? "Hide the chat box" : "Show the chat box"}
            title="Chat box"
            data-composer-toggle
            className={`card flex h-[38px] w-[38px] shrink-0 items-center justify-center text-label-2 hover:text-white ${composerOpen ? "ring-2 ring-sys-blue" : ""}`}
          >
            <MessageSquare size={18} />
          </button>
        )}
        {/* The AI chat button (ReelChatButton puts it here). */}
        <div id={CHAT_BUTTON_SLOT} className="contents" />
      </div>
    </header>
  );
}
