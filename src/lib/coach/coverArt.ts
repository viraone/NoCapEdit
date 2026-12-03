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

export async function drawCover(jpeg: string, title: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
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
        const upper = trimmed.toUpperCase();
        const maxWidth = canvas.width * 0.84;
        let fontSize = canvas.width * 0.09;
        let lines: string[] = [];
        
        const measure = (s: string) => {
          ctx.font = `bold ${fontSize}px sans-serif`;
          return ctx.measureText(s).width;
        };

        while (fontSize > 1) {
          lines = wrapTitle(upper, measure, maxWidth);
          const widest = lines.reduce((max, l) => Math.max(max, measure(l)), 0);
          if (widest <= maxWidth) break;
          fontSize *= 0.95;
        }

        const lineHeight = fontSize * 1.15;
        const blockHeight = lines.length * lineHeight;
        const centerY = canvas.height * COVER_TITLE_Y;
        const startY = centerY - blockHeight / 2 + lineHeight / 2;

        ctx.font = `bold ${fontSize}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(2, fontSize * 0.1);
        ctx.strokeStyle = "black";
        ctx.fillStyle = "white";

        lines.forEach((line, i) => {
          const y = startY + i * lineHeight;
          ctx.strokeText(line, canvas.width / 2, y);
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
