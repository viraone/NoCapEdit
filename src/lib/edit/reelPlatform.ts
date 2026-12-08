import type { ReelInfo } from "@/lib/models/project";

export type ReelPlatform = ReelInfo["platform"];

export function reelsFor<T extends { reel?: ReelInfo | null }>(reels: T[], platform: ReelPlatform): T[] {
  return reels.filter((r) => r.reel?.platform === platform);
}

export function reelsTool(platform: ReelPlatform): "reels" | "tiktok" {
  return platform === "tiktok" ? "tiktok" : "reels";
}

export function reelsHref(sourceId: string, platform: ReelPlatform): string {
  return `/editor?id=${sourceId}&tool=${reelsTool(platform)}`;
}

export function reelFormatId(sourceFormatId: string, platform: ReelPlatform): string {
  return platform === "tiktok" ? "tiktok" : sourceFormatId;
}
