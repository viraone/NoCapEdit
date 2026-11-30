// Does the address on a Story's link sticker open? Only public web addresses are asked, redirects are
// followed one at a time so each is checked too, and nothing of the page is kept, only its status.

/** The address as a public web address, or null for anything the app must not ask. */
export function publicUrl(/** @type {unknown} */ raw) {
  const text = String(raw ?? "").trim();
  if (!text || text.length > 2000) return null;
  let url;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.replace(/\.$/, "").toLowerCase();
  // No bare names, number addresses or home-network names: those are this Mac and what is around it.
  if (!host.includes(".") || host.startsWith("[") || /^[\d.]+$/.test(host)) return null;
  if (/\.(local|localhost|internal|lan|home\.arpa)$/.test(host)) return null;
  return url;
}

/**
 * @param {unknown} raw @param {typeof fetch} [ask]
 * @returns {Promise<{ state: "ok" | "broken" | "unknown", note: string }>}
 */
export async function checkLink(raw, ask = fetch) {
  let url = publicUrl(raw);
  if (!url) return { state: "unknown", note: "This does not look like a public web address, so it was not checked." };
  try {
    for (let hop = 0; hop < 6; hop++) {
      const answer = await ask(url, { redirect: "manual", signal: AbortSignal.timeout(8000) });
      await answer.body?.cancel().catch(() => undefined);
      const next = answer.status >= 300 && answer.status < 400 ? answer.headers.get("location") : null;
      if (next) {
        url = publicUrl(new URL(next, url).href);
        if (!url) return { state: "unknown", note: "The link forwards somewhere the app does not check. Open it yourself." };
        continue;
      }
      if (answer.status < 400) return { state: "ok", note: "The link opens." };
      if ([401, 403, 405, 429, 999].includes(answer.status)) {
        return { state: "unknown", note: `The site would not let the app check the link (${answer.status}). Open it yourself.` };
      }
      return { state: "broken", note: `The link did not open: the site answered with error ${answer.status}.` };
    }
    return { state: "broken", note: "The link did not open: it forwards too many times." };
  } catch {
    return { state: "broken", note: "The link did not open: the site could not be reached. Check the address and your internet." };
  }
}
