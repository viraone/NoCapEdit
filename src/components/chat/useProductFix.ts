"use client";

import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { isTikTok } from "@/lib/coach/audience";
import { productFix, type ProductSight } from "@/lib/coach/productFix";
import { askProduct, productAvailable } from "@/lib/chat/chatBridge";
import { grabSourceFrame } from "@/lib/media/grabSourceFrame";
import { getFormat } from "@/lib/models/formats";
import { setManualPan } from "@/lib/models/project";
import { productInFrame, wordsFix } from "@/lib/coach/wordsSpot";
import { titleBox } from "@/lib/coach/titleCoverCheck";
import { BANNER_ID } from "@/lib/coach/banner";

export type ProductRow =
  | { state: "hidden" }
  | { state: "done"; text: string }
  | { state: "cut"; text: string; button: string; apply: () => void };

export function useProductFix(): { frame: ProductRow; words: ProductRow } {
  const project = useEditor((s) => s.project);
  const assetUrls = useEditor((s) => s.assetUrls);

  const first = project?.clips[0];
  const eligible = Boolean(
    project && first && isTikTok(project) && !first.reframe && productAvailable(),
  );
  const key = eligible && project && first
    ? [project.id, first.assetId, first.inPoint, first.width, first.height].join("|")
    : "";
  const url = eligible && first ? assetUrls[first.assetId] : undefined;

  const [sight, setSight] = useState<{ key: string; value: ProductSight | null } | null>(null);
  const [appliedKey, setAppliedKey] = useState("");
  const [movedKey, setMovedKey] = useState("");

  useEffect(() => {
    if (!eligible || !first || !url || sight?.key === key) return;
    let cancelled = false;
    void (async () => {
      let value: ProductSight | null = null;
      try {
        const t = Math.min(first.inPoint + 1, Math.max(first.inPoint, first.outPoint - 0.1));
        const jpeg = await grabSourceFrame(url, t, 640);
        value = jpeg ? await askProduct({ time: t, jpeg }) : null;
      } catch {
        value = null;
      }
      if (!cancelled) setSight({ key, value });
    })();
    return () => {
      cancelled = true;
    };
    // Runs once per clip + picture (key); `first` and `sight` are read from that same render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, url]);

  const fix =
    eligible && sight && sight.key === key && project && first
      ? productFix(
          first,
          getFormat(project.formatId).width / getFormat(project.formatId).height,
          sight.value,
        )
      : { kind: "unknown" as const };

  const apply = () => {
    if (fix.kind !== "cut" || !first) return;
    const pan = fix.pan;
    useEditor.getState().update((draft) => {
      const c = draft.clips.find((x) => x.id === first.id);
      if (c) setManualPan(c, pan);
    });
    setAppliedKey(key);
  };

  let frame: ProductRow = { state: "hidden" };
  if (fix.kind === "cut") frame = { state: "cut", text: fix.text, button: "Slide the picture", apply };
  else if (fix.kind === "ok" && appliedKey === key) frame = { state: "done", text: "The product now fits inside the 9:16 frame." };

  let words: ProductRow = { state: "hidden" };
  if (eligible && sight && sight.key === key && project && first && fix.kind === "ok" && sight.value && sight.value.seen) {
    const banner = project.overlays.find(
      (o) => o.kind === "text" && o.id.startsWith(BANNER_ID) && o.start <= 0.5,
    );
    if (banner && banner.kind === "text") {
      const framing = {
        sourceAspect: first.width / first.height,
        frameAspect: getFormat(project.formatId).width / getFormat(project.formatId).height,
        zoom: first.zoom,
        pan: first.pan,
      };
      const product = productInFrame(
        { left: sight.value.left, right: sight.value.right, top: sight.value.top, bottom: sight.value.bottom },
        framing,
      );
      const rectAt = (y: number) => titleBox(project, { ...banner, y }, banner.start);
      const wFix = wordsFix(rectAt, banner.y, product);
      if (wFix.kind === "covered") {
        const applyWords = () => {
          useEditor.getState().update((draft) => {
            const o = draft.overlays.find((x) => x.id === banner.id);
            if (o && o.kind === "text") o.y = wFix.y;
          });
          setMovedKey(key);
        };
        words = { state: "cut", text: wFix.text, button: "Move the words", apply: applyWords };
      } else if (wFix.kind === "ok" && movedKey === key) {
        words = { state: "done", text: "The typed words are clear of the product." };
      }
    }
  }

  return { frame, words };
}

