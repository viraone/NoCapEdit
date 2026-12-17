"use client";
import { useEffect, useState } from "react";
import { grabSourceFrame } from "@/lib/media/grabSourceFrame";

const cache = new Map<string, string>();

export function ClipPicture(props: { url: string; time: number }) {
  const { url, time } = props;
  const [jpeg, setJpeg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const key = `${url}@${time.toFixed(1)}`;
    const cached = cache.get(key);
    if (cached) {
      Promise.resolve().then(() => {
        if (!cancelled) setJpeg(cached);
      });
      return;
    }
    grabSourceFrame(url, time, 240).then((result) => {
      if (cancelled) return;
      if (result) {
        cache.set(key, result);
        setJpeg(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [url, time]);

  const style = jpeg
    ? {
        backgroundImage: `url("${jpeg.startsWith("data:") ? jpeg : `data:image/jpeg;base64,${jpeg}`}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }
    : undefined;

  return (
    <div
      className="mt-1 h-[68px] w-[120px] shrink-0 overflow-hidden rounded bg-sys-gray3"
      data-testid="coach-clip-picture"
      style={style}
    />
  );
}
