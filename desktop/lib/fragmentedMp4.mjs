/**
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @param {number} end
 * @returns {{ type: string, contentStart: number, contentEnd: number } | null}
 */
function readBox(bytes, offset, end) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (offset + 8 > end) return null;
  let size = view.getUint32(offset);
  let headerSize = 8;
  if (size === 1) {
    if (offset + 16 > end) return null;
    const hi = view.getUint32(offset + 8);
    const lo = view.getUint32(offset + 12);
    size = hi * 0x100000000 + lo;
    headerSize = 16;
  } else if (size === 0) {
    size = end - offset;
  }
  if (size < headerSize) return null;
  const type = String.fromCharCode(
    bytes[offset + 4],
    bytes[offset + 5],
    bytes[offset + 6],
    bytes[offset + 7]
  );
  const contentStart = offset + headerSize;
  const contentEnd = Math.min(offset + size, end);
  return { type, contentStart, contentEnd };
}

/**
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @param {number} end
 * @param {string} childType
 * @returns {boolean}
 */
function hasDirectChild(bytes, offset, end, childType) {
  let pos = offset;
  while (pos < end) {
    const box = readBox(bytes, pos, end);
    if (!box) break;
    if (box.type === childType) return true;
    pos = box.contentEnd;
  }
  return false;
}

/**
 * @param {Uint8Array} bytes
 * @returns {boolean}
 */
export function isFragmentedMp4(bytes) {
  const end = bytes.byteLength;
  let pos = 0;
  while (pos < end) {
    const box = readBox(bytes, pos, end);
    if (!box) break;
    if (box.type === "moov") {
      if (hasDirectChild(bytes, box.contentStart, box.contentEnd, "mvex")) {
        return true;
      }
    }
    pos = box.contentEnd;
  }
  return false;
}
