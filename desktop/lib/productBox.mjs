/**
 * @typedef {{ time: number, jpeg: string }} Frame
 * @typedef {{ seen: false } | { seen: true, left: number, right: number, top: number, bottom: number } | null} ProductBoxResult
 */

export const PRODUCT_LOOK = "a white plastic air purifier, rounded like a bowl or lid, attached to the edge of a litter box";

/**
 * Builds the messages for asking a vision model where the product is in one picture.
 * @param {Frame} frame
 * @param {string} [look]
 * @returns {{ role: string, content: ({ type: string, text?: string, image_url?: { url: string } })[] }[]}
 */
export function productMessages(frame, look = PRODUCT_LOOK) {
  const PROMPT = "The product being reviewed in this picture is " + look + ". Find it. Reply ONLY JSON {\"seen\": true, \"left\": n, \"right\": n, \"top\": n, \"bottom\": n} where each n is a fraction from 0 to 1 of the picture width or height, or {\"seen\": false} if it is not in the picture. Do not box the litter box, the cat or the whole scene, only the product.";
  return [
    {
      role: "user",
      content: [
        { type: "text", text: PROMPT },
        { type: "image_url", image_url: { url: frame.jpeg } },
      ],
    },
  ];
}

/**
 * @param {number} v
 * @returns {number}
 */
function clampRound(v) {
  if (typeof v !== "number" || !Number.isFinite(v)) return NaN;
  const c = Math.min(1, Math.max(0, v));
  return Math.round(c * 1000) / 1000;
}

/**
 * @param {unknown} obj
 * @returns {ProductBoxResult}
 */
function fromFormatA(obj) {
  if (!obj || typeof obj !== "object") return null;
  const o = /** @type {Record<string, unknown>} */ (obj);
  if (o.seen === false) return { seen: false };
  if (o.seen !== true) return null;
  const left = o.left;
  const right = o.right;
  const top = o.top;
  const bottom = o.bottom;
  if (
    typeof left !== "number" || typeof right !== "number" ||
    typeof top !== "number" || typeof bottom !== "number" ||
    !Number.isFinite(left) || !Number.isFinite(right) ||
    !Number.isFinite(top) || !Number.isFinite(bottom)
  ) {
    return null;
  }
  let l = left, r = right, t = top, b = bottom;
  // If all numbers are above 1 (and at most 1000), treat as 0..1000 scale.
  if (l > 1 && r > 1 && t > 1 && b > 1 && l <= 1000 && r <= 1000 && t <= 1000 && b <= 1000) {
    l = l / 1000;
    r = r / 1000;
    t = t / 1000;
    b = b / 1000;
  }
  const cl = clampRound(l);
  const cr = clampRound(r);
  const ct = clampRound(t);
  const cb = clampRound(b);
  if (Number.isNaN(cl) || Number.isNaN(cr) || Number.isNaN(ct) || Number.isNaN(cb)) return null;
  if (cr <= cl || cb <= ct) return null;
  const area = (cr - cl) * (cb - ct);
  if (area > 0.85) return { seen: false };
  if (area < 0.005) return { seen: false };
  return { seen: true, left: cl, right: cr, top: ct, bottom: cb };
}

/**
 * @param {unknown} obj
 * @returns {ProductBoxResult}
 */
function fromFormatB(obj) {
  if (!obj || typeof obj !== "object") return null;
  const o = /** @type {Record<string, unknown>} */ (obj);
  const bbox = o.bbox_2d;
  if (!Array.isArray(bbox) || bbox.length < 4) return null;
  const [x1, y1, x2, y2] = bbox;
  if (
    typeof x1 !== "number" || typeof y1 !== "number" ||
    typeof x2 !== "number" || typeof y2 !== "number" ||
    !Number.isFinite(x1) || !Number.isFinite(y1) ||
    !Number.isFinite(x2) || !Number.isFinite(y2)
  ) {
    return null;
  }
  const cl = clampRound(x1 / 1000);
  const ct = clampRound(y1 / 1000);
  const cr = clampRound(x2 / 1000);
  const cb = clampRound(y2 / 1000);
  if (Number.isNaN(cl) || Number.isNaN(cr) || Number.isNaN(ct) || Number.isNaN(cb)) return null;
  if (cr <= cl || cb <= ct) return null;
  const area = (cr - cl) * (cb - ct);
  if (area > 0.85) return { seen: false };
  if (area < 0.005) return { seen: false };
  return { seen: true, left: cl, right: cr, top: ct, bottom: cb };
}

/**
 * @param {unknown} data
 * @returns {ProductBoxResult}
 */
function interpret(data) {
  if (data === null || data === undefined) return null;
  if (Array.isArray(data)) {
    if (data.length === 0) return null;
    const re = /purif|filter|air/i;
    let chosen = null;
    for (const item of data) {
      if (item && typeof item === "object" && typeof (/** @type {any} */ (item).label) === "string" && re.test((/** @type {any} */ (item).label))) {
        chosen = item;
        break;
      }
    }
    if (!chosen) chosen = data[0];
    return fromFormatB(chosen);
  }
  if (typeof data === "object") {
    const o = /** @type {Record<string, unknown>} */ (data);
    if (Array.isArray(o.bbox_2d)) return fromFormatB(o);
    return fromFormatA(o);
  }
  return null;
}

/**
 * Parses the model reply into a product box, or null when it makes no sense.
 * @param {string | undefined} content
 * @returns {ProductBoxResult}
 */
export function parseProductBox(content) {
  if (!content || typeof content !== "string") return null;
  const candidates = [];
  const fence = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) candidates.push(fence[1]);
  candidates.push(content);
  for (const src of candidates) {
    const arrMatch = src.match(/\[[\s\S]*\]/);
    if (arrMatch) {
      try {
        const parsed = JSON.parse(arrMatch[0]);
        const res = interpret(parsed);
        if (res !== null) return res;
      } catch {
        // ignore
      }
    }
    const objMatch = src.match(/\{[^{}]*\}/);
    if (objMatch) {
      try {
        const parsed = JSON.parse(objMatch[0]);
        const res = interpret(parsed);
        if (res !== null) return res;
      } catch {
        // ignore
      }
    }
  }
  return null;
}
