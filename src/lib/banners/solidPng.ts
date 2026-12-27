import { zlibSync } from "fflate";

/**
 * Builds a solid-color PNG image as a Uint8Array.
 *
 * @param width - Image width in pixels (clamped to 1..4096).
 * @param height - Image height in pixels (clamped to 1..4096).
 * @param hex - Hex color string (e.g., "#rrggbb"). Falls back to black if invalid.
 * @returns A Uint8Array containing the PNG file bytes.
 */
export function buildSolidPngBytes(width: number, height: number, hex: string): Uint8Array {
  const w = Math.max(1, Math.min(4096, Math.floor(width)));
  const h = Math.max(1, Math.min(4096, Math.floor(height)));

  let r = 0;
  let g = 0;
  let b = 0;

  const cleanHex = hex.replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(cleanHex)) {
    r = parseInt(cleanHex.substring(0, 2), 16);
    g = parseInt(cleanHex.substring(2, 4), 16);
    b = parseInt(cleanHex.substring(4, 6), 16);
  }

  const rawScanlines = new Uint8Array(h * (1 + w * 4));
  let offset = 0;
  for (let y = 0; y < h; y++) {
    rawScanlines[offset++] = 0;
    for (let x = 0; x < w; x++) {
      rawScanlines[offset++] = r;
      rawScanlines[offset++] = g;
      rawScanlines[offset++] = b;
      rawScanlines[offset++] = 255;
    }
  }

  const compressedData = zlibSync(rawScanlines);

  const chunks: Uint8Array[] = [];
  
  // PNG Signature
  chunks.push(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));

  // IHDR Chunk
  const ihdrData = new Uint8Array(13);
  const ihdrView = new DataView(ihdrData.buffer);
  ihdrView.setUint32(0, w, false);
  ihdrView.setUint32(4, h, false);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // color type (RGBA)
  ihdrData[10] = 0; // compression method
  ihdrData[11] = 0; // filter method
  ihdrData[12] = 0; // interlace method
  chunks.push(createChunk("IHDR", ihdrData));

  // IDAT Chunk
  chunks.push(createChunk("IDAT", compressedData));

  // IEND Chunk
  chunks.push(createChunk("IEND", new Uint8Array(0)));

  const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
  const pngBytes = new Uint8Array(totalLength);
  let pos = 0;
  for (const chunk of chunks) {
    pngBytes.set(chunk, pos);
    pos += chunk.length;
  }

  return pngBytes;
}

function createChunk(type: string, data: Uint8Array): Uint8Array {
  const length = data.length;
  const chunk = new Uint8Array(4 + 4 + length + 4);
  const view = new DataView(chunk.buffer);

  view.setUint32(0, length, false);
  
  const typeBytes = new TextEncoder().encode(type);
  chunk.set(typeBytes, 4);
  chunk.set(data, 8);

  const crc = crc32(chunk.subarray(4, 8 + length));
  view.setUint32(8 + length, crc, false);

  return chunk;
}

function crc32(data: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      if (crc & 1) {
        crc = (crc >>> 1) ^ 0xEDB88320;
      } else {
        crc = crc >>> 1;
      }
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
