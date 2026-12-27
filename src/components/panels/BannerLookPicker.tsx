"use client";

import { useState } from "react";
import {
  BANNER_COLOR_DOTS,
  BANNER_LOOKS,
  type BannerLookId,
} from "@/lib/banners/bannerLooks";

export function BannerLookPicker({
  activeLook,
  detectedBoxColor,
  onSelect,
}: {
  activeLook: BannerLookId;
  detectedBoxColor: string | null;
  onSelect: (id: BannerLookId) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-label-2">
        Pick a look
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {BANNER_LOOKS.map((preset) => {
          const isSelected = activeLook === preset.id;
          const buttonClass = isSelected
            ? "border-sys-blue bg-sys-blue/15"
            : "border-white/10 bg-sys-gray5 hover:border-white/25";

          let previewContent = null;

          if (preset.id === "original") {
            previewContent = (
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                style={{ background: detectedBoxColor ?? "#4cdb83", color: "#000" }}
              >
                Abc
              </span>
            );
          } else if (preset.id === "yellow-sticker") {
            previewContent = (
              <span
                className="-rotate-3 rounded px-1.5 py-0.5 text-[10px] font-bold shadow-[1.5px_1.5px_0_#111]"
                style={{ background: "#facc15", color: "#111" }}
              >
                ABC
              </span>
            );
          } else if (preset.id === "red-bar") {
            previewContent = (
              <span
                className="w-[90%] rounded px-1 py-0.5 text-center text-[10px] font-bold"
                style={{ background: "#ef4444", color: "#fff" }}
              >
                Abc
              </span>
            );
          } else if (preset.id === "white-box") {
            previewContent = (
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                style={{ background: "#ffffff", color: "#111" }}
              >
                Abc
              </span>
            );
          } else if (preset.id === "black-box") {
            previewContent = (
              <span
                className="rounded border border-white/25 px-1.5 py-0.5 text-[10px] font-bold"
                style={{ background: "#111111", color: "#fff" }}
              >
                Abc
              </span>
            );
          } else if (preset.id === "words-only") {
            previewContent = (
              <span
                className="text-[10px] font-bold text-white"
                style={{ textShadow: "1px 1px 2px rgba(0,0,0,0.8)" }}
              >
                Abc
              </span>
            );
          }

          return (
            <button
              key={preset.id}
              type="button"
              data-banner-look={preset.id}
              onClick={() => onSelect(preset.id)}
              className={`flex flex-col items-center justify-center rounded border p-1 ${buttonClass}`}
            >
              <div className="h-6 w-full rounded bg-black/90 flex items-center justify-center px-1">
                {previewContent}
              </div>
              <span className="mt-1 block truncate text-[12px] font-semibold text-white">
                {preset.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BannerColorDots({
  hasBox,
  boxColor,
  textColor,
  onBoxColor,
  onTextColor,
}: {
  hasBox: boolean;
  boxColor: string;
  textColor: string;
  onBoxColor: (c: string) => void;
  onTextColor: (c: string) => void;
}) {
  const [target, setTarget] = useState<"box" | "text">(hasBox ? "box" : "text");
  const activeTarget = hasBox ? target : "text";
  const activeColor = activeTarget === "box" ? boxColor : textColor;

  return (
    <div className="flex items-center justify-end gap-2 flex-wrap">
      {hasBox && (
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTarget("box")}
            className={`text-[12px] font-semibold px-2.5 py-1 rounded-full ${
              activeTarget === "box" ? "bg-white/20 text-white" : "bg-white/5 text-white/60"
            }`}
          >
            Box
          </button>
          <button
            type="button"
            onClick={() => setTarget("text")}
            className={`text-[12px] font-semibold px-2.5 py-1 rounded-full ${
              activeTarget === "text" ? "bg-white/20 text-white" : "bg-white/5 text-white/60"
            }`}
          >
            Words
          </button>
        </div>
      )}
      <div className="flex gap-1.5">
        {BANNER_COLOR_DOTS.map((hex) => {
          const isActive = activeColor.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              aria-label="Pick colour"
              onClick={() => {
                if (activeTarget === "box") {
                  onBoxColor(hex);
                } else {
                  onTextColor(hex);
                }
              }}
              className={`h-7 w-7 rounded-full border border-white/30 ${
                isActive ? "ring-2 ring-sys-blue ring-offset-2 ring-offset-sys-gray5" : ""
              }`}
              style={{ background: hex }}
            />
          );
        })}
        <label
          className="relative h-7 w-7 rounded-full border border-white/30 flex items-center justify-center text-[13px] font-bold text-white cursor-pointer"
          style={{
            background:
              "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)",
          }}
        >
          +
          <input
            type="color"
            className="absolute inset-0 opacity-0 cursor-pointer"
            value={activeColor}
            onChange={(e) => {
              if (activeTarget === "box") {
                onBoxColor(e.target.value);
              } else {
                onTextColor(e.target.value);
              }
            }}
            aria-label="Custom colour"
          />
        </label>
      </div>
    </div>
  );
}
