"use client";

import { useEffect, useRef } from "react";

/** Calls onGo once, when it first shows with `wanted` true. Renders nothing. */
export function AutoReel({ wanted, onGo }: { wanted: boolean; onGo: () => void }) {
  const done = useRef(false);
  useEffect(() => {
    if (wanted && !done.current) {
      done.current = true;
      onGo();
    }
  }, [wanted, onGo]);
  return null;
}
