/**
 * Multi-threaded ffmpeg.wasm needs SharedArrayBuffer, which browsers only
 * expose on cross-origin isolated pages (COOP/COEP headers). Static hosts that
 * cannot set headers get the same effect from a tiny service worker that adds
 * them to every response. Skip with ?nocoi in the URL.
 *
 * Returns null when no reload is coming, otherwise a promise that resolves once
 * the wait has passed (meaning no reload will happen).
 */
import { BASE_PATH } from "@/lib/basePath";

export const COI_WAIT_MS = 4000;

export function ensureCrossOriginIsolation(waitMs = COI_WAIT_MS): Promise<void> | null {
  if (typeof window === "undefined") return null;
  if (window.crossOriginIsolated) return null;
  if (!("serviceWorker" in navigator)) return null;
  if (new URLSearchParams(location.search).has("nocoi")) return null;
  if (location.protocol !== "https:" && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") return null;
  const key = "reelflow-coi-reload";
  if (sessionStorage.getItem(key)) return null;

  return new Promise<void>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      resolve();
    }, waitMs);

    const reload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      sessionStorage.setItem(key, "1");
      location.reload();
    };

    navigator.serviceWorker
      .register(`${BASE_PATH}/coi-sw.js`, { scope: `${BASE_PATH}/` })
      .then((registration) => {
        if (registration.active && !navigator.serviceWorker.controller) {
          reload();
          return;
        }
        navigator.serviceWorker.addEventListener("controllerchange", reload, { once: true });
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      });
  });
}
