"use client";

import { useEffect, useRef, useState } from "react";
import { MoreHorizontal, Pencil, Copy, Trash2 } from "lucide-react";
import type { VideoProject } from "@/lib/models/project";
import { formatProjectSubtitle, projectLengthLabel } from "@/lib/projects/sidebarRules";
import { cx } from "@/lib/utils/cx";

export interface ProjectSidebarRowProps {
  project: VideoProject;
  thumbUrl?: string;
  active: boolean;
  now: number;
  onSelect: (project: VideoProject) => void;
  onRename: (project: VideoProject, name: string) => void;
  onDuplicate: (project: VideoProject) => void;
  onRequestDelete: (project: VideoProject) => void;
}

export function ProjectSidebarRow(props: ProjectSidebarRowProps) {
  const {
    project,
    thumbUrl,
    active,
    now,
    onSelect,
    onRename,
    onDuplicate,
    onRequestDelete,
  } = props;

  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(project.name);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const commit = () => {
    const next = draft.trim() || "Untitled reel";
    if (next !== project.name) {
      onRename(project, next);
    }
    setRenaming(false);
  };

  if (renaming) {
    return (
      <div className="group relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 min-h-9 transition-colors border-sys-blue/50 bg-sys-blue/15 text-white">
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              commit();
            } else if (e.key === "Escape") {
              setRenaming(false);
            }
          }}
          aria-label="Rename project"
          className="w-full rounded bg-sys-gray5 px-2 py-1 text-[13px] text-white border border-sys-blue focus:outline-none"
        />
      </div>
    );
  }

  const lengthLabel = projectLengthLabel(project);
  const subtitle = formatProjectSubtitle(project, now);

  return (
    <div
      className={cx(
        "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 min-h-9 transition-colors",
        active
          ? "bg-[#1d1f25] text-white"
          : "text-[#c6c8cf] hover:bg-white/5"
      )}
      data-project-row={project.id}
      data-project-active={active ? "true" : "false"}
      title={subtitle}
    >
      <button
        type="button"
        onClick={() => onSelect(project)}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
      >
        <div className="h-[22px] w-[22px] shrink-0 overflow-hidden rounded-[5px]">
          {thumbUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumbUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full border border-dashed border-[#4a4d57]" />
          )}
        </div>
        <span className="min-w-0 flex-1 truncate text-[13px]">
          {project.name}
        </span>
      </button>

      <div ref={menuRef} className="relative flex h-6 min-w-7 shrink-0 items-center justify-end">
        <span
          className={cx(
            "text-[12px] text-[#777a84] shrink-0",
            menuOpen ? "invisible" : "group-hover:invisible group-focus-within:invisible"
          )}
        >
          {lengthLabel}
        </span>
        <button
          type="button"
          aria-label="Project options"
          data-project-row-menu={project.id}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((v) => !v);
          }}
          className={cx(
            "absolute right-0 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-label-2 hover:bg-white/10 hover:text-white",
            menuOpen
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 focus:opacity-100 group-focus-within:opacity-100"
          )}
        >
          <MoreHorizontal size={15} />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 top-8 z-30 w-36 rounded-lg border border-white/10 bg-[#1c1c1f] p-1 shadow-xl"
          >
            <button
              type="button"
              role="menuitem"
              data-project-action="rename"
              onClick={() => {
                setDraft(project.name);
                setRenaming(true);
                setMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-white hover:bg-white/10"
            >
              <Pencil size={14} />
              Rename
            </button>
            <button
              type="button"
              role="menuitem"
              data-project-action="duplicate"
              onClick={() => {
                setMenuOpen(false);
                onDuplicate(project);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-white hover:bg-white/10"
            >
              <Copy size={14} />
              Duplicate
            </button>
            <button
              type="button"
              role="menuitem"
              data-project-action="delete"
              onClick={() => {
                setMenuOpen(false);
                onRequestDelete(project);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-sys-red hover:bg-white/10"
            >
              <Trash2 size={14} />
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
