import type { CoverStyle, CoverStyleDef, CoverBoxPad } from "@/lib/coach/coverArt";
import { coverBoxHeight } from "@/lib/coach/coverArt";

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/**
 * Paints the cover words once layout is known.
 * Assumes the caller has already set ctx.font, ctx.textAlign and ctx.textBaseline.
 */
export function paintWords(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  p: {
    styleDef: CoverStyleDef;
    lines: string[];
    centerX: number;
    centerY: number;
    startY: number;
    lineHeight: number;
    blockHeight: number;
    fontSize: number;
    pad: CoverBoxPad;
    style: CoverStyle;
    measureAt: (line: string, fontSize: number) => number;
  },
): void {
  const { styleDef, lines, centerX, centerY, startY, lineHeight, blockHeight, fontSize, pad, style, measureAt } = p;

  if (styleDef.box !== null) {
    const boxHeight = coverBoxHeight(fontSize, style);
    const radius = fontSize * 0.22;
    ctx.fillStyle = styleDef.box;
    if (styleDef.shadow) {
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = fontSize * 0.14;
      ctx.shadowOffsetY = fontSize * 0.07;
    }

    // Every box first, then every word: a shadow can never sit on a letter.
    lines.forEach((line, i) => {
      const width = measureAt(line, fontSize) + pad.x * 2 * fontSize;
      const y = startY + i * lineHeight;
      roundedRect(ctx as CanvasRenderingContext2D, centerX - width / 2, y - boxHeight / 2, width, boxHeight, radius);
      ctx.fill();
    });

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.fillStyle = styleDef.fill;
    lines.forEach((line, i) => {
      ctx.fillText(line, centerX, startY + i * lineHeight);
    });
  } else if (styleDef.hollow) {
    ctx.lineJoin = "round";
    ctx.lineWidth = fontSize * 0.07;
    ctx.strokeStyle = styleDef.stroke ?? "black";

    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      if (styleDef.shadow) {
        ctx.shadowColor = "rgba(0,0,0,0.6)";
        ctx.shadowBlur = fontSize * 0.14;
        ctx.shadowOffsetY = fontSize * 0.07;
      }
      ctx.strokeText(line, centerX, y);
    });

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  } else if (styleDef.glow) {
    const glowColor = styleDef.glow;

    // Glow pass 1: shadowBlur = fontSize * 0.5
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = fontSize * 0.5;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = glowColor;
    lines.forEach((line, i) => {
      ctx.fillText(line, centerX, startY + i * lineHeight);
    });

    // Glow pass 2: shadowBlur = fontSize * 0.25
    ctx.shadowBlur = fontSize * 0.25;
    lines.forEach((line, i) => {
      ctx.fillText(line, centerX, startY + i * lineHeight);
    });

    // Reset shadow
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    // Thin outline
    ctx.lineJoin = "round";
    ctx.lineWidth = fontSize * 0.05;
    ctx.strokeStyle = styleDef.stroke ?? "black";
    lines.forEach((line, i) => {
      ctx.strokeText(line, centerX, startY + i * lineHeight);
    });

    // Crisp fill
    ctx.fillStyle = styleDef.fill;
    lines.forEach((line, i) => {
      ctx.fillText(line, centerX, startY + i * lineHeight);
    });
  } else if (styleDef.gradient && styleDef.gradient.length >= 2) {
    const top = centerY - blockHeight / 2;
    const bottom = centerY + blockHeight / 2;
    const grad = ctx.createLinearGradient(0, top, 0, bottom);
    const n = styleDef.gradient.length;
    styleDef.gradient.forEach((color, i) => {
      grad.addColorStop(i / (n - 1), color);
    });

    ctx.lineJoin = "round";
    ctx.lineWidth = fontSize * 0.16;
    ctx.strokeStyle = styleDef.stroke ?? "black";
    ctx.fillStyle = grad;

    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = fontSize * 0.14;
      ctx.shadowOffsetY = fontSize * 0.07;
      ctx.strokeText(line, centerX, y);
    });

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    lines.forEach((line, i) => {
      ctx.fillText(line, centerX, startY + i * lineHeight);
    });
  } else if (styleDef.dropFx) {
    const fx = styleDef.dropFx;
    const fs = fontSize;

    // Shadow copy pass
    ctx.lineJoin = "round";
    ctx.lineWidth = fs * 0.16;
    ctx.strokeStyle = fx.color;
    ctx.fillStyle = fx.color;
    if (fx.blur > 0) {
      ctx.shadowColor = fx.color;
      ctx.shadowBlur = fs * fx.blur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    } else {
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    }
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      ctx.strokeText(line, centerX + fs * fx.dx, y + fs * fx.dy);
    });
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      ctx.fillText(line, centerX + fs * fx.dx, y + fs * fx.dy);
    });

    // Reset shadow
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    // Face pass
    ctx.lineJoin = "round";
    ctx.lineWidth = fs * 0.16;
    ctx.strokeStyle = styleDef.stroke ?? "black";
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      ctx.strokeText(line, centerX, y);
    });
    ctx.fillStyle = styleDef.fill;
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      ctx.fillText(line, centerX, y);
    });
  } else if (styleDef.extrude) {
    const ex = styleDef.extrude;
    const fs = fontSize;
    const steps = 28;
    const total = fs * ex.depth;

    // Extrude pass
    ctx.lineJoin = "round";
    ctx.lineWidth = fs * 0.16;
    ctx.strokeStyle = ex.color;
    ctx.fillStyle = ex.color;
    for (let s = steps; s >= 1; s--) {
      const offset = total * s / steps;
      if (s === steps) {
        ctx.shadowColor = "rgba(0,0,0,0.6)";
        ctx.shadowBlur = fs * 0.14;
        ctx.shadowOffsetY = fs * 0.07;
      } else {
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      }
      lines.forEach((line, i) => {
        const y = startY + i * lineHeight;
        ctx.strokeText(line, centerX + offset, y + offset);
      });
      lines.forEach((line, i) => {
        const y = startY + i * lineHeight;
        ctx.fillText(line, centerX + offset, y + offset);
      });
    }

    // Reset shadow
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Face pass
    ctx.lineJoin = "round";
    ctx.lineWidth = fs * 0.16;
    ctx.strokeStyle = styleDef.stroke ?? "black";
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      ctx.strokeText(line, centerX, y);
    });
    ctx.fillStyle = styleDef.fill;
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      ctx.fillText(line, centerX, y);
    });
  } else {
    ctx.lineJoin = "round";
    ctx.lineWidth = fontSize * 0.16;
    ctx.strokeStyle = styleDef.stroke ?? "black";
    ctx.fillStyle = styleDef.fill;

    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = fontSize * 0.14;
      ctx.shadowOffsetY = fontSize * 0.07;
      ctx.strokeText(line, centerX, y);
    });

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    lines.forEach((line, i) => {
      ctx.fillText(line, centerX, startY + i * lineHeight);
    });
  }
}
