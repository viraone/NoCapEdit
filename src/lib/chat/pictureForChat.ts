/** The longest side, in pixels of the picture the model is sent. */
export const CHAT_PICTURE_SIDE = 1568;

/** The picture as a JPEG data address small enough to send, or null when it cannot be read. */
export async function pictureForChat(file: File): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const maxSide = Math.max(bitmap.width, bitmap.height);
    const scale = maxSide > CHAT_PICTURE_SIDE ? CHAT_PICTURE_SIDE / maxSide : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return null;
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    let data = canvas.toDataURL("image/jpeg", 0.85);
    if (data.length > 2_800_000) {
      data = canvas.toDataURL("image/jpeg", 0.6);
      if (data.length > 2_800_000) {
        return null;
      }
    }
    return data;
  } catch {
    return null;
  }
}
