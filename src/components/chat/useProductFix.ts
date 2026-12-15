"use client";

import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { isTikTok } from "@/lib/coach/audience";
import { productFix, type ProductSight } from "@/lib/coach/productFix";
import { askProduct, productAvailable } from "@/lib/chat/chatBridge";
import { grabSourceFrame } from "@/lib/media/grabSourceFrame";
import { getFormat } from "@/lib/models/formats";
import { setManualPan } from "@/lib/models/project";

export type ProductRow =
  | { state: "hidden" }
  | { state: "done" }
  | { state: "cut"; text: string; apply: () => void };

export function useProductFix(): ProductRow {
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

  if (fix.kind === "cut") return { state: "cut", text: fix.text, apply };
  if (fix.kind === "ok" && appliedKey === key) return { state: "done" };
  return { state: "hidden" };
}

