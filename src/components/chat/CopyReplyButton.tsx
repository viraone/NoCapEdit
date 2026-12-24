"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyReplyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleClick = () => {
    void navigator.clipboard.writeText(text);
    setCopied(true);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setCopied(false);
    }, 1500);
  };

  return (
    <button
      type="button"
      data-copy-reply
      aria-label={copied ? "Copied" : "Copy reply"}
      title={copied ? "Copied" : "Copy"}
      onClick={handleClick}
      className="flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md text-label-3 hover:bg-white/10 hover:text-white md:min-h-7 md:min-w-7"
    >
      {copied ? (
        <>
          <Check size={15} aria-hidden />
          <span className="pr-1 text-[11px]">Copied</span>
        </>
      ) : (
        <Copy size={15} aria-hidden />
      )}
    </button>
  );
}
