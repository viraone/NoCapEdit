export const PANEL_OPEN_KEY = "reelflow.panelOpen";

/** True when the panel should be open; reads are guarded because storage may be unavailable. */
export function readStoredPanelOpen(): boolean {
  try {
    return localStorage.getItem(PANEL_OPEN_KEY) !== "0";
  } catch {
    /* storage unavailable: default open */
    return true;
  }
}

export function storePanelOpen(open: boolean): void {
  try {
    if (open) localStorage.removeItem(PANEL_OPEN_KEY);
    else localStorage.setItem(PANEL_OPEN_KEY, "0");
  } catch {
    /* storage unavailable */
  }
}
