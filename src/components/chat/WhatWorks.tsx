"use client";

import { useEffect, useMemo } from "react";
import { useResults } from "@/lib/coach/resultsStore";
import { whatWorks } from "@/lib/coach/whatWorks";

export function WhatWorks() {
  const posts = useResults((s) => s.posts);
  const load = useResults((s) => s.load);

  useEffect(() => {
    load();
  }, [load]);

  const igPosts = useMemo(() => posts.filter((p) => p.platform !== "tiktok"), [posts]);
  const works = useMemo(() => whatWorks(igPosts), [igPosts]);

  return (
    <div data-works className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2">
      <p data-works-note className="text-[11px] text-label-3">
        {works.note}
      </p>

      {works.measure !== null && (
        <>
          <p data-works-measure className="mt-2 text-[12px] font-semibold text-white">
            Compared by: {works.measureName}
          </p>

          <div className="mt-2 space-y-3">
            {works.findings.map((finding) => {
              const maxValue = Math.max(...finding.groups.map((g) => g.value), 0);
              return (
                <div key={finding.id} data-works-finding={finding.id}>
                  <p className="text-[11px] font-medium text-white">{finding.title}</p>
                  <p data-works-verdict className="text-[11px] text-label-3">
                    {finding.verdict}
                  </p>

                  <div className="mt-1 space-y-1">
                    {finding.groups.map((group) => {
                      const widthPercent = maxValue > 0 ? (group.value / maxValue) * 100 : 0;
                      const valueDisplay =
                        works.measure === "watched"
                          ? `${group.value}%`
                          : `${group.value}`;
                      const postsLabel =
                        group.posts === 1 ? `(${group.posts} post)` : `(${group.posts} posts)`;

                      return (
                        <div
                          key={group.name}
                          data-works-group
                          className="flex items-center gap-2 text-[11px]"
                        >
                          <span className="w-20 shrink-0 truncate text-white">{group.name}</span>
                          <span className="w-12 shrink-0 text-right text-label-3">{valueDisplay}</span>
                          <span className="w-16 shrink-0 text-right text-label-3">{postsLabel}</span>
                          <div className="h-1 flex-1 rounded bg-sys-gray4">
                            <div
                              className="h-full rounded bg-sys-blue"
                              style={{ width: `${widthPercent}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {works.bestHooks.length > 0 && (
            <div className="mt-3">
              <p className="text-[11px] font-medium text-white">Your best hooks</p>
              <div className="mt-1 space-y-1">
                {works.bestHooks.map((hook, index) => (
                  <div
                    key={`${hook.name}-${index}`}
                    data-works-hook
                    className="text-[11px] text-label-3"
                  >
                    <span className="text-white">&quot;{hook.hook}&quot;</span>
                    <span className="ml-1">({hook.name})</span>
                    <span className="ml-1">
                      {works.measure === "watched" ? `${hook.value}%` : hook.value}
                    </span>
                    {hook.skipPercent !== null && (
                      <span className="ml-1">skipped early {hook.skipPercent}%</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
