import { SAFE_ZONES } from "@/lib/models/formats";
import type { VideoProject, TextOverlay } from "@/lib/models/project";

export const TIKTOK_BOX = {
  top: SAFE_ZONES.tiktok.top,
  bottom: 1 - SAFE_ZONES.tiktok.bottom,
  left: SAFE_ZONES.tiktok.left,
  right: 1 - SAFE_ZONES.tiktok.right,
};

const SLACK = 0.01;
const MAX_WIDTH_CAP = 0.65;
const CAPTION_HALF_HEIGHT = 0.05;

function isOutside(top: number, bottom: number, left: number, right: number): boolean {
  if (top < TIKTOK_BOX.top - SLACK || bottom > TIKTOK_BOX.bottom + SLACK) {
    return true;
  }
  if (bottom > 0.45) {
    if (left < TIKTOK_BOX.left - SLACK || right > TIKTOK_BOX.right + SLACK) {
      return true;
    }
  }
  return false;
}

function truncate(text: string): string {
  const clean = text.replace(/\n/g, " ");
  return clean.length > 30 ? clean.slice(0, 30) : clean;
}

export function textOutsideBox(project: VideoProject): string[] {
  const messages: string[] = [];
  const seen = new Set<string>();

  const addMessage = (msg: string) => {
    if (!seen.has(msg)) {
      seen.add(msg);
      messages.push(msg);
    }
  };

  for (const overlay of project.overlays) {
    if (overlay.kind === "text" && overlay.text.trim() !== "") {
      const lines = overlay.text.split("\n").length;
      const halfHeight = (overlay.fontSize * lines) / 2;
      const halfWidth = overlay.maxWidth / 2;
      
      const top = overlay.y - halfHeight;
      const bottom = overlay.y + halfHeight;
      const left = overlay.x - halfWidth;
      const right = overlay.x + halfWidth;

      if (isOutside(top, bottom, left, right)) {
        addMessage(`"${truncate(overlay.text)}" can reach under TikTok's buttons`);
      }
    }
  }

  if (project.cues.length > 0 && project.captions.visible) {
    const style = project.subtitleStyle;
    const halfWidth = style.maxWidth / 2;
    
    // Check global style position
    const top = style.y - CAPTION_HALF_HEIGHT;
    const bottom = style.y + CAPTION_HALF_HEIGHT;
    const left = style.x - halfWidth;
    const right = style.x + halfWidth;

    let captionsOutside = isOutside(top, bottom, left, right);

    // Check individual cue anchors
    if (!captionsOutside) {
      for (const cue of project.cues) {
        if (cue.anchor) {
          const cTop = cue.anchor.y - CAPTION_HALF_HEIGHT;
          const cBottom = cue.anchor.y + CAPTION_HALF_HEIGHT;
          const cLeft = cue.anchor.x - halfWidth;
          const cRight = cue.anchor.x + halfWidth;
          if (isOutside(cTop, cBottom, cLeft, cRight)) {
            captionsOutside = true;
            break;
          }
        }
      }
    }

    if (captionsOutside) {
      addMessage("The captions can reach under TikTok's buttons");
    }
  }

  return messages;
}

function clamp(val: number, min: number, max: number): number {
  if (val < min) return min;
  if (val > max) return max;
  return val;
}

export function moveTextIntoBox(draft: VideoProject): boolean {
  let changed = false;

  const clampOverlay = (ov: TextOverlay) => {
    const lines = ov.text.split("\n").length;
    const halfHeight = (ov.fontSize * lines) / 2;
    
    const minY = TIKTOK_BOX.top + halfHeight;
    const maxY = TIKTOK_BOX.bottom - halfHeight;
    const newY = clamp(ov.y, minY, maxY);
    if (newY !== ov.y) {
      ov.y = newY;
      changed = true;
    }

    if (newY + halfHeight > 0.45) {
      const newMaxWidth = Math.min(ov.maxWidth, MAX_WIDTH_CAP);
      if (newMaxWidth !== ov.maxWidth) {
        ov.maxWidth = newMaxWidth;
        changed = true;
      }

      const halfWidth = ov.maxWidth / 2;
      const minX = TIKTOK_BOX.left + halfWidth;
      const maxX = TIKTOK_BOX.right - halfWidth;
      const newX = clamp(ov.x, minX, maxX);
      if (newX !== ov.x) {
        ov.x = newX;
        changed = true;
      }
    }
  };

  for (const overlay of draft.overlays) {
    if (overlay.kind === "text") {
      clampOverlay(overlay);
    }
  }

  // Always adjust subtitleStyle
  const style = draft.subtitleStyle;
  const newStyleMaxWidth = Math.min(style.maxWidth, MAX_WIDTH_CAP);
  if (newStyleMaxWidth !== style.maxWidth) {
    style.maxWidth = newStyleMaxWidth;
    changed = true;
  }

  const styleHalfWidth = style.maxWidth / 2;
  const styleMinX = TIKTOK_BOX.left + styleHalfWidth;
  const styleMaxX = TIKTOK_BOX.right - styleHalfWidth;
  const newStyleX = clamp(style.x, styleMinX, styleMaxX);
  if (newStyleX !== style.x) {
    style.x = newStyleX;
    changed = true;
  }

  const styleMinY = TIKTOK_BOX.top + CAPTION_HALF_HEIGHT;
  const styleMaxY = TIKTOK_BOX.bottom - CAPTION_HALF_HEIGHT;
  const newStyleY = clamp(style.y, styleMinY, styleMaxY);
  if (newStyleY !== style.y) {
    style.y = newStyleY;
    changed = true;
  }

  // Clamp existing cue anchors
  for (const cue of draft.cues) {
    if (cue.anchor) {
      const cMinX = TIKTOK_BOX.left + styleHalfWidth;
      const cMaxX = TIKTOK_BOX.right - styleHalfWidth;
      const newCX = clamp(cue.anchor.x, cMinX, cMaxX);
      if (newCX !== cue.anchor.x) {
        cue.anchor.x = newCX;
        changed = true;
      }

      const cMinY = TIKTOK_BOX.top + CAPTION_HALF_HEIGHT;
      const cMaxY = TIKTOK_BOX.bottom - CAPTION_HALF_HEIGHT;
      const newCY = clamp(cue.anchor.y, cMinY, cMaxY);
      if (newCY !== cue.anchor.y) {
        cue.anchor.y = newCY;
        changed = true;
      }
    }
  }

  return changed;
}
