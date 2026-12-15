import {
  boxInside,
  panToShow,
  shownShare,
  visibleWindow,
  type Box,
  type Framing,
} from "@/lib/coach/productFrame";
import type { Clip } from "@/lib/models/project";

export type ProductSight = { seen: false } | ({ seen: true } & Box);

export type ProductFix =
  | { kind: "ok" }
  | { kind: "unknown" }
  | { kind: "toowide" }
  | {
      kind: "cut";
      shown: number;
      side: "left" | "right" | "top" | "bottom";
      pan: { x: number; y: number };
      text: string;
    };

export function productFix(
  clip: Pick<Clip, "width" | "height" | "zoom" | "pan" | "reframe">,
  frameAspect: number,
  sight: ProductSight | null,
): ProductFix {
  if (!sight || !sight.seen) return { kind: "unknown" };
  if (clip.reframe != null) return { kind: "unknown" };
  if (!(clip.width > 0) || !(clip.height > 0)) return { kind: "unknown" };

  const f: Framing = {
    sourceAspect: clip.width / clip.height,
    frameAspect,
    zoom: clip.zoom,
    pan: clip.pan,
  };
  const w = visibleWindow(f);
  const box: Box = {
    left: sight.left,
    right: sight.right,
    top: sight.top,
    bottom: sight.bottom,
  };

  if (boxInside(box, f)) return { kind: "ok" };

  if (
    box.right - box.left > w.right - w.left + 0.01 ||
    box.bottom - box.top > w.bottom - w.top + 0.01
  ) {
    return { kind: "toowide" };
  }

  const shown = shownShare(box, w);
  const pan = panToShow(box, f);

  const overshootLeft = w.left - box.left;
  const overshootRight = box.right - w.right;
  const overshootTop = w.top - box.top;
  const overshootBottom = box.bottom - w.bottom;

  let side: "left" | "right" | "top" | "bottom" = "left";
  let max = overshootLeft;
  if (overshootRight > max) {
    max = overshootRight;
    side = "right";
  }
  if (overshootTop > max) {
    max = overshootTop;
    side = "top";
  }
  if (overshootBottom > max) {
    max = overshootBottom;
    side = "bottom";
  }

  const text =
    "The product is cut off on the " +
    side +
    " of the 9:16 frame (" +
    Math.round(shown * 100) +
    "% of it shows). Slide the picture so all of it shows.";

  return { kind: "cut", shown, side, pan, text };
}
