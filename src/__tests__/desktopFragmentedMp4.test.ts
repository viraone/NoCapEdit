import { describe, expect, it } from "vitest";
import { isFragmentedMp4 } from "../../desktop/lib/fragmentedMp4.mjs";

/**
 * @param {string} type
 * @param {Uint8Array[]} children
 * @returns {Uint8Array}
 */
function box(type: string, ...children: Uint8Array[]): Uint8Array {
  const contentLength = children.reduce((sum, c) => sum + c.length, 0);
  const size = 8 + contentLength;
  const result = new Uint8Array(size);
  const view = new DataView(result.buffer);
  view.setUint32(0, size);
  for (let i = 0; i < 4; i++) {
    result[4 + i] = type.charCodeAt(i);
  }
  let offset = 8;
  for (const child of children) {
    result.set(child, offset);
    offset += child.length;
  }
  return result;
}

function emptyBox(type: string): Uint8Array {
  return box(type);
}

describe("isFragmentedMp4", () => {
  it("ftyp+moov(mvhd,mvex) is true", () => {
    const ftyp = emptyBox("ftyp");
    const mvhd = emptyBox("mvhd");
    const mvex = emptyBox("mvex");
    const moov = box("moov", mvhd, mvex);
    const data = new Uint8Array(ftyp.length + moov.length);
    data.set(ftyp, 0);
    data.set(moov, ftyp.length);
    expect(isFragmentedMp4(data)).toBe(true);
  });

  it("ftyp+moov(mvhd,trak) is false", () => {
    const ftyp = emptyBox("ftyp");
    const mvhd = emptyBox("mvhd");
    const trak = emptyBox("trak");
    const moov = box("moov", mvhd, trak);
    const data = new Uint8Array(ftyp.length + moov.length);
    data.set(ftyp, 0);
    data.set(moov, ftyp.length);
    expect(isFragmentedMp4(data)).toBe(false);
  });

  it("ftyp+mdat+moov(mvhd) is false", () => {
    const ftyp = emptyBox("ftyp");
    const mdat = emptyBox("mdat");
    const mvhd = emptyBox("mvhd");
    const moov = box("moov", mvhd);
    const data = new Uint8Array(ftyp.length + mdat.length + moov.length);
    data.set(ftyp, 0);
    data.set(mdat, ftyp.length);
    data.set(moov, ftyp.length + mdat.length);
    expect(isFragmentedMp4(data)).toBe(false);
  });

  it("moov(trak(mvex)) is false (mvex not a direct child)", () => {
    const mvex = emptyBox("mvex");
    const trak = box("trak", mvex);
    const moov = box("moov", trak);
    expect(isFragmentedMp4(moov)).toBe(false);
  });

  it("mvex at top level is false", () => {
    const mvex = emptyBox("mvex");
    expect(isFragmentedMp4(mvex)).toBe(false);
  });

  it("empty array false", () => {
    expect(isFragmentedMp4(new Uint8Array([]))).toBe(false);
  });

  it("3 random bytes false", () => {
    expect(isFragmentedMp4(new Uint8Array([1, 2, 3]))).toBe(false);
  });

  it("a box with size 4 false without hanging", () => {
    const data = new Uint8Array(4);
    const view = new DataView(data.buffer);
    view.setUint32(0, 4);
    expect(isFragmentedMp4(data)).toBe(false);
  });

  it("a moov with a 64-bit size containing mvex is true", () => {
    const mvex = emptyBox("mvex");
    const contentLength = mvex.length;
    const size = 16 + contentLength;
    const result = new Uint8Array(size);
    const view = new DataView(result.buffer);
    view.setUint32(0, 1);
    for (let i = 0; i < 4; i++) {
      result[4 + i] = "moov".charCodeAt(i);
    }
    view.setUint32(8, 0);
    view.setUint32(12, size);
    result.set(mvex, 16);
    expect(isFragmentedMp4(result)).toBe(true);
  });

  it("a moov cut off after the mvex header is true", () => {
    const mvex = emptyBox("mvex");
    const moov = box("moov", mvex);
    const cutOff = moov.slice(0, 8 + 8);
    expect(isFragmentedMp4(cutOff)).toBe(true);
  });

  it("a subarray with a non-zero byteOffset works (true)", () => {
    const mvex = emptyBox("mvex");
    const moov = box("moov", mvex);
    const padded = new Uint8Array(10 + moov.length);
    padded.set(moov, 10);
    const sub = padded.subarray(10);
    expect(isFragmentedMp4(sub)).toBe(true);
  });
});
