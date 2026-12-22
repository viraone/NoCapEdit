"use client";

import { useState } from "react";
import { rateLines, type PostResult } from "@/lib/coach/postResults";
import { tiktokAdvice, ADVICE_NOTE } from "@/lib/coach/tiktokAdvice";

export function TikTokResultCard({
  post,
  onChange,
  onDelete,
}: {
  post: PostResult;
  onChange: () => void;
  onDelete: () => void;
}) {
  const [sure, setSure] = useState(false);
  const lines = rateLines(post);
  const advice = tiktokAdvice(post);

  return (
    <div
      data-tiktok-result={post.id}
      className="rounded-xl border border-coach-line p-4 space-y-3"
    >
      <div>
        <div className="text-[15px] font-medium text-white">{post.name}</div>
        <div className="text-[12px] text-coach-mute">numbers as of {post.savedAt}</div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-white/70">
        {lines.map((line) => (
          <span key={line.label} data-result-rate>
            {line.label}: <span className="text-white">{line.value}</span>
          </span>
        ))}
      </div>

      <div data-tiktok-advice className="space-y-2">
        <div className="text-[14px] font-medium text-white">Next time</div>
        {advice.length === 0 ? (
          <div className="text-[13px] text-coach-mute">
            Add views and average watch time to get advice.
          </div>
        ) : (
          <>
            {advice.map((line) => (
              <div
                key={line.id}
                data-advice={line.id}
                data-tone={line.tone}
                className="text-[14px] text-white/80"
              >
                <span
                  className={
                    "font-medium " +
                    (line.tone === "keep" ? "text-sys-green" : "text-coach-warn")
                  }
                >
                  {line.tone === "keep" ? "Keep: " : "Change: "}
                  {line.title}.
                </span>{" "}
                {line.text}
              </div>
            ))}
            <div className="text-[12px] text-coach-mute">{ADVICE_NOTE}</div>
          </>
        )}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          data-result-edit
          className="rounded-lg border border-coach-edge px-3 py-1.5 text-[13px] text-white/80 hover:text-white min-h-9"
          onClick={onChange}
        >
          Change the numbers
        </button>
        <button
          type="button"
          data-result-delete
          className="rounded-lg border border-coach-edge px-3 py-1.5 text-[13px] text-white/80 hover:text-white min-h-9"
          onClick={() => {
            if (sure) {
              onDelete();
            } else {
              setSure(true);
            }
          }}
        >
          {sure ? "Really delete?" : "Delete"}
        </button>
      </div>
    </div>
  );
}
