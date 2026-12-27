"use client";

import { useEffect, useRef, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { layoutClips, locateFrame, toProjectTime, toSourceTime } from "@/lib/models/timeline";
import { grabSourceFrame } from "@/lib/media/grabSourceFrame";
import type { FracBox } from "@/lib/watermark/applyMark";
import { readBurnedBanner, type BurnedBannerReading } from "@/lib/banners/readBurnedBanner";
import { applyBurnedBanner } from "@/lib/banners/applyBurnedBanner";
import { whileBusy } from "@/lib/utils/busy";
import { MarkBoxPicker } from "@/components/watermark/MarkBoxPicker";
import { Modal } from "@/components/ui/Modal";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { calmPrimary, calmSecondary } from "@/components/ui/Calm";
import { EditBannerForm } from "./EditBannerForm";

export function EditBannerDialog({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project);
  const assetUrls = useEditor((s) => s.assetUrls);
  const [anchorTime] = useState(() => useEditor.getState().currentTime);

  const layouts = project ? layoutClips(project.clips) : [];
  const loc = locateFrame(layouts, anchorTime);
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
  const [text, setText] = useState("");
  const [hasBox, setHasBox] = useState(false);
  const [boxColor, setBoxColor] = useState("#4cdb83");
  const [textColor, setTextColor] = useState("#ffffff");
  const [coverColor, setCoverColor] = useState("#000000");
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);

  const busy = readingStage !== null || applying;
  const noFrame = !videoUrl || frameFailed;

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

  async function onRead() {
    if (!clip || !layout || !videoUrl || !box) {
      return;
    }
    const ctrl = new AbortController();
    controllerRef.current = ctrl;
    setError(null);
    setReadingStage("Reading banner…");
    try {
      const r = await whileBusy(async () =>
        readBurnedBanner({
          videoUrl,
          clipTime: sourceTime,
          clipStart: clip.inPoint,
          clipEnd: clip.outPoint,
          box,
          signal: ctrl.signal,
          onStage: setReadingStage,
        })
      );
      const pStart = Math.max(layout.start, toProjectTime(layout, r.start));
      const pEnd = Math.min(layout.end, Math.max(pStart + 0.25, toProjectTime(layout, r.end)));
      setReading(r);
      setText(r.text);
      setHasBox(r.hasBox);
      setBoxColor(r.boxColor ?? "#4cdb83");
      setTextColor(r.textColor);
      setCoverColor(r.coverColor);
      setStart(Number(pStart.toFixed(2)));
      setEnd(Number(pEnd.toFixed(2)));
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
    if (!project || !clip || !reading) {
      return;
    }
    setApplying(true);
    setError(null);
    try {
      await whileBusy(() =>
        applyBurnedBanner(project.id, {
          text,
          box: reading.box,
          innerBox: reading.innerBox,
          boxColor: hasBox ? boxColor : null,
          textColor,
          coverColor,
          hasBox,
          start,
          end,
          sourceWidth: reading.sourceWidth,
          sourceHeight: reading.sourceHeight,
          formatId: project.formatId,
          clip: { zoom: clip.zoom, pan: clip.pan },
        })
      );
      useEditor.getState().setNotice("Banner replaced. Press Undo to put the old one back.");
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setApplying(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Edit burned-in banner" width="max-w-2xl" required={busy}>
      <div className="space-y-3" data-edit-banner-dialog>
        {!reading ? (
          <>
            <p className="text-[13px]">
              Drag a box over the old banner you want to change. Runs 100% on your computer; your original video never changes.
            </p>
            {before ? (
              <MarkBoxPicker frame={before} box={box} onBox={setBox} disabled={busy} />
            ) : noFrame ? (
              <p className="text-[13px]">The picture of this clip could not be loaded.</p>
            ) : (
              <p className="text-[13px]">Loading a picture from your video…</p>
            )}
            {error && <p role="alert" className="text-[13px] text-sys-red">{error}</p>}
            {readingStage ? (
              <>
                <ProgressBar value={null} indeterminate />
                <p className="text-[13px]">{readingStage}</p>
                <button
                  type="button"
                  className={`${calmSecondary} w-full`}
                  onClick={() => controllerRef.current?.abort()}
                >
                  Stop
                </button>
              </>
            ) : (
              <button
                type="button"
                className={`${calmPrimary} w-full`}
                data-banner-read
                disabled={!box || !before}
                onClick={onRead}
              >
                Read banner
              </button>
            )}
          </>
        ) : (
          <EditBannerForm
            reading={reading}
            text={text}
            onText={setText}
            boxColor={boxColor}
            onBoxColor={setBoxColor}
            hasBox={hasBox}
            onHasBox={setHasBox}
            textColor={textColor}
            onTextColor={setTextColor}
            coverColor={coverColor}
            onCoverColor={setCoverColor}
            start={start}
            onStart={setStart}
            end={end}
            onEnd={setEnd}
            minTime={0}
            maxTime={Math.max(layout?.end ?? 1, end)}
            applying={applying}
            error={error}
            onBack={() => setReading(null)}
            onApply={onApply}
          />
        )}
      </div>
    </Modal>
  );
}
