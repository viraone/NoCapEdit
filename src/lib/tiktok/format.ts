/** Formats a TikTok view count concisely for grid tiles and player details. */
export function formatViews(count: number | null): string {
  if (count === null || !Number.isFinite(count) || count < 0) return "Views unknown";
  if (count === 1) return "1 view";
  if (count < 1000) return `${Math.round(count)} views`;
  if (count < 1_000_000) {
    const k = count / 1000;
    return `${k >= 100 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, "")}K views`;
  }
  const m = count / 1_000_000;
  return `${m.toFixed(1).replace(/\.0$/, "")}M views`;
}

/** Formats a Unix-seconds timestamp as a readable short date (e.g. "Dec 28, 2026"). */
export function formatPostedDate(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return "Unknown date";
  return new Date(timestamp * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Formats the Refresh progress notice (e.g. "Saving 3 of 16"). */
export function formatRefreshProgress(progress: { stage: string; current?: number; total?: number } | null): string {
  if (!progress) return "";
  if (progress.stage === "saving" && typeof progress.current === "number" && typeof progress.total === "number" && progress.total > 0) {
    return `Saving ${progress.current} of ${progress.total}`;
  }
  return "Checking TikTok…";
}
