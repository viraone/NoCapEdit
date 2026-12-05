import type { VideoProject } from "@/lib/models/project";

export function coverProject(project: VideoProject): VideoProject {
  return {
    ...project,
    captions: {
      ...project.captions,
      visible: false,
    },
    overlays: project.overlays.filter((o) => o.kind !== "text"),
  };
}

export function coverTimes(duration: number): number[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const count = duration < 4.5 ? Math.max(1, Math.floor(duration * 2)) : 9;
  const times: number[] = [];
  for (let i = 0; i < count; i++) {
    times.push(Math.round(((i + 0.5) * duration / count) * 100) / 100);
  }
  return times;
}

export function wrapTitle(
  text: string,
  measure: (s: string) => number,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (!trimmed) return [];
  const words = trimmed.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (current === "") {
      current = word;
    } else {
      const test = current + " " + word;
      if (measure(test) <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
  }
  if (current !== "") {
    lines.push(current);
  }

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines - 1);
    const rest = lines.slice(maxLines - 1).join(" ");
    kept.push(rest);
    return kept;
  }

  return lines;
}

export const COVER_TITLE_Y = 0.68;

export type CoverSpot = "top" | "middle" | "low";

export const COVER_SPOT_Y: Record<CoverSpot, number> = {
  top: 0.25,
  middle: 0.5,
  low: 0.68,
};

export function coverLayout(
  title: string,
  measureAt: (line: string, fontSize: number) => number,
  canvasWidth: number,
): { lines: string[]; fontSize: number } {
  const trimmed = title.trim().replace(/\s+/g, " ");
  if (!trimmed) return { lines: [], fontSize: 0 };

  const maxFontSize = canvasWidth * 0.19;
  const maxLineWidth = canvasWidth * 0.86;
  const words = trimmed.toUpperCase().split(" ");

  const candidates: string[][] = [words];
  for (let i = 1; i < words.length; i++) {
    candidates.push([words.slice(0, i).join(" "), words.slice(i).join(" ")]);
  }

  let best: { lines: string[]; fontSize: number } | null = null;

  for (const lines of candidates) {
    let widestAtMax = 0;
    for (const line of lines) {
      widestAtMax = Math.max(widestAtMax, measureAt(line, maxFontSize));
    }
    const fontSize = widestAtMax <= maxLineWidth
      ? maxFontSize
      : maxFontSize * (maxLineWidth / widestAtMax);

    if (
      best === null ||
      fontSize > best.fontSize ||
      (fontSize === best.fontSize &&
        (lines.length < best.lines.length ||
          (lines.length === best.lines.length &&
            Math.max(...lines.map((l) => l.length)) <
              Math.max(...best.lines.map((l) => l.length)))))
    ) {
      best = { lines, fontSize };
    }
  }

  return best ?? { lines: [], fontSize: 0 };
}

export async function drawCover(
  jpeg: string,
  title: string,
  spot: CoverSpot = "low",
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Could not get canvas context"));
        return;
      }
      ctx.drawImage(img, 0, 0);

      const trimmed = title.trim();
      if (trimmed) {
        let fontStack = "sans-serif";
        try {
          const { ensureFontsLoaded, fontFamily } = await import("@/lib/captions/fonts");
          await ensureFontsLoaded();
          fontStack = fontFamily("montserrat");
        } catch {
          fontStack = "sans-serif";
        }

        const measureAt = (line: string, fontSize: number) => {
          ctx.font = `900 ${fontSize}px ${fontStack}`;
          return ctx.measureText(line).width;
        };

        const { lines, fontSize } = coverLayout(trimmed, measureAt, canvas.width);
        if (lines.length === 0) {
          canvas.toBlob(
            (blob) => {
              if (blob) resolve(blob);
              else reject(new Error("Failed to create blob"));
            },
            "image/jpeg",
            0.92,
          );
          return;
        }

        const lineHeight = fontSize * 1.0;
        const blockHeight = lines.length * lineHeight;
        const centerY = canvas.height * COVER_SPOT_Y[spot];
        const startY = centerY - blockHeight / 2 + lineHeight / 2;

        ctx.font = `900 ${fontSize}px ${fontStack}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineWidth = fontSize * 0.16;
        ctx.strokeStyle = "black";
        ctx.fillStyle = "white";

        lines.forEach((line, i) => {
          const y = startY + i * lineHeight;
          ctx.shadowColor = "rgba(0,0,0,0.6)";
          ctx.shadowBlur = fontSize * 0.14;
          ctx.shadowOffsetY = fontSize * 0.07;
          ctx.strokeText(line, canvas.width / 2, y);
        });

        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        lines.forEach((line, i) => {
          const y = startY + i * lineHeight;
          ctx.fillText(line, canvas.width / 2, y);
        });
      }

      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Failed to create blob"));
        },
        "image/jpeg",
        0.92,
      );
    };
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = jpeg;
  });
}
