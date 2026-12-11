"use client";
import { useEffect, useRef } from "react";
import { useEditor } from "@/store/editorStore";
import { useSliderTx } from "@/components/panels/shared";
import { titleBySelection, applyLook, spotOf, applySpot, setWholeVideo, showsOf, applyTitleFont, titleFontOf, setTitleSize, type TitleSpot } from "@/lib/coach/titleEdit";
import { useMomentActive } from "@/components/timeline/useActiveMoment";
import { layoutClips } from "@/lib/models/timeline";
import { COVER_FONTS, coverOnlyFontFamily } from "@/lib/coach/coverArt";
import { fontFamily } from "@/lib/captions/fonts";
import { cx } from "@/lib/utils/cx";
import { WordStyleSwatches } from "./WordStyleSwatches";
import type { TextOverlay } from "@/lib/models/project";

export function TitleEditCard() {
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const overlay = project ? titleBySelection(project, selection) : null;
  const momentActive = useMomentActive();
  const tx = useSliderTx();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const textTx = useRef(false);
  const sizeTx = useRef(false);
  const colorTx = useRef(false);

  const duration = project ? layoutClips(project.clips).reduce((max, l) => Math.max(max, l.end), 0) : 0;

  const closeTextTx = () => {
    if (!textTx.current) return;
    textTx.current = false;
    tx.onDragEnd();
  };

  const openSizeTx = () => {
    if (sizeTx.current) return;
    // The click changes the value before the words box loses focus: end its step first.
    closeTextTx();
    closeColorTx();
    sizeTx.current = tx.onDragStart() !== false;
  };

  const closeSizeTx = () => {
    if (!sizeTx.current) return;
    sizeTx.current = false;
    tx.onDragEnd();
  };

  const openColorTx = () => {
    if (colorTx.current) return;
    closeTextTx();
    colorTx.current = tx.onDragStart() !== false;
  };

  const closeColorTx = () => {
    if (!colorTx.current) return;
    colorTx.current = false;
    tx.onDragEnd();
  };

  useEffect(() => closeTextTx, [overlay?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project || !overlay || momentActive) return null;

  const edit = (fn: (o: TextOverlay) => void, history = true) =>
    useEditor.getState().update(
      (p) => {
        const o = p.overlays.find((o) => o.id === overlay.id);
        if (o && o.kind === "text") fn(o);
      },
      { history },
    );

  const btnClass = (selected: boolean) =>
    cx(
      "rounded-lg border border-coach-edge bg-coach-bg px-2.5 py-1 text-[12px] text-white whitespace-nowrap",
      selected && "ring-2 ring-[#0a84ff]",
    );

  const rowClass = "mt-2 flex flex-wrap items-center gap-1.5";
  const labelClass = "w-[52px] shrink-0 text-[11px] text-coach-mute";

  return (
    <div data-title-edit className="text-[12px] text-white">
      <div className="mt-2">
        <textarea
          ref={textRef}
          rows={2}
          aria-label="Title words"
          className="w-full rounded-lg border border-coach-edge bg-coach-bg p-2 text-[12px] text-white"
          value={overlay.text}
          onChange={(e) => edit((o) => void (o.text = e.target.value), false)}
          onFocus={() => void (textTx.current = tx.onDragStart() !== false)}
          onBlur={closeTextTx}
        />
      </div>

      <div className={rowClass}>
        <span className={labelClass}>Style</span>
        <button
          type="button"
          className={btnClass(!overlay.wordStyle)}
          onClick={() => edit((o) => { delete o.wordStyle; delete o.uppercase; applyLook(o, "none"); })}
        >
          Plain
        </button>
      </div>
      <div className="mt-2 flex flex-col gap-1.5">
        <WordStyleSwatches value={overlay.wordStyle ?? null} onPick={(s) => edit((o) => void (o.wordStyle = s))} />
      </div>

      <div className={rowClass}>
        <span className={labelClass}>Font</span>
        {(Object.keys(COVER_FONTS) as (keyof typeof COVER_FONTS)[]).map((f) => {
          const def = COVER_FONTS[f];
          const family = def.key ? fontFamily(def.key) : coverOnlyFontFamily(f) ?? "sans-serif";
          return (
            <button
              key={f}
              type="button"
              className={btnClass(titleFontOf(overlay) === f)}
              style={{ fontFamily: family, fontWeight: def.weight }}
              onClick={() => edit((o) => applyTitleFont(o, f))}
            >
              {def.label}
            </button>
          );
        })}
      </div>

      <div className={rowClass}>
        <span className={labelClass}>Size</span>
        <input
          type="range"
          aria-label="Title size"
          min={0.026}
          max={0.09}
          step={0.001}
          value={overlay.fontSize}
          onChange={(e) => { openSizeTx(); edit((o) => setTitleSize(o, Number(e.target.value)), false); }}
          onPointerDown={openSizeTx}
          onPointerUp={closeSizeTx}
          onKeyUp={closeSizeTx}
          onBlur={closeSizeTx}
          className="h-1"
          style={{ width: 140, accentColor: "#0a84ff" }}
        />
      </div>

      <div className={rowClass}>
        <span className={labelClass}>Colour</span>
        <label className="flex items-center gap-1">
          <span className="text-[11px] text-coach-mute">Words</span>
          <input
            type="color"
            aria-label="Words colour"
            ref={(el) => { if (el) el.onchange = closeColorTx; }}
            value={overlay.color}
            onChange={(e) => { openColorTx(); edit((o) => { o.color = e.target.value; delete o.wordStyle; }, false); }}
            onBlur={closeColorTx}
            onKeyUp={closeColorTx}
            className="h-6 w-8 cursor-pointer rounded border border-coach-edge bg-coach-bg"
          />
        </label>
        <label className="flex items-center gap-1">
          <span className="text-[11px] text-coach-mute">Box</span>
          <input
            type="color"
            aria-label="Box colour"
            ref={(el) => { if (el) el.onchange = closeColorTx; }}
            value={overlay.background ?? "#000000"}
            onChange={(e) => { openColorTx(); edit((o) => { o.background = e.target.value; delete o.wordStyle; }, false); }}
            onBlur={closeColorTx}
            onKeyUp={closeColorTx}
            className="h-6 w-8 cursor-pointer rounded border border-coach-edge bg-coach-bg"
          />
        </label>
      </div>

      <div className={rowClass}>
        <span className={labelClass}>Animate</span>
        {(["none", "pop", "typewriter", "slide", "bounce"] as const).map((a) => (
          <button
            key={a}
            type="button"
            className={btnClass((overlay.animation ?? "none") === a)}
            onClick={() => {
              edit((o) => void (o.animation = a));
              const st = useEditor.getState();
              if (!st.isPlaying && st.currentTime < overlay.start + 1) {
                st.seek(Math.min(overlay.start + 1, overlay.end - 0.05));
              }
            }}
          >
            {a === "none" ? "None" : a === "pop" ? "Pop" : a === "typewriter" ? "Typewriter" : a === "slide" ? "Slide" : "Bounce"}
          </button>
        ))}
      </div>

      <div className={rowClass}>
        <span className={labelClass}>Where</span>
        {(["top", "middle", "bottom"] as TitleSpot[]).map((spot) => (
          <button
            key={spot}
            type="button"
            className={btnClass(spotOf(overlay) === spot)}
            onClick={() => edit((o) => applySpot(o, spot))}
          >
            {spot === "top" ? "Top" : spot === "middle" ? "Middle" : "Bottom"}
          </button>
        ))}
        <span className="text-[11px] text-coach-mute">or drag it on the video</span>
      </div>

      <div className={rowClass}>
        <span className={labelClass}>Shows</span>
        <button
          type="button"
          className={btnClass(showsOf(overlay, duration) === "first")}
          onClick={() => edit((o) => setWholeVideo(o, duration, false))}
        >
          First 5 seconds
        </button>
        <button
          type="button"
          className={btnClass(showsOf(overlay, duration) === "whole")}
          onClick={() => edit((o) => setWholeVideo(o, duration, true))}
        >
          Whole video
        </button>
      </div>

      <div className="mt-2 flex justify-end">
        <button
          type="button"
          className="text-[12px] text-coach-mute hover:text-white"
          onClick={() => {
            useEditor.getState().update((p) => void (p.overlays = p.overlays.filter((o) => o.id !== overlay.id)));
            useEditor.getState().select(null);
          }}
        >
          Remove title
        </button>
      </div>
    </div>
  );
}
