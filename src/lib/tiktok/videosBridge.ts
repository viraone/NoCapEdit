/** One saved/public TikTok video item returned by the desktop shell. */
export interface TiktokVideoItem {
  id: string;
  caption: string;
  firstLine: string;
  viewCount: number | null;
  timestamp: number;
  removed: boolean;
  saved: boolean;
  hasCover: boolean;
}

export interface TiktokVideosProgress {
  stage: "listing" | "saving" | string;
  current?: number;
  total?: number;
  id?: string;
}

export interface TiktokVideosListResult {
  available: boolean;
  account: string | null;
  updatedAt: number | null;
  items: TiktokVideoItem[];
  ytdlpAvailable: boolean;
  refreshing?: boolean;
  progress?: TiktokVideosProgress | null;
}

export interface TiktokVideosRefreshResult {
  ok: boolean;
  error: string | null;
  account: string | null;
  updatedAt: number | null;
  items: TiktokVideoItem[];
}

export interface TiktokVideoDownloadResult {
  ok: boolean;
  error: string | null;
  file: string | null;
}

export interface TiktokVideosBridge {
  info(): Promise<{ available: boolean; account: string | null }>;
  list(): Promise<TiktokVideosListResult>;
  refresh(): Promise<TiktokVideosRefreshResult>;
  onProgress(fn: ((progress: TiktokVideosProgress) => void) | null): void;
  download?(id: string): Promise<TiktokVideoDownloadResult>;
}

const VIDEO_ID_RE = /^\d{1,32}$/;

/** Desktop-only TikTok videos bridge; returns `null` on the website. */
export function tiktokVideosBridge(): TiktokVideosBridge | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { nocapDesktop?: { tiktokVideos?: TiktokVideosBridge } }).nocapDesktop?.tiktokVideos ?? null;
}

/** App-origin URL for a cached cover JPG (digits-only id). */
export function tiktokCoverSrc(id: string): string | null {
  if (!VIDEO_ID_RE.test(id)) return null;
  return `/tiktok-media/cover/${id}.jpg`;
}

/** App-origin URL for a cached MP4 video (digits-only id). */
export function tiktokVideoSrc(id: string): string | null {
  if (!VIDEO_ID_RE.test(id)) return null;
  return `/tiktok-media/video/${id}.mp4`;
}
