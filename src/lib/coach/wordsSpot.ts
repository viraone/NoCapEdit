import { clearSpot, type Box as Rect } from "@/lib/coach/hookRules";
import { visibleWindow, type Box, type Framing } from "@/lib/coach/productFrame";

export function productInFrame(box: Box, f: Framing): Rect | null {
  const w = visibleWindow(f);
  const clamp = (v: number): number => Math.max(0, Math.min(1, v));

  const x0 = clamp((box.left - w.left) / (w.right - w.left));
  const x1 = clamp((box.right - w.left) / (w.right - w.left));
  const y0 = clamp((box.top - w.top) / (w.bottom - w.top));
  const y1 = clamp((box.bottom - w.top) / (w.bottom - w.top));

  if (x1 <= x0 || y1 <= y0) {
    return null;
  }

  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export type WordsFix =
  | { kind: "ok" }
  | { kind: "unknown" }
  | { kind: "covered"; y: number; text: string };

export function wordsFix(
  rectAt: (y: number) => Rect,
  currentY: number,
  product: Rect | null
): WordsFix {
  if (product === null) {
    return { kind: "unknown" };
  }

  const words = rectAt(currentY);
  const productArea = product.w * product.h;
  const overlapX = Math.max(
    0,
    Math.min(words.x + words.w, product.x + product.w) - Math.max(words.x, product.x)
  );
  const overlapY = Math.max(
    0,
    Math.min(words.y + words.h, product.y + product.h) - Math.max(words.y, product.y)
  );
  const overlap = productArea > 0 ? (overlapX * overlapY) / productArea : 0;

  if (overlap <= 0.02) {
    return { kind: "ok" };
  }

  const y = clearSpot(rectAt, currentY, [
    product,
    { x: 0, y: 0.66, w: 1, h: 0.34 },
    // TikTok covers the top of the screen (SAFE_ZONES.tiktok.top, 230 of 1920).
    { x: 0, y: 0, w: 1, h: 230 / 1920 },
  ]);

  if (y === null) {
    return { kind: "unknown" };
  }

  return {
    kind: "covered",
    y,
    text: "The typed words cover the product. Move them so it shows.",
  };
}
