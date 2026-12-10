"use client";
import {
  COVER_STYLES,
  COVER_STYLE_KEYS,
  type CoverStyle,
} from "@/lib/coach/coverArt";

export const TEXT_STYLE_KEYS = COVER_STYLE_KEYS.filter(
  (s) => COVER_STYLES[s].box === null && !COVER_STYLES[s].hollow && !COVER_STYLES[s].glow && !COVER_STYLES[s].gradient && !COVER_STYLES[s].dropFx && !COVER_STYLES[s].extrude,
);
export const OUTLINE_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => COVER_STYLES[s].hollow === true);
export const GLOW_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => !!COVER_STYLES[s].glow);
export const GRADIENT_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => !!COVER_STYLES[s].gradient);
export const SHADOW_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => !!COVER_STYLES[s].dropFx);
export const THREED_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => !!COVER_STYLES[s].extrude);
export const BOX_STYLE_KEYS = COVER_STYLE_KEYS.filter((s) => COVER_STYLES[s].box !== null);

export function WordStyleSwatches({ value, onPick }: { value: CoverStyle | null; onPick: (style: CoverStyle) => void }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-0.5 text-[11px] text-label-3">Text</span>
        {TEXT_STYLE_KEYS.map((s) => {
          const def = COVER_STYLES[s];
          return (
            <button
              key={s}
              type="button"
              data-cover-style={s}
              aria-pressed={value === s}
              aria-label={def.label}
              title={def.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(s)}
              className={
                "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                (value === s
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
              aria-pressed={value === s}
              aria-label={def.label}
              title={def.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(s)}
              className={
                "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                (value === s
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
              aria-pressed={value === s}
              aria-label={def.label}
              title={def.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(s)}
              className={
                "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                (value === s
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
              aria-pressed={value === s}
              aria-label={def.label}
              title={def.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(s)}
              className={
                "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                (value === s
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
              aria-pressed={value === s}
              aria-label={def.label}
              title={def.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(s)}
              className={
                "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                (value === s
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
              aria-pressed={value === s}
              aria-label={def.label}
              title={def.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(s)}
              className={
                "rounded-lg border px-2 py-1 text-[15px] font-extrabold leading-none " +
                (value === s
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
              aria-pressed={value === s}
              aria-label={def.label}
              title={def.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(s)}
              className={
                "rounded-lg border px-2 py-1 text-[13px] font-extrabold leading-none " +
                (value === s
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
    </>
  );
}
