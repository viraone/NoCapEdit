"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Upload, Film, Trash2, Copy, HardDrive, Cpu, Layers, ShieldCheck, Video, Archive, PackageOpen, MonitorPlay, X, BookOpen } from "lucide-react";
import Link from "next/link";
import { Recorder, useRecordingSupported } from "@/components/record/Recorder";
import { YouTubeBar } from "@/components/start/YouTubeBar";
import { DocumentaryDialog } from "@/components/start/DocumentaryDialog";
import { PasteTextDialog } from "@/components/start/PasteTextDialog";
import { DownloadingNotice } from "@/components/start/DownloadingNotice";
import { useYouTubeImports, youtubeStageText } from "@/components/start/useYouTubeImports";
import { useSaveFolder } from "@/components/start/useSaveFolder";
import { SITE_NAME } from "@/lib/youtube/url";
import { exportBackup, importBackup } from "@/lib/storage/backup";
import { backupAllProjects, pickBackupFolder, supportsBackupFolder } from "@/lib/storage/backupAll";
import { requestDiskSink, createBlobSink } from "@/lib/ffmpeg/sinks";
import { downloadBlob, safeFilename } from "@/lib/utils/download";
import { createProject, type VideoProject } from "@/lib/models/project";
import { renamedDateProjectName } from "@/lib/models/dateName";
import { FRAME_FORMATS, getFormat } from "@/lib/models/formats";
import { projectDuration } from "@/lib/models/timeline";
import {
  listProjects,
  getProject,
  saveProject,
  deleteProject,
  duplicateProject,
  getProjectThumb,
  storageEstimate,
  requestPersistentStorage,
} from "@/lib/storage/db";
import { importVideo, updateProjectThumbnail } from "@/lib/media/import";
import { isImageFile, toClipFile, STILL_SECONDS } from "@/lib/media/stillVideo";
import { fitZoom } from "@/lib/models/clipOps";
import { formatBytes, formatTime } from "@/lib/utils/time";
import { tiktokVideosBridge } from "@/lib/tiktok/videosBridge";
import { uid } from "@/lib/utils/id";
import { ensureCrossOriginIsolation } from "@/lib/coi";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FileDrop } from "@/components/ui/FileDrop";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { cx } from "@/lib/utils/cx";
import { requireKey, inDesktopApp } from "@/lib/ai/keyGate";
import { ProjectSearchBox } from "@/components/start/ProjectSearchBox";
import { searchProjects, projectCountLabel } from "@/lib/projects/searchProjects";

function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const m = Math.round(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} d ago` : new Date(ts).toLocaleDateString();
}

interface Capabilities {
  webgpu: boolean;
  isolated: boolean;
  fsAccess: boolean;
}

export function StartScreen() {
  const router = useRouter();
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null);
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<VideoProject | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [recording, setRecording] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [projectQuery, setProjectQuery] = useState("");
  const backupInputRef = useRef<HTMLInputElement>(null);
  const canRecord = useRecordingSupported();

  const backup = async (p: VideoProject) => {
    setError(null);
    setNotice(null);
    const name = `${safeFilename(p.name)}.nocap`;
    try {
      const sink = (await requestDiskSink(name).catch(() => null)) ?? createBlobSink(name, "application/zip");
      setBusy(`Packing ${p.name}`);
      await exportBackup(p.id, sink, (done, total) => setBusy(`Packing ${p.name} · ${Math.round((done / total) * 100)}%`));
      const blob = await sink.close();
      if (blob) downloadBlob(blob, name);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const restore = async (file: File) => {
    setError(null);
    setNotice(null);
    try {
      const id = await importBackup(file, setBusy);
      setBusy(null);
      refresh();
      openProject(id);
    } catch (e) {
      setBusy(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const backupAll = async () => {
    setError(null);
    setNotice(null);
    if (!supportsBackupFolder()) {
      setError("Back up all needs Chrome or Edge on a computer. In this browser, back up each project with its own Backup button.");
      return;
    }
    try {
      const folder = await pickBackupFolder();
      if (!folder) return;
      const count = await backupAllProjects(projects, folder, setBusy);
      setNotice(`Backed up ${count} project${count === 1 ? "" : "s"} to the folder "${folder.name}".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const restoreMany = async (files: File[]) => {
    setError(null);
    setNotice(null);
    const failed: string[] = [];
    let ok = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setBusy(`Restoring ${i + 1} of ${files.length} · ${file.name}`);
      try {
        await importBackup(file);
        ok++;
      } catch (e) {
        failed.push(`${file.name} (${e instanceof Error ? e.message : String(e)})`);
      }
    }
    setBusy(null);
    refresh();
    if (ok) setNotice(`Restored ${ok} project${ok === 1 ? "" : "s"}.`);
    if (failed.length) setError(`Could not restore: ${failed.join("; ")}`);
  };

  const refresh = useCallback(async () => {
    const list = await listProjects();
    setProjects(list);
    const entries: Record<string, string> = {};
    for (const p of list) {
      const t = await getProjectThumb(p.id);
      if (t) entries[p.id] = URL.createObjectURL(t.blob);
    }
    setThumbs((old) => {
      for (const url of Object.values(old)) URL.revokeObjectURL(url);
      return entries;
    });
    setStorage(await storageEstimate());
  }, []);

  // A pasted YouTube or Instagram link becomes a card under Your projects while it downloads, then a real project.
  const youtube = useYouTubeImports(refresh);
  /** The YouTube link whose transcript and documentary dialog is open, or null. */
  const [docLink, setDocLink] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState<{ title: string; text: string } | null>(null);
  const [showTiktokVideos, setShowTiktokVideos] = useState(false);
  const saveFolder = useSaveFolder();

  useEffect(() => {
    const coi = ensureCrossOriginIsolation();
    let cancelled = false;
    const tt = tiktokVideosBridge();
    if (tt) {
      void tt.info().then((res) => {
        if (!cancelled && res.available) setShowTiktokVideos(true);
      }).catch(() => undefined);
    }
    // A first visit reloads once; anything picked before that would be thrown away, so lock the screen until then.
    if (coi) {
      void Promise.resolve().then(() => {
        if (!cancelled) setPreparing(true);
      });
      void coi.then(() => {
        if (!cancelled) setPreparing(false);
      });
    }
    void (async () => {
      await refresh();
      if (cancelled) return;
      setCaps({
        webgpu: "gpu" in navigator,
        isolated: typeof crossOriginIsolated !== "undefined" && crossOriginIsolated,
        fsAccess: "showSaveFilePicker" in window,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const openProject = (id: string) => router.push(`/editor?id=${id}`);

  const openProjectCard = async (p: VideoProject) => {
    const nextName = renamedDateProjectName(p.name);
    if (nextName) {
      try {
        const fresh = await getProject(p.id);
        if (fresh) {
          const renamed = renamedDateProjectName(fresh.name);
          if (renamed) {
            await saveProject({ ...fresh, name: renamed });
          }
        }
      } catch {
        // Rename failure must never block opening the project.
      }
    }
    openProject(p.id);
  };

  const createWith = async (projectName: string, projectFormatId: string) => {
    const project = createProject({ name: projectName.trim() || "Untitled reel", formatId: projectFormatId });
    await saveProject(project);
    await requestPersistentStorage();
    openProject(project.id);
  };

  const createDefault = () => {
    const presetId = inDesktopApp() ? "tiktok" : "yt-landscape";
    const preset = FRAME_FORMATS.find((f) => f.id === presetId) ?? FRAME_FORMATS[0];
    return createWith("Untitled reel", preset.id);
  };

  const runQuickImport = async (files: File[]) => {
    setError(null);
    setNotice(null);
    const first = files[0];
    // A flyer or poster becomes an Instagram post: 4:5 frame, whole image visible.
    const stillFirst = isImageFile(first);
    const project = createProject({ name: first.name.replace(/\.[^.]+$/, ""), ...(stillFirst ? { formatId: "ig-portrait" } : {}) });
    const format = getFormat(project.formatId);
    await saveProject(project);
    await requestPersistentStorage();
    try {
      for (const [i, raw] of files.entries()) {
        const status = (s: string) => setBusy(`${s} (${i + 1}/${files.length})`);
        const file = await toClipFile(raw, status);
        const { clip, blob } = await importVideo(file, project.id, status, undefined, isImageFile(raw));
        if (isImageFile(raw)) {
          clip.zoom = fitZoom({ width: clip.width, height: clip.height }, { width: format.width, height: format.height });
          clip.pan = { x: 0, y: 0 };
          // Flagged like the Clips panel does, so a song added later stretches the picture without guessing from its filmstrip.
          clip.still = true;
        }
        project.clips.push(clip);
        if (i === 0) await updateProjectThumbnail(project.id, blob, Math.min(1, clip.duration / 2));
        await saveProject(project);
      }
      openProject(project.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      // Nothing came in (a broken or non-video file): leave no empty "0 clips" project behind.
      if (!project.clips.length) await deleteProject(project.id);
      setBusy(null);
      refresh();
    }
  };

  const quickImport = (files: File[]) => {
    requireKey(() => {
      void runQuickImport(files);
    });
  };

  const remove = async (p: VideoProject) => {
    await deleteProject(p.id);
    setConfirmDelete(null);
    refresh();
  };

  /** Removes every project on this device (reels go with their sources; the rest one by one). */
  const removeAll = async () => {
    setDeletingAll(true);
    try {
      const list = await listProjects();
      for (const p of list.filter((p) => !p.sourceProjectId)) await deleteProject(p.id);
      for (const p of await listProjects()) await deleteProject(p.id);
    } finally {
      setDeletingAll(false);
      setConfirmDeleteAll(false);
      refresh();
    }
  };

  const duplicate = async (p: VideoProject) => {
    await duplicateProject(p.id, uid("prj"), `${p.name} copy`);
    refresh();
  };

  const searching = projectQuery.trim() !== "";
  const shownProjects = searchProjects(projects, projectQuery);

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-8 py-10 text-[15px]">
      {/* Phones get the mobile-lite flow: this editor's import and timeline
          are built for a desktop and feel stuck on a phone. CSS-only so the
          static export needs no client detection. */}
      <a
        href="/m/"
        className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-sys-blue/30 bg-sys-blue/10 px-4 py-3 text-sm md:hidden [@media(pointer:fine)]:hidden"
      >
        <span>
          <span className="font-semibold">On a phone?</span>{" "}
          <span className="text-label-2">Use the mobile editor — captions in a tap, saves to Photos.</span>
        </span>
        <span className="shrink-0 rounded-full bg-sys-blue px-3 py-1 text-xs font-semibold text-white">Open</span>
      </a>
      <header className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500 text-white shadow-lg shadow-brand-500/40">
            <Film size={28} />
          </div>
          <div>
            <h1 className="text-3xl font-semibold leading-tight tracking-tight">NoCap Edit</h1>
            <p className="mt-1 text-base text-label-2">Captioned vertical clips, edited entirely in your browser.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {showTiktokVideos && (
            <Link href="/tiktok/" data-tiktok-videos-link className="inline-flex h-12 items-center gap-2 rounded-xl border border-sys-gray4 bg-sys-gray5 px-4 text-[15px] font-medium text-white hover:bg-sys-gray4">
              <MonitorPlay size={18} /> TikTok videos
            </Link>
          )}
          <Link href="/docs/" className="inline-flex h-12 items-center gap-2 rounded-xl px-4 text-[15px] text-label-2 hover:bg-sys-gray4 hover:text-white" title="Step-by-step guide: links, reels, the free Google key">
            <BookOpen size={18} /> How to
          </Link>
          <input ref={backupInputRef} type="file" accept=".nocap,.zip,application/zip" className="hidden" multiple onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length === 1) restore(files[0]);
            else if (files.length > 1) restoreMany(files);
          }} />
          {projects.length > 0 && (
            <Button variant="secondary" size="lg" onClick={backupAll} disabled={!!busy} title="Save every project, with its media, as .nocap files in a folder you pick">
              <Archive size={18} /> Back up all
            </Button>
          )}
          <Button variant="secondary" size="lg" onClick={() => backupInputRef.current?.click()} disabled={!!busy || preparing} title="Restore one or more .nocap backups">
            <PackageOpen size={18} /> Import backup
          </Button>
          {canRecord && (
            <Button variant="secondary" size="lg" onClick={() => requireKey(() => setRecording(true))} disabled={!!busy || preparing}>
              <Video size={18} /> Record
            </Button>
          )}
          <Button variant="primary" size="lg" onClick={() => requireKey(() => void createDefault())} disabled={preparing}>
            <Plus size={18} /> New project
          </Button>
        </div>
      </header>

      <fieldset disabled={preparing} className="contents">
        <YouTubeBar onSubmit={(...args) => requireKey(() => youtube.start(...args))} onTranscript={(link: string) => requireKey(() => setDocLink(link))} onPasteText={() => requireKey(() => setPasteOpen(true))} active={youtube.items.find((it) => it.stage !== "error") ?? null} onCancel={youtube.cancel} saveFolder={saveFolder} savedTo={youtube.savedTo} />
      </fieldset>
      <PasteTextDialog open={pasteOpen} onClose={() => setPasteOpen(false)} onUse={(title, text) => { setPasteOpen(false); setPasted({ title, text }); }} />
      <DocumentaryDialog link={docLink} pasted={pasted} onClose={() => { setDocLink(null); setPasted(null); }} onOpenProject={openProject} />

      <section className="mt-6">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <h2 id="projects" className="scroll-mt-6 text-xl font-semibold tracking-tight">Your projects</h2>
          {projects.length > 0 && <ProjectSearchBox value={projectQuery} onChange={setProjectQuery} />}
          {projects.length > 0 && (
            <div className="ml-auto flex items-center gap-3">
              <span className="text-sm text-label-3" aria-live="polite" data-project-count>
                {projectCountLabel(shownProjects.length, projects.length, searching)}
              </span>
              {!searching && (
                <Button variant="ghost" size="sm" className="text-sys-red hover:text-red-200" onClick={() => setConfirmDeleteAll(true)} disabled={!!busy} title="Delete every project and its media from this device" data-delete-all>
                  <Trash2 size={13} /> Delete all
                </Button>
              )}
            </div>
          )}
        </div>
        {searching && projects.length > 0 && shownProjects.length === 0 && (
          <div className="card mb-6 rounded-3xl border-dashed p-10 text-center" data-no-match>
            <p className="text-lg text-label-3">No projects match “{projectQuery.trim()}”.</p>
            <Button variant="ghost" className="mt-3 min-h-[44px]" onClick={() => setProjectQuery("")}>Clear search</Button>
          </div>
        )}
        {projects.length === 0 && youtube.items.length === 0 ? (
          <p className="card rounded-3xl border-dashed p-14 text-center text-lg text-label-3">No projects yet. Paste a YouTube or Instagram link above, drop a video below, or create a new project.</p>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {youtube.items.map((it) => (
              <div key={it.key} className="card overflow-hidden rounded-3xl" data-youtube-import={it.stage}>
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-sys-gray6">
                  {it.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={it.thumbnail} alt="" className="h-full w-full object-cover opacity-70" onError={(e) => (e.currentTarget.style.display = "none")} />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sys-gray3">
                      <MonitorPlay size={44} />
                    </div>
                  )}
                  <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 to-transparent" />
                  <span className="absolute left-2 top-2 rounded bg-sys-red/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {SITE_NAME[it.source]} · {it.format === "mp3" ? "MP3" : it.source === "instagram" ? "Reel" : `${it.quality}p`}
                  </span>
                </div>
                <div className="px-5 pb-4 pt-4 text-left">
                  <p className="truncate text-lg font-semibold text-white">{it.title}</p>
                  {it.stage === "error" ? (
                    <p className="mt-1 text-sm text-sys-red">{youtubeStageText(it)}</p>
                  ) : (
                    <>
                      <ProgressBar className="mt-3 h-2" value={it.stage === "saving" && it.total ? it.loaded / it.total : null} />
                      <p className="mt-2 text-sm text-label-3">{youtubeStageText(it)}</p>
                      <DownloadingNotice format={it.format} className="mt-3" />
                    </>
                  )}
                </div>
                <div className="flex items-center gap-1.5 border-t border-sys-gray5 px-3 py-2">
                  {it.stage === "error" ? (
                    <>
                      <Button variant="ghost" size="sm" onClick={() => youtube.retry(it.key)}>
                        Try again
                      </Button>
                      <Button variant="ghost" size="sm" className="ml-auto" onClick={() => youtube.dismiss(it.key)}>
                        Dismiss
                      </Button>
                    </>
                  ) : (
                    <Button variant="ghost" size="sm" className="ml-auto text-sys-red hover:text-red-200" onClick={() => youtube.cancel(it.key)}>
                      <X size={14} /> Cancel
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {shownProjects.map((p) => {
              const fmt = getFormat(p.formatId);
              return (
                <div key={p.id} className="card group overflow-hidden rounded-3xl transition-all duration-200 hover:-translate-y-1 hover:border-sys-gray2 hover:shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
                  <button type="button" onClick={() => void openProjectCard(p)} className="block w-full">
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-sys-gray6">
                      {thumbs[p.id] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumbs[p.id]} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-sys-gray3">
                          <Film size={44} />
                        </div>
                      )}
                      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 to-transparent" />
                      <span className="absolute bottom-3 right-3 rounded-lg bg-black/70 px-2.5 py-1 text-sm font-semibold tabular-nums text-white backdrop-blur">{formatTime(projectDuration(p.clips), false)}</span>
                      {p.reel && <span className="absolute left-2 top-2 rounded bg-sys-purple/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">Reel {p.reel.index} · {p.reel.score}/10</span>}
                      <span className="absolute bottom-3 left-3 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-semibold text-label-2 backdrop-blur">{fmt.name}</span>
                    </div>
                    <div className="px-5 pb-3 pt-4 text-left">
                      <p className="truncate text-lg font-semibold text-white">{p.name}</p>
                      <p className="mt-1 text-sm text-label-3">
                        {p.clips.length} clip{p.clips.length === 1 ? "" : "s"} · {timeAgo(p.updatedAt)}
                      </p>
                    </div>
                  </button>
                  <div className={cx("flex items-center gap-1.5 border-t border-sys-gray5 px-3 py-2 opacity-80 transition-opacity group-hover:opacity-100")}>
                    <Button variant="ghost" size="sm" onClick={() => duplicate(p)} title="Duplicate">
                      <Copy size={14} /> Duplicate
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => backup(p)} title="Save a .nocap backup with all media" disabled={!!busy}>
                      <Archive size={14} /> Backup
                    </Button>
                    <Button variant="ghost" size="sm" className="ml-auto text-sys-red hover:text-red-200" onClick={() => setConfirmDelete(p)} title="Delete">
                      <Trash2 size={14} /> Delete
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Second way in, under the projects: a slim drop strip and one quiet line of what runs on this device. */}
      <section className="mt-10 space-y-2.5">
        <FileDrop
          accept="video/*,image/*"
          multiple
          onFiles={quickImport}
          disabled={!!busy || preparing}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-sys-gray5 px-5 py-4 sm:flex-nowrap"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sys-gray4 text-sys-blue">
            <Upload size={22} />
          </div>
          <div className="min-w-0 flex-1 text-left">
            <p className="text-base font-semibold text-white">{preparing ? "Getting ready, one moment…" : "Drop a recording or a flyer here to start a new reel"}</p>
            <p className="text-[13px] text-label-3">MP4, MOV or WebM, or an image, which becomes a {STILL_SECONDS} s Instagram post. Files never leave this device.</p>
          </div>
        </FileDrop>
        <p className="flex flex-wrap items-center gap-x-5 gap-y-1 px-1 text-[13px] text-label-3">
          <span className="inline-flex items-center gap-1.5 font-medium text-label-2">
            <ShieldCheck size={15} className="text-sys-green" /> Free, edits on your device
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Cpu size={15} className="text-sys-teal" /> Whisper: {caps?.webgpu ? "WebGPU" : "WASM (no WebGPU)"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Layers size={15} className="text-sys-purple" /> ffmpeg: {caps?.isolated ? "multi-threaded" : "single-threaded"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <HardDrive size={15} className="text-sys-orange" /> Storage: {storage ? `${formatBytes(storage.usage)} of ${formatBytes(storage.quota)}${storage.persisted ? " · persistent" : ""}` : "checking…"}
          </span>
        </p>
      </section>

      <footer className="mt-auto pt-14 text-sm text-label-3">
        Projects, clips and models are stored in this browser only. Clearing site data removes them.
      </footer>

      {(busy || error || notice) && (
        <div data-start-status className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-xl items-start gap-3 rounded-2xl border border-sys-gray3 bg-sys-gray5 px-4 py-3 shadow-2xl">
          <div className="min-w-0 flex-1">
            {busy && (
              <div>
                <ProgressBar value={null} className="h-1.5" />
                <p className="mt-1 text-xs text-label-2">{busy}</p>
              </div>
            )}
            {error && <p className="text-[13px] text-sys-red [overflow-wrap:anywhere]" role="alert">{error}</p>}
            {notice && <p className="text-[13px] text-label-2" role="status">{notice}</p>}
          </div>
          {!busy && (
            <button
              type="button"
              aria-label="Dismiss"
              className="shrink-0 rounded-lg p-1 text-label-3 hover:bg-sys-gray4 hover:text-white"
              onClick={() => {
                setError(null);
                setNotice(null);
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
      )}

      <Recorder open={recording} onClose={() => setRecording(false)} onRecorded={(file) => {
        setRecording(false);
        quickImport([file]);
      }} />

      <Modal open={confirmDeleteAll} onClose={() => !deletingAll && setConfirmDeleteAll(false)} title="Delete all projects?">
        <p className="text-sm text-label-2">
          All {projects.length} project{projects.length === 1 ? "" : "s"}, their imported media, captions and reels will be removed from this device. This cannot be undone. Use Backup first if you want to keep any of them.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDeleteAll(false)} disabled={deletingAll}>
            Keep
          </Button>
          <Button variant="danger" onClick={removeAll} disabled={deletingAll} data-confirm-delete-all>
            {deletingAll ? "Deleting…" : `Delete all ${projects.length}`}
          </Button>
        </div>
      </Modal>

      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Delete project?">
        <p className="text-sm text-label-2">
          “{confirmDelete?.name}” and its imported media will be removed from this device. This cannot be undone.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
            Keep
          </Button>
          <Button variant="danger" onClick={() => confirmDelete && remove(confirmDelete)}>
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}
