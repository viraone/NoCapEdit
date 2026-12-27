"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { layoutClips, locateFrame, toProjectTime, toSourceTime } from "@/lib/models/timeline";
import { grabSourceFrame } from "@/lib/media/grabSourceFrame";
import type { FracBox } from "@/lib/watermark/applyMark";
import { readBurnedBanner, type BurnedBannerReading } from "@/lib/banners/readBurnedBanner";
import { applyBurnedBanner } from "@/lib/banners/applyBurnedBanner";
import { createBannerDraft, draftToOverlaySpec, type BannerDraft } from "@/lib/banners/bannerDraft";
import { TIKTOK_SEARCH_CLEAR_Y } from "@/lib/banners/bannerLooks";
import { whileBusy } from "@/lib/utils/busy";
import { MarkBoxPicker } from "@/components/watermark/MarkBoxPicker";
import { Modal } from "@/components/ui/Modal";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Button } from "@/components/ui/Button";
import { calmSecondary } from "@/components/ui/Calm";
import { EditBannerForm } from "./EditBannerForm";

const primaryButton =
  "flex min-h-[44px] items-center justify-center rounded-[10px] bg-white px-4 text-[15px] font-semibold text-black disabled:opacity-40";

export function EditBannerDialog({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project);
  const assetUrls = useEditor((s) => s.assetUrls);
  const [anchorTime] = useState(() => useEditor.getState().currentTime);

  const layouts = useMemo(() => (project ? layoutClips(project.clips) : []), [project]);
  const loc = useMemo(() => locateFrame(layouts, anchorTime), [layouts, anchorTime]);
  const layout = loc?.primary ?? layouts[0] ?? null;
  const clip = layout?.clip ?? null;
  const sourceTime = layout ? toSourceTime(layout, anchorTime) : 0;
  const videoUrl: string | null = clip ? (assetUrls[clip.assetId] ?? null) : null;

  const [before, setBefore] = useState<string | null>(null);
  const [frameFailed, setFrameFailed] = useState(false);
  const [box, setBox] = useState<FracBox | null>(null);
  const [readingStage, setReadingStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [reading, setReading] = useState<BurnedBannerReading | null>(null);
  const [draft, setDraft] = useState<BannerDraft | null>(null);
  const [showAfter, setShowAfter] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [playTime, setPlayTime] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);

  const busy = readingStage !== null || applying;
  const noFrame = !videoUrl || frameFailed;

  const previewSpec = useMemo(() => {
    if (!draft || !reading || !project) {
      return null;
    }
    return draftToOverlaySpec(
      draft,
      reading,
      project.formatId,
      clip ? { zoom: clip.zoom, pan: clip.pan } : undefined,
    );
  }, [draft, reading, project, clip]);

  useEffect(() => {
    if (!videoUrl) {
      return;
    }
    let cancelled = false;
    grabSourceFrame(videoUrl, sourceTime, 960).then((f) => {
      if (cancelled) {
        return;
      }
      if (f) {
        setBefore(f);
      } else {
        setFrameFailed(true);
      }
    });
    return () => {
      cancelled = true;
      controllerRef.current?.abort();
    };
  }, [videoUrl, sourceTime]);

  async function readBox(targetBox: FracBox) {
    if (!clip || !layout || !videoUrl || controllerRef.current) {
      return;
    }
    setBox(targetBox);
    const ctrl = new AbortController();
    controllerRef.current = ctrl;
    setError(null);
    setPlaying(false);
    setReadingStage("Reading banner…");
    try {
      const r = await whileBusy(async () =>
        readBurnedBanner({
          videoUrl,
          clipTime: sourceTime,
          clipStart: clip.inPoint,
          clipEnd: clip.outPoint,
          box: targetBox,
          signal: ctrl.signal,
          onStage: setReadingStage,
        })
      );
      const pStart = Math.max(layout.start, toProjectTime(layout, r.start));
      const pEnd = Math.min(layout.end, Math.max(pStart + 0.25, toProjectTime(layout, r.end)));
      setReading(r);
      setDraft(createBannerDraft(r, pStart, pEnd));
      setShowAfter(true);
      setPlaying(false);
      setPlayTime(0);
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setError((e as Error).message);
      }
    } finally {
      controllerRef.current = null;
      setReadingStage(null);
    }
  }

  async function onApply() {
    if (!project || !clip || !previewSpec) {
      return;
    }
    setApplying(true);
    setError(null);
    try {
      await whileBusy(() => applyBurnedBanner(project.id, previewSpec));
      useEditor.getState().setNotice("Banner saved. Press Undo to put the old one back.");
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setApplying(false);
    }
  }

  function backToBox() {
    setDraft(null);
    setReading(null);
    setPlaying(false);
    setPlayTime(0);
    setError(null);
  }

  return (
    <Modal open onClose={onClose} title="Edit burned-in banner" width="max-w-3xl" required={busy}>
      <div className="space-y-3" data-edit-banner-dialog>
        {draft && reading && previewSpec ? (
          <EditBannerForm
            reading={reading}
            draft={draft}
            onDraft={setDraft}
            videoUrl={videoUrl}
            stillFrame={before}
            spec={previewSpec}
            showAfter={showAfter}
            onShowAfter={setShowAfter}
            playing={playing}
            onPlaying={setPlaying}
            playTime={playTime}
            onPlayTime={setPlayTime}
            layout={layout}
            minTime={0}
            maxTime={Math.max(layout?.end ?? 1, draft.end)}
            applying={applying}
            error={error}
            onBack={backToBox}
            onApply={onApply}
          />
        ) : (
          <>
            <div className="max-h-[68vh] space-y-3 overflow-y-auto pr-1">
              <p className="text-[13px]">
                Drag a box over the old banner you want to change. Runs 100% on your computer; your original video never changes.
              </p>
              {before ? (
                <MarkBoxPicker
                  frame={before}
                  box={box}
                  onBox={setBox}
                  disabled={busy}
                  onCommit={(b) => void readBox(b)}
                  safeZoneTop={TIKTOK_SEARCH_CLEAR_Y}
                  fitViewport
                />
              ) : noFrame ? (
                <p className="text-[13px]">The picture of this clip could not be loaded.</p>
              ) : (
                <p className="text-[13px]">Loading a picture from your video…</p>
              )}
              {error && (
                <p role="alert" className="text-[13px] text-sys-red">
                  {error}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
              {readingStage ? (
                <>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <ProgressBar value={null} indeterminate />
                    <p className="text-[13px]">{readingStage}</p>
                  </div>
                  <button
                    type="button"
                    className={calmSecondary}
                    onClick={() => controllerRef.current?.abort()}
                  >
                    Stop
                  </button>
                </>
              ) : (
                <>
                  <Button type="button" className={calmSecondary} onClick={onClose} disabled={busy}>
                    Cancel
                  </Button>
                  <button
                    type="button"
                    className={primaryButton}
                    data-banner-read
                    disabled={!box || !before}
                    onClick={() => {
                      if (box) {
                        void readBox(box);
                      }
                    }}
                  >
                    {box ? "Read banner" : "Drag a box above"}
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
