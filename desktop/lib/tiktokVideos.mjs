// Pure rules for the desktop "TikTok videos" feature: validates account names and video ids,
// parses yt-dlp's public playlist JSON, merges old saved items with a fresh public list, and
// builds safe paths inside the data folder's `tiktok/` directory.

export const TIKTOK_MEDIA_PREFIX = "/tiktok-media/";
export const DEFAULT_YTDLP_BIN = "/opt/homebrew/bin/yt-dlp";
export const DEFAULT_FFMPEG_BIN_DIR = "/opt/homebrew/bin";

const ACCOUNT_RE = /^[A-Za-z0-9._]{1,24}$/;
const VIDEO_ID_RE = /^\d{1,32}$/;

/**
 * Validates and extracts `{ account }` from `~/.config/nocap-edit/tiktok.json`.
 * Returns `null` when missing or invalid so the feature stays hidden.
 * @param {string} raw
 * @returns {{ account: string } | null}
 */
export function parseAccountConfig(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const rawAccount = typeof parsed.account === "string" ? parsed.account.trim().replace(/^@+/, "") : "";
  if (!ACCOUNT_RE.test(rawAccount)) return null;
  return { account: rawAccount };
}

/**
 * Strict digits-only TikTok video id check (rejects slashes, dots, empty strings, or non-digits).
 * @param {unknown} value
 * @returns {value is string}
 */
export function isVideoId(value) {
  return typeof value === "string" && VIDEO_ID_RE.test(value);
}

/**
 * Parses an app://nocap/tiktok-media/{cover|video}/{id}.{jpg|mp4} pathname.
 * @param {string} pathname
 * @returns {{ kind: "cover" | "video", id: string, ext: "jpg" | "mp4" } | null}
 */
export function parseTiktokMediaPath(pathname) {
  if (typeof pathname !== "string") return null;
  const match = /^\/tiktok-media\/(cover|video)\/(\d{1,32})\.(jpg|mp4)$/.exec(pathname);
  if (!match) return null;
  const [, kind, id, ext] = match;
  if ((kind === "cover" && ext !== "jpg") || (kind === "video" && ext !== "mp4")) return null;
  return { kind: /** @type {"cover" | "video"} */ (kind), id, ext: /** @type {"jpg" | "mp4"} */ (ext) };
}

/**
 * Parses yt-dlp YYYYMMDD upload_date into Unix seconds (UTC midnight) as a fallback when timestamp is absent.
 * @param {unknown} uploadDate
 * @returns {number}
 */
function parseUploadDate(uploadDate) {
  if (typeof uploadDate !== "string" || !/^\d{8}$/.test(uploadDate)) return 0;
  const y = Number(uploadDate.slice(0, 4));
  const m = Number(uploadDate.slice(4, 6)) - 1;
  const d = Number(uploadDate.slice(6, 8));
  const ms = Date.UTC(y, m, d);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
}

/**
 * Picks a safe HTTPS cover URL from yt-dlp's thumbnails list.
 * @param {unknown} thumbnails
 * @param {unknown} directThumbnail
 * @returns {string | null}
 */
export function pickCoverUrl(thumbnails, directThumbnail) {
  /** @type {string[]} */
  const candidates = [];
  if (Array.isArray(thumbnails)) {
    const ordered = [...thumbnails].sort((a, b) => {
      const aPref = a && a.id === "cover" ? 0 : a && a.id === "originCover" ? 1 : 2;
      const bPref = b && b.id === "cover" ? 0 : b && b.id === "originCover" ? 1 : 2;
      return aPref - bPref;
    });
    for (const t of ordered) {
      if (t && typeof t.url === "string") candidates.push(t.url);
    }
  }
  if (typeof directThumbnail === "string") candidates.push(directThumbnail);
  for (const raw of candidates) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "https:") return parsed.toString();
    } catch {
      // ignore invalid URLs
    }
  }
  return null;
}

/**
 * Extracts the first non-empty line of a caption for tile display.
 * @param {string} caption
 * @returns {string}
 */
export function firstCaptionLine(caption) {
  if (typeof caption !== "string") return "";
  for (const line of caption.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed) return trimmed;
  }
  return "";
}

/**
 * Parses `yt-dlp --flat-playlist --dump-single-json` output into normalized items sorted newest first.
 * @param {string} raw
 * @param {string} account
 * @returns {Array<{
 *   id: string,
 *   url: string,
 *   caption: string,
 *   viewCount: number | null,
 *   timestamp: number,
 *   coverUrl: string | null,
 * }>}
 */
export function parsePlaylistJson(raw, account) {
  if (!ACCOUNT_RE.test(account)) throw new Error("Invalid TikTok account name.");
  const data = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data) || !Array.isArray(data.entries)) {
    throw new Error("TikTok video list was incomplete.");
  }
  const entries = data.entries;
  /** @type {Map<string, { id: string, url: string, caption: string, viewCount: number | null, timestamp: number, coverUrl: string | null }>} */
  const byId = new Map();

  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const rawId = entry.id !== undefined && entry.id !== null ? String(entry.id) : "";
    if (!isVideoId(rawId)) continue;
    const captionRaw = typeof entry.description === "string" && entry.description.trim()
      ? entry.description
      : typeof entry.title === "string"
        ? entry.title
        : "";
    const viewCount = typeof entry.view_count === "number" && Number.isFinite(entry.view_count)
      ? Math.max(0, Math.round(entry.view_count))
      : null;
    const timestamp = typeof entry.timestamp === "number" && Number.isFinite(entry.timestamp) && entry.timestamp > 0
      ? Math.round(entry.timestamp)
      : parseUploadDate(entry.upload_date);
    byId.set(rawId, {
      id: rawId,
      url: `https://www.tiktok.com/@${account}/video/${rawId}`,
      caption: captionRaw.trim(),
      viewCount,
      timestamp,
      coverUrl: pickCoverUrl(entry.thumbnails, entry.thumbnail),
    });
  }

  return sortNewestFirst([...byId.values()]);
}

/**
 * Checks whether a `yt-dlp --flat-playlist --dump-single-json` response represents a full,
 * clean read before allowing missing videos to be marked no longer public.
 * @param {string} raw
 * @param {string} account
 * @param {string} [stderr]
 * @returns {{ complete: boolean, error: string | null, items: ReturnType<typeof parsePlaylistJson> }}
 */
export function parsePlaylistResult(raw, account, stderr = "") {
  const items = parsePlaylistJson(raw, account);
  const data = JSON.parse(raw);
  const entries = data.entries;
  const hasStderrError = typeof stderr === "string" && /(?:^|\r?\n)\s*ERROR:/i.test(stderr);
  const hasPartialFlag =
    data.partial === true ||
    data.incomplete === true ||
    data.truncated === true ||
    data.has_more === true;
  const missingByCount =
    typeof data.playlist_count === "number" &&
    Number.isFinite(data.playlist_count) &&
    data.playlist_count > entries.length;
  const hasBrokenEntry = entries.some(
    (entry) =>
      entry === null ||
      (entry && typeof entry === "object" && (typeof entry.error === "string" || entry._type === "error")),
  );

  if (hasStderrError || hasPartialFlag || missingByCount || hasBrokenEntry) {
    return {
      complete: false,
      error: "Could not read the full TikTok video list right now. Kept your saved videos.",
      items,
    };
  }
  return { complete: true, error: null, items };
}

/**
 * Sorts items newest first by timestamp, breaking ties by numeric video id descending.
 * @template {{ id: string, timestamp: number }} T
 * @param {T[]} items
 * @returns {T[]}
 */
export function sortNewestFirst(items) {
  return [...items].sort((a, b) => {
    const diff = (b.timestamp || 0) - (a.timestamp || 0);
    if (diff !== 0) return diff;
    if (b.id.length !== a.id.length) return b.id.length - a.id.length;
    return b.id.localeCompare(a.id);
  });
}

/**
 * Merges previously stored catalog items with newly fetched public items.
 * - Items in `freshItems` get updated `viewCount`, `caption`, `timestamp`, and `removed: false`.
 * - Previously saved items (`savedIds.has(id)`) missing from `freshItems` are kept with `removed: true`.
 * - Never-saved items missing from `freshItems` are dropped.
 * @param {Array<{ id: string, url: string, caption: string, viewCount: number | null, timestamp: number, removed?: boolean }>} oldItems
 * @param {Array<{ id: string, url: string, caption: string, viewCount: number | null, timestamp: number, coverUrl?: string | null }>} freshItems
 * @param {Set<string>} savedIds
 * @returns {Array<{ id: string, url: string, caption: string, viewCount: number | null, timestamp: number, removed: boolean, saved: boolean, coverUrl: string | null }>}
 */
export function mergeCatalog(oldItems, freshItems, savedIds) {
  /** @type {Map<string, { id: string, url: string, caption: string, viewCount: number | null, timestamp: number, removed: boolean, saved: boolean, coverUrl: string | null }>} */
  const merged = new Map();

  for (const oldItem of oldItems) {
    if (!oldItem || !isVideoId(oldItem.id)) continue;
    if (!savedIds.has(oldItem.id)) continue;
    merged.set(oldItem.id, {
      id: oldItem.id,
      url: oldItem.url,
      caption: typeof oldItem.caption === "string" ? oldItem.caption : "",
      viewCount: typeof oldItem.viewCount === "number" ? oldItem.viewCount : null,
      timestamp: typeof oldItem.timestamp === "number" ? oldItem.timestamp : 0,
      removed: true,
      saved: true,
      coverUrl: null,
    });
  }

  for (const fresh of freshItems) {
    if (!fresh || !isVideoId(fresh.id)) continue;
    const prev = merged.get(fresh.id);
    merged.set(fresh.id, {
      id: fresh.id,
      url: fresh.url,
      caption: fresh.caption || prev?.caption || "",
      viewCount: fresh.viewCount !== null ? fresh.viewCount : (prev?.viewCount ?? null),
      timestamp: fresh.timestamp > 0 ? fresh.timestamp : (prev?.timestamp ?? 0),
      removed: false,
      saved: savedIds.has(fresh.id),
      coverUrl: fresh.coverUrl ?? null,
    });
  }

  return sortNewestFirst([...merged.values()]);
}

/**
 * Parses an HTTP Range header (`bytes=start-end`) against total file size.
 * Returns `null` when absent or unsatisfiable.
 * @param {string | null} header
 * @param {number} size
 * @returns {{ start: number, end: number } | null}
 */
export function parseByteRange(header, size) {
  if (typeof header !== "string" || size <= 0) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (rawStart === "" && rawEnd === "") return null;

  let start;
  let end;
  if (rawStart === "") {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === "" ? size - 1 : Math.min(size - 1, Number(rawEnd));
  }

  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || start >= size) {
    return null;
  }
  return { start, end };
}

/**
 * Safe plain-English message when yt-dlp is not found at `/opt/homebrew/bin/yt-dlp`.
 * @param {string} [binPath]
 * @returns {string}
 */
export function ytDlpMissingMessage(binPath = DEFAULT_YTDLP_BIN) {
  return `yt-dlp is not installed at ${binPath}. Install yt-dlp first, then press Refresh.`;
}

/**
 * yt-dlp argument list for listing a public TikTok profile (never reads user yt-dlp config).
 * @param {string} account
 * @returns {string[]}
 */
export function playlistArgs(account) {
  if (!ACCOUNT_RE.test(account)) throw new Error("Invalid TikTok account name.");
  return [
    "--ignore-config",
    "--flat-playlist",
    "--dump-single-json",
    "--no-warnings",
    `https://www.tiktok.com/@${account}`,
  ];
}

/**
 * yt-dlp argument list for saving one H.264 MP4 video (never reads user yt-dlp config).
 * @param {string} outTemplate
 * @param {string} videoUrl
 * @param {string} [ffmpegDir]
 * @returns {string[]}
 */
export function downloadArgs(outTemplate, videoUrl, ffmpegDir = DEFAULT_FFMPEG_BIN_DIR) {
  return [
    "--ignore-config",
    "-S", "vcodec:h264,res,ext:mp4:m4a",
    "-f", "bv*[vcodec^=avc]+ba/b[vcodec^=avc]/bv*[vcodec^=h264]+ba/b[vcodec^=h264]/b[ext=mp4]/b",
    "--merge-output-format", "mp4",
    "--ffmpeg-location", ffmpegDir,
    "--no-playlist",
    "--no-warnings",
    "-o", outTemplate,
    videoUrl,
  ];
}

/**
 * Returns stored items only when the stored index belongs to `account`.
 * Prevents another account's catalog from showing or merging when `tiktok.json` changes.
 * @param {{ account?: string | null, items?: unknown[] } | null | undefined} stored
 * @param {string} account
 * @returns {Array<{ id: string, url: string, caption: string, viewCount: number | null, timestamp: number, removed?: boolean }>}
 */
export function itemsForAccount(stored, account) {
  if (!stored || typeof stored.account !== "string" || !Array.isArray(stored.items)) return [];
  if (stored.account.toLowerCase() !== account.toLowerCase()) return [];
  return /** @type {Array<{ id: string, url: string, caption: string, viewCount: number | null, timestamp: number, removed?: boolean }>} */ (stored.items);
}

/**
 * Keeps previously stored items untouched when a read fails, is incomplete, or returns empty.
 * @param {Array<{ id: string, url: string, caption: string, viewCount: number | null, timestamp: number, removed?: boolean }>} oldItems
 * @param {Set<string>} savedIds
 */
function keepStoredItems(oldItems, savedIds) {
  return sortNewestFirst(
    oldItems
      .filter((it) => it && isVideoId(it.id))
      .map((it) => ({
        id: it.id,
        url: it.url,
        caption: typeof it.caption === "string" ? it.caption : "",
        viewCount: typeof it.viewCount === "number" ? it.viewCount : null,
        timestamp: typeof it.timestamp === "number" ? it.timestamp : 0,
        removed: !!it.removed,
        saved: savedIds.has(it.id),
        coverUrl: null,
      })),
  );
}

/**
 * Applies a fresh public list onto the account's stored items.
 * Only a full, non-empty (when items already exist) read may mark missing videos as `removed`.
 * Failed, incomplete, or empty reads keep stored items untouched and return `ok: false`.
 * @param {{ account?: string | null, items?: unknown[] } | null | undefined} stored
 * @param {string} account
 * @param {Array<{ id: string, url: string, caption: string, viewCount: number | null, timestamp: number, coverUrl?: string | null }>} freshItems
 * @param {Set<string>} savedIds
 * @param {{ complete?: boolean, error?: string | null }} [options]
 */
export function applyPublicList(stored, account, freshItems, savedIds, options = {}) {
  const oldItems = itemsForAccount(stored, account);
  const hasKnown = oldItems.some((it) => it && isVideoId(it.id) && (savedIds.has(it.id) || !it.removed));

  if (options.complete === false) {
    return {
      ok: false,
      error: options.error || "Could not read the full TikTok video list right now. Kept your saved videos.",
      items: keepStoredItems(oldItems, savedIds),
    };
  }

  if (freshItems.length === 0 && hasKnown) {
    return {
      ok: false,
      error: "TikTok returned an empty video list right now. Kept your saved videos.",
      items: keepStoredItems(oldItems, savedIds),
    };
  }

  return {
    ok: true,
    error: null,
    items: mergeCatalog(oldItems, freshItems, savedIds),
  };
}

/**
 * Builds UI-visible items from the stored index, omitting any video marked no longer public (`removed`).
 * Files and index entries for removed videos stay untouched so they return seamlessly if made public again.
 * @param {unknown} items
 * @param {Set<string>} savedIds
 * @param {Set<string>} coverIds
 */
export function toVisibleItems(items, savedIds, coverIds) {
  if (!Array.isArray(items)) return [];
  const out = [];
  for (const item of items) {
    if (!item || typeof item !== "object" || !isVideoId(item.id)) continue;
    if (item.removed) continue;
    const caption = typeof item.caption === "string" ? item.caption : "";
    out.push({
      id: item.id,
      caption,
      firstLine: firstCaptionLine(caption),
      viewCount: typeof item.viewCount === "number" ? item.viewCount : null,
      timestamp: typeof item.timestamp === "number" ? item.timestamp : 0,
      removed: false,
      saved: savedIds.has(item.id),
      hasCover: coverIds.has(item.id),
    });
  }
  return out;
}

/** File name for a saved copy of one video. @param {{ id: string, caption?: string }} item */
export function draftFileName(item) {
  if (!isVideoId(item.id)) throw new Error("Unknown video id.");
  let title = firstCaptionLine(item.caption ?? "");
  title = title.replace(/[/\\:*?"<>|#\u0000-\u001f]/g, "");
  title = title.replace(/\s+/g, " ").trim();
  title = title.replace(/^\.+/, "").trim();
  title = title.slice(0, 60).trim();
  if (!title) title = "TikTok video";
  return `${title} [${item.id}].mp4`;
}
