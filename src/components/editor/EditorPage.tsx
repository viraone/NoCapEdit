"use client";
import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEditor, flushSave, attachUnloadFlush } from "@/store/editorStore";
import { ensureCrossOriginIsolation } from "@/lib/coi";
import { useReelChat } from "@/lib/chat/chatStore";
import { phoneBridge } from "@/lib/phone/phoneBridge";
import { EditorShell } from "./EditorShell";
import { OtherTabDialog } from "./OtherTabDialog";

export function EditorPage() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("id");
  const project = useEditor((s) => s.project);
  const loading = useEditor((s) => s.loading);
  const error = useEditor((s) => s.error);
  const loadProject = useEditor((s) => s.loadProject);

  useEffect(() => {
    ensureCrossOriginIsolation();
    if (!id) {
      router.replace("/");
      return;
    }
    const tool = params.get("tool");
    const coach = params.get("coach");
    let cancelled = false;
    loadProject(id).then((ok) => {
      if (cancelled) return;
      // A reel opened straight into Export (or another panel) from its source project.
      if (ok && tool && ["clips", "trim", "subtitles", "transcript", "style", "text", "picture", "music", "reels", "tiktok", "recap", "post", "reframe", "export", "instagram"].includes(tool)) {
        if (tool === "tiktok" && !(typeof window !== "undefined" && !!window.nocapDesktop?.phone)) {
          // TikTok Reels is desktop-app only; ignore ?tool=tiktok on the website.
        } else {
          useEditor.getState().setTool(tool as never);
        }
      }
      if (ok && coach === "1" && phoneBridge()) {
        useEditor.getState().setTool("clips");
        useReelChat.getState().setOpen(true);
      }
    });
    const detach = attachUnloadFlush();
    const leavingId = id;
    return () => {
      cancelled = true;
      detach();
      flushSave().finally(() => {
        const cur = useEditor.getState().project;
        if (cur && cur.id === leavingId) useEditor.getState().unload();
      });
    };
  }, [id, loadProject, router, params]);

  if (error) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 text-sm text-label-2">
        <p>{error}</p>
        <Link href="/" className="text-brand-400 underline">
          Back to projects
        </Link>
      </div>
    );
  }
  if (!project || loading) {
    return <div className="flex h-screen items-center justify-center text-sm text-label-3">Opening project…</div>;
  }
  return (
    <>
      <EditorShell />
      <OtherTabDialog />
    </>
  );
}
