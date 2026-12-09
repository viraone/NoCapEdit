"use client";
import { useEffect, useRef, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useCover } from "@/lib/coach/coverStore";
import { coachPrint } from "@/lib/coach/banner";
import { isTikTok } from "@/lib/coach/audience";
import {
  COVER_FONTS,
  COVER_FONT_KEYS,
  COVER_STYLES,
  COVER_STYLE_KEYS,
  coverProject,
  coverOnlyFontFamily,
  drawCover,
  effectiveCoverPos,
  type CoverSpot,
} from "@/lib/coach/coverArt";
import { dragFraction, movedCoverPos, nudgedCoverPos } from "@/lib/coach/coverDrag";
import "@/lib/coach/coverFonts"; // registers next/font family names for the cover buttons and canvas
import { grabFrames } from "@/lib/coach/grabFrames";
import { saveExportFile } from "@/lib/utils/exportFolder";
import { aiName } from "@/lib/chat/chatBridge";
import { fontFamily } from "@/lib/captions/fonts";
import { usePublishProgress } from "@/lib/coach/publishProgress";

const TEXT_STYLE_KEYS = COVER_STYLE_KEYS.filter(
  (s) => COVER_STYLES[s].box === null && !COVER_STYLES[s].hollow && !COVER_STYLES[s].glow && !COVER_STYLES[s].gradient && !COVER_STYLES[s].dropFx && !COVER_STYLES[s].extrude,
);
const OUTLINE_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => COVER_STYLES[s].hollow === true);
const GLOW_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => !!COVER_STYLES[s].glow);
const GRADIENT_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => !!COVER_STYLES[s].gradient);
const SHADOW_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => !!COVER_STYLES[s].dropFx);
const THREED_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => !!COVER_STYLES[s].extrude);
const BOX_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => COVER_STYLES[s].box !== null);

export function CoverPicker() {
  const project = useEditor((s) => s.project);
  const assetUrls = useEditor((s) => s.assetUrls);
  
  const projectId = useCover((s) => s.projectId);
  const status = useCover((s) => s.status);
  const stills = useCover((s) => s.stills);
  const pick = useCover((s) => s.pick);
  const best = useCover((s) => s.best);
  const title = useCover((s) => s.title);
  const titles = useCover((s) => s.titles);
  const why = useCover((s) => s.why);
  const aiBy = useCover((s) => s.aiBy);
  const aiNote = useCover((s) => s.aiNote);
  const error = useCover((s) => s.error);
  const print = useCover((s) => s.print);
  const spot = useCover((s) => s.spot);
  const style = useCover((s) => s.style);
  const font = useCover((s) => s.font);
  const pos = useCover((s) => s.pos);
  const size = useCover((s) => s.size);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedName, setSavedName] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [dragging, setDragging] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    start: { x: number; y: number };
    lastMove: number;
    lastDx: number;
    lastDy: number;
  } | null>(null);

  const openProjectId = project?.id ?? null;
  const view = (projectId !== null && openProjectId !== projectId) ? "idle" : status;
  const isStale = view === "done" && project && coachPrint(project) !== print;
  const showIdle = view === "idle";
  const showStills = (view === "asking" || view === "done") && stills.length > 0;
  const showDone = view === "done";
  const isTikTokProject = isTikTok(project);

  const currentKey = `${pick}|${title}|${spot}|${style}|${font}|${pos ? pos.x + "," + pos.y : ""}|${size}|${stills.length}`;
  const showSaved = savedName !== null && savedKey === currentKey;
  const showError = saveError !== null && savedKey === currentKey;

  // Preview effect
  useEffect(() => {
    let cancelled = false;

    const still = stills[pick];
    if (!still) {
      return;
    }

    const run = async () => {
      try {
        const blob = await drawCover(still.jpeg, title, spot, style, font, pos, size);
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      } catch {
        if (!cancelled) setPreviewUrl(null);
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [stills, pick, title, spot, style, font, pos, size]);

  // Revoke effect
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!project || project.clips.length === 0) return null;

  const handleSave = async () => {
    if (!project || saving) return;
    const still = stills[pick];
    if (!still) return;

    setSaving(true);
    setSaveError(null);
    setSavedName(null);
    setSavedKey(null);
    setDownloaded(false);

    try {
      const fullStills = await grabFrames(coverProject(project), assetUrls, [still.time], undefined, 1920);
      const fullStill = fullStills[0];
      if (!fullStill) throw new Error("No frame");

      const blob = await drawCover(fullStill.jpeg, title, spot, style, font, pos, size);
      
      let cleanName = project.name || "cover";
      cleanName = cleanName.replace(/[\/\\:*?"<>|]/g, "");
      const fileName = `${cleanName} cover.jpg`;

      const result = await saveExportFile(blob, fileName);
      
      if (result) {
        setSavedName(result.name);
        setDownloaded(false);
      } else {
        setSavedName(fileName);
        setDownloaded(true);
      }
      setSavedKey(currentKey);
      if (openProjectId) usePublishProgress.getState().markCoverSaved(openProjectId);
    } catch {
      setSaveError("The cover could not be saved.");
      setSavedKey(currentKey);
    } finally {
      setSaving(false);
    }
  };

  const formatTime = (t: number) => {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const img = imgRef.current;
    if (!img) return;
    const start = effectiveCoverPos(spot, pos);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      start,
      lastMove: 0,
      lastDx: 0,
      lastDy: 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const img = imgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    const dx = dragFraction(e.clientX - d.startX, rect.width);
    const dy = dragFraction(e.clientY - d.startY, rect.height);
    d.lastDx = dx;
    d.lastDy = dy;
    const now = Date.now();
    if (now - d.lastMove < 50) return;
    d.lastMove = now;
    useCover.getState().setPos(movedCoverPos(d.start, dx, dy));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    const img = imgRef.current;
    if (img) {
      const rect = img.getBoundingClientRect();
      const dx = dragFraction(e.clientX - d.startX, rect.width);
      const dy = dragFraction(e.clientY - d.startY, rect.height);
      if (dx !== 0 || dy !== 0) {
        useCover.getState().setPos(movedCoverPos(d.start, dx, dy));
      }
    }
    dragRef.current = null;
    setDragging(false);
  };

  const onPointerCancel = () => {
    dragRef.current = null;
    setDragging(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const next = nudgedCoverPos(effectiveCoverPos(spot, pos), e.key, e.shiftKey);
    if (next !== null) {
      e.preventDefault();
      useCover.getState().setPos(next);
    }
  };

  return (
    <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2" data-cover>
      {showIdle && (
        <div className="space-y-2">
          <p className="text-[12px] text-label-1">Pick the cover picture for this {isTikTokProject ? "TikTok" : "Reel"}.</p>
          <button
            type="button"
            data-cover-run
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => useCover.getState().run()}
            className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
          >
            Find a cover
          </button>
        </div>
      )}

      {view === "grabbing" && (
        <p className="text-[12px] text-label-1">Taking stills from the video...</p>
      )}

      {view === "asking" && (
        <div className="space-y-2">
          <p className="text-[12px] text-label-1">{aiName()} is choosing...</p>
          {showStills && (
            <div className="grid grid-cols-5 gap-1">
              {stills.map((s, i) => (
                <button
                  key={i}
                  type="button"
                  data-cover-still={i}
                  aria-pressed={pick === i}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => useCover.getState().setPick(i)}
                  className={
                    "relative rounded border p-1 " +
                    (pick === i ? "border-sys-blue bg-sys-blue/10" : "border-sys-gray4 bg-sys-gray4/50")
                  }
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.jpeg} alt="" className="w-full rounded object-cover" />
                  <p className="mt-1 text-[10px] text-label-3">{formatTime(s.time)}</p>
                  {best === i && (
                    <span className="absolute right-1 top-1 rounded bg-sys-blue px-1 py-0.5 text-[9px] font-bold text-white">
                      AI pick
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {view === "error" && (
        <div className="space-y-2">
          <p data-cover-error className="text-[12px] text-sys-red">{error}</p>
          <button
            type="button"
            data-cover-run
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => useCover.getState().run()}
            className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
          >
            Find a cover
          </button>
        </div>
      )}

      {showDone && (
        <div className="space-y-2">
          {showStills && (
            <div className="grid grid-cols-5 gap-1">
              {stills.map((s, i) => (
                <button
                  key={i}
                  type="button"
                  data-cover-still={i}
                  aria-pressed={pick === i}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => useCover.getState().setPick(i)}
                  className={
                    "relative rounded border p-1 " +
                    (pick === i ? "border-sys-blue bg-sys-blue/10" : "border-sys-gray4 bg-sys-gray4/50")
                  }
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.jpeg} alt="" className="w-full rounded object-cover" />
                  <p className="mt-1 text-[10px] text-label-3">{formatTime(s.time)}</p>
                  {best === i && (
                    <span className="absolute right-1 top-1 rounded bg-sys-blue px-1 py-0.5 text-[9px] font-bold text-white">
                      AI pick
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          {aiBy && (
            <p data-cover-why className="text-[11px] text-label-3">
              {aiBy}: {why}
            </p>
          )}

          {aiNote && (
            <p data-cover-note className="text-[11px] text-label-3">
              {aiNote} Pick a still and type a title yourself.
            </p>
          )}

          <div className="space-y-1">
            <input
              data-cover-title
              type="text"
              maxLength={32}
              aria-label="Cover title"
              placeholder="1 to 3 words"
              value={title}
              onChange={(e) => useCover.getState().setTitle(e.target.value)}
              className="w-full rounded border border-sys-gray4 bg-sys-gray4 px-2 py-1 text-[12px] text-white focus:border-sys-blue focus:outline-none"
            />
            <p className="text-[11px] text-label-3">1 to 3 words read best.</p>
            <div className="flex flex-wrap gap-1">
              {(["top", "middle", "low"] as CoverSpot[]).map((s) => {
                const pressed = pos === null && spot === s;
                return (
                  <button
                    key={s}
                    type="button"
                    data-cover-spot={s}
                    aria-pressed={pressed}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useCover.getState().setSpot(s)}
                    className={
                      "rounded-lg px-2.5 py-1 text-[12px] " +
                      (pressed ? "bg-white text-coach-bg" : "bg-coach-raise text-white border border-coach-edge")
                    }
                  >
                    {s === "top" ? "High" : s === "middle" ? "Middle" : "Low"}
                  </button>
                );
              })}
              {pos !== null && pos.x !== 0.5 && (
                <button
                  type="button"
                  data-cover-centre
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => useCover.getState().setPos({ x: 0.5, y: effectiveCoverPos(spot, pos).y })}
                  className="rounded-lg px-2.5 py-1 text-[12px] bg-coach-raise text-white border border-coach-edge"
                >
                  Centre sideways
                </button>
              )}
            </div>
            <p className="text-[11px] text-label-3">Drag the picture to move the words.</p>
            <div className="flex items-center gap-2">
              <span className="mr-0.5 text-[11px] text-label-3">Size</span>
              <input
                type="range"
                min={40}
                max={100}
                step={5}
                value={Math.round(size * 100)}
                data-cover-size
                aria-label="Size of the words"
                onChange={(e) => useCover.getState().setSize(Number(e.target.value) / 100)}
                className="h-1"
                style={{ width: 140, accentColor: "#0a84ff" }}
              />
              <span className="text-[11px] text-label-3">{Math.round(size * 100)}%</span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[11px] text-label-3">Text</span>
              {TEXT_STYLE_KEYS.map((s) => {
                const def = COVER_STYLES[s];
                return (
                  <button
                    key={s}
                    type="button"
                    data-cover-style={s}
                    aria-pressed={style === s}
                    aria-label={def.label}
                    title={def.label}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useCover.getState().setStyle(s)}
                    className={
                      "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                      (style === s
                        ? "border-sys-blue ring-2 ring-sys-blue ring-offset-1 ring-offset-sys-gray5"
                        : "border-coach-edge")
                    }
                    style={{
                      backgroundColor: "#52525b",
                      color: def.fill,
                      WebkitTextStroke: `3px ${def.stroke ?? "transparent"}`,
                      paintOrder: "stroke fill",
                    }}
                  >
                    Aa
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[11px] text-label-3">Outline</span>
              {OUTLINE_STYLE_KEYS.map((s) => {
                const def = COVER_STYLES[s];
                return (
                  <button
                    key={s}
                    type="button"
                    data-cover-style={s}
                    aria-pressed={style === s}
                    aria-label={def.label}
                    title={def.label}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useCover.getState().setStyle(s)}
                    className={
                      "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                      (style === s
                        ? "border-sys-blue ring-2 ring-sys-blue ring-offset-1 ring-offset-sys-gray5"
                        : "border-coach-edge")
                    }
                    style={{
                      backgroundColor: "#52525b",
                      color: "transparent",
                      WebkitTextStroke: `1.5px ${def.stroke ?? "transparent"}`,
                    }}
                  >
                    Aa
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[11px] text-label-3">Glow</span>
              {GLOW_STYLE_KEYS.map((s) => {
                const def = COVER_STYLES[s];
                return (
                  <button
                    key={s}
                    type="button"
                    data-cover-style={s}
                    aria-pressed={style === s}
                    aria-label={def.label}
                    title={def.label}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useCover.getState().setStyle(s)}
                    className={
                      "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                      (style === s
                        ? "border-sys-blue ring-2 ring-sys-blue ring-offset-1 ring-offset-sys-gray5"
                        : "border-coach-edge")
                    }
                    style={{
                      backgroundColor: "#18181b",
                      color: def.fill,
                      textShadow: `0 0 4px ${def.glow}, 0 0 9px ${def.glow}`,
                    }}
                  >
                    Aa
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[11px] text-label-3">Gradient</span>
              {GRADIENT_STYLE_KEYS.map((s) => {
                const def = COVER_STYLES[s];
                return (
                  <button
                    key={s}
                    type="button"
                    data-cover-style={s}
                    aria-pressed={style === s}
                    aria-label={def.label}
                    title={def.label}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useCover.getState().setStyle(s)}
                    className={
                      "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                      (style === s
                        ? "border-sys-blue ring-2 ring-sys-blue ring-offset-1 ring-offset-sys-gray5"
                        : "border-coach-edge")
                    }
                    style={{
                      backgroundColor: "#18181b",
                    }}
                  >
                    <span
                      style={{
                        backgroundImage: `linear-gradient(to bottom, ${(def.gradient ?? []).join(", ")})`,
                        WebkitBackgroundClip: "text",
                        backgroundClip: "text",
                        color: "transparent",
                      }}
                    >
                      Aa
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[11px] text-label-3">Shadow</span>
              {SHADOW_STYLE_KEYS.map((s) => {
                const def = COVER_STYLES[s];
                const fx = def.dropFx!;
                return (
                  <button
                    key={s}
                    type="button"
                    data-cover-style={s}
                    aria-pressed={style === s}
                    aria-label={def.label}
                    title={def.label}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useCover.getState().setStyle(s)}
                    className={
                      "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                      (style === s
                        ? "border-sys-blue ring-2 ring-sys-blue ring-offset-1 ring-offset-sys-gray5"
                        : "border-coach-edge")
                    }
                    style={{
                      backgroundColor: "#52525b",
                      color: def.fill,
                      textShadow: fx.blur > 0 ? `0 3px 5px ${fx.color}` : `2px 2px 0 ${fx.color}`,
                    }}
                  >
                    Aa
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[11px] text-label-3">3D</span>
              {THREED_STYLE_KEYS.map((s) => {
                const def = COVER_STYLES[s];
                const ex = def.extrude!;
                return (
                  <button
                    key={s}
                    type="button"
                    data-cover-style={s}
                    aria-pressed={style === s}
                    aria-label={def.label}
                    title={def.label}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useCover.getState().setStyle(s)}
                    className={
                      "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                      (style === s
                        ? "border-sys-blue ring-2 ring-sys-blue ring-offset-1 ring-offset-sys-gray5"
                        : "border-coach-edge")
                    }
                    style={{
                      backgroundColor: "#52525b",
                      color: def.fill,
                      textShadow: `1px 1px 0 ${ex.color}, 2px 2px 0 ${ex.color}, 3px 3px 0 ${ex.color}, 4px 4px 0 ${ex.color}`,
                    }}
                  >
                    Aa
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[11px] text-label-3">Box</span>
              {BOX_STYLE_KEYS.map((s) => {
                const def = COVER_STYLES[s];
                return (
                  <button
                    key={s}
                    type="button"
                    data-cover-style={s}
                    aria-pressed={style === s}
                    aria-label={def.label}
                    title={def.label}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useCover.getState().setStyle(s)}
                    className={
                      "rounded-lg border px-2 py-1 text-[13px] font-extrabold leading-none " +
                      (style === s
                        ? "border-sys-blue ring-2 ring-sys-blue ring-offset-1 ring-offset-sys-gray5"
                        : "border-coach-edge")
                    }
                    style={{ backgroundColor: def.box ?? "transparent", color: def.fill }}
                  >
                    Aa
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[11px] text-label-3">Font</span>
              {COVER_FONT_KEYS.map((f) => {
                const def = COVER_FONTS[f];
                const family = def.key ? fontFamily(def.key) : coverOnlyFontFamily(f) ?? "sans-serif";
                return (
                  <button
                    key={f}
                    type="button"
                    data-cover-font={f}
                    aria-pressed={font === f}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useCover.getState().setFont(f)}
                    className={
                      "rounded-lg px-2.5 py-1 text-[12px] " +
                      (font === f ? "bg-white text-coach-bg" : "bg-coach-raise text-white border border-coach-edge")
                    }
                    style={{ fontFamily: family, fontWeight: def.weight }}
                  >
                    {def.label}
                  </button>
                );
              })}
            </div>
            {titles.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {titles.map((t, i) => (
                  <button
                    key={i}
                    type="button"
                    data-cover-idea
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useCover.getState().setTitle(t)}
                    className="rounded bg-sys-gray4 px-1.5 py-0.5 text-[10px] text-label-1 hover:bg-sys-gray4/80"
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>

          {previewUrl && (
            <div className="flex justify-center">
              <div
                data-cover-drag
                tabIndex={0}
                role="group"
                aria-label="Cover picture. Drag to move the words, or use the arrow keys."
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerCancel}
                onKeyDown={onKeyDown}
                className="rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue"
                style={{
                  cursor: dragging ? "grabbing" : "grab",
                  touchAction: "none",
                  userSelect: "none",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={imgRef}
                  data-cover-preview
                  src={previewUrl}
                  alt=""
                  draggable={false}
                  className="rounded object-cover"
                  style={{ width: 220 }}
                />
              </div>
            </div>
          )}

          {isStale && (
            <p data-cover-stale className="text-[11px] text-label-3">
              The video changed since these stills. Press Look again.
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-cover-save
              disabled={saving || isStale || !stills[pick]}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleSave}
              className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save cover picture"}
            </button>
            
            <button
              type="button"
              data-cover-run
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => useCover.getState().run()}
              className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
            >
              Look again
            </button>
          </div>

          {showSaved && (
            <p data-cover-saved className="text-[11px] text-green-400">
              {downloaded
                ? `${savedName} was sent to be saved. In ${isTikTokProject ? "TikTok" : "Instagram"} choose it as the ${isTikTokProject ? "cover" : "Reel's cover"}.`
                : `Saved ${savedName}. In ${isTikTokProject ? "TikTok" : "Instagram"} choose it as the ${isTikTokProject ? "cover" : "Reel's cover"}.`}
            </p>
          )}

          {showError && (
            <p data-cover-error className="text-[11px] text-sys-red">
              {saveError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
