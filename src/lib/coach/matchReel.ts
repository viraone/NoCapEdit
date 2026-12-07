import type { VideoProject, SubtitleStyle, TextOverlay } from "@/lib/models/project";

function stylesDiffer(a: SubtitleStyle, b: SubtitleStyle): boolean {
  return (
    a.presetId !== b.presetId ||
    a.sizeScale !== b.sizeScale ||
    a.y !== b.y ||
    a.x !== b.x ||
    a.accentColor !== b.accentColor ||
    a.textColor !== b.textColor ||
    a.highlight !== b.highlight ||
    a.uppercase !== b.uppercase ||
    a.maxWidth !== b.maxWidth ||
    a.speakerColors !== b.speakerColors ||
    a.emoji !== b.emoji
  );
}

function copyStyle(s: SubtitleStyle): SubtitleStyle {
  return { ...s };
}

function isTextOverlay(o: unknown): o is TextOverlay {
  return !!o && typeof o === "object" && (o as { kind?: string }).kind === "text";
}

export function matchReel(draft: VideoProject, source: VideoProject): string[] {
  const changes: string[] = [];

  // 1. Captions
  if (stylesDiffer(draft.subtitleStyle, source.subtitleStyle)) {
    draft.subtitleStyle = copyStyle(source.subtitleStyle);
    changes.push("Caption style");
  }

  // 2. Titles
  const sourceText = source.overlays.filter(isTextOverlay);
  let titleChanged = false;
  for (const ov of draft.overlays) {
    if (!isTextOverlay(ov)) continue;
    const candidates = sourceText
      .filter((s) => s.variant === ov.variant)
      .sort((a, b) => a.start - b.start);
    const match = candidates[0];
    if (!match) continue;
    if (ov.fontFamily !== match.fontFamily) {
      ov.fontFamily = match.fontFamily;
      titleChanged = true;
    }
    if (ov.color !== match.color) {
      ov.color = match.color;
      titleChanged = true;
    }
    if (ov.background !== match.background) {
      ov.background = match.background;
      titleChanged = true;
    }
    if (ov.bold !== match.bold) {
      ov.bold = match.bold;
      titleChanged = true;
    }
    if (ov.italic !== match.italic) {
      ov.italic = match.italic;
      titleChanged = true;
    }
  }
  if (titleChanged) changes.push("Title fonts and colours");

  // 3. Music
  if (draft.music && source.music && draft.music.volume !== source.music.volume) {
    draft.music.volume = source.music.volume;
    changes.push(`Music level (${Math.round(source.music.volume * 100)}%)`);
  }

  return changes;
}
