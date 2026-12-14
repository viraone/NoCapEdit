import type { ChosenPicture } from "@/components/phone/PostPictureCard";

export function fitPicture(width: number, height: number, max = 2160): { width: number; height: number } {
  const longer = Math.max(width, height);
  if (longer <= max) {
    return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  }
  const scale = max / longer;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function cropNote(width: number, height: number): string {
  const r = width / height;
  if (r > 1.91) {
    return "Instagram will crop the sides of this picture: it is wider than 1.91:1.";
  }
  if (r < 0.75) {
    return "Instagram will crop the top and bottom of this picture: it is taller than 3:4.";
  }
  return "";
}

export function tagNames(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\s,]+/)) {
    const name = raw.replace(/^@/, "");
    if (!name) continue;
    if (seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

export async function pictureFrom(file: File, stillFits?: () => boolean): Promise<ChosenPicture> {
  const bitmap = await createImageBitmap(file);
  const size = fitPicture(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("no blob");
  const data = new Uint8Array(await blob.arrayBuffer());
  const url = URL.createObjectURL(blob);
  return { data, name: file.name, width: size.width, height: size.height, url, ...(stillFits ? { stillFits } : {}) };
}
