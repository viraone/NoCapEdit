"use client";

import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CoachArea } from "./CoachArea";

/**
 * The coach's chips and cards are one piece of React that can sit in two places on screen: at
 * the top of the chat's list, or in the side column of the expanded panel. The same DOM node is
 * moved between the two slots, so making the panel bigger or smaller starts nothing again: the
 * chip that is open, a report that is running and the report question all stay as they were.
 */
function makeHost(): HTMLDivElement | null {
  if (typeof document === "undefined") return null;
  const host = document.createElement("div");
  // No box of its own: the slot is the coach's parent for layout, so the chips row stays pinned to it.
  host.style.display = "contents";
  host.dataset.coachHost = "";
  return host;
}

export function CoachSlot({ side }: { side: boolean }) {
  const [host] = useState(makeHost);

  // After every render, since a slot can appear later than this component does.
  useLayoutEffect(() => {
    if (!host) return;
    const slot = document.querySelector(`[data-coach-slot="${side ? "side" : "list"}"]`);
    if (slot && host.parentElement !== slot) slot.prepend(host);
  });

  return host ? createPortal(<CoachArea />, host) : null;
}
