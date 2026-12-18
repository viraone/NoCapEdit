export type Rect = { x0: number; y0: number; x1: number; y1: number }; // fractions 0..1 of the picture, x0<x1, y0<y1
export type CoverCheckId = "words" | "safe" | "readable" | "face";
export type CoverCheck = { id: CoverCheckId; title: string; status: "good" | "bad" | "unknown"; measured: string; target: string };
export type CoverInput = { title: string; rect: Rect | null; contrast: number | null; face: Rect | null | undefined };

export const COVER_MAX_WORDS = 3;
export const COVER_SAFE_BOX: Rect = { x0: 184 / 1080, y0: 230 / 1920, x1: 896 / 1080, y1: 1382 / 1920 };
export const COVER_MIN_CONTRAST = 3;
export const COVER_FACE_OVERLAP_MAX = 0.15;

function joinSides(sides: string[]): string {
  if (sides.length === 1) return sides[0];
  if (sides.length === 2) return `${sides[0]} and ${sides[1]}`;
  return `${sides.slice(0, -1).join(", ")} and ${sides[sides.length - 1]}`;
}

function rectArea(r: Rect): number {
  return (r.x1 - r.x0) * (r.y1 - r.y0);
}

function intersectionArea(a: Rect, b: Rect): number {
  const x0 = Math.max(a.x0, b.x0);
  const y0 = Math.max(a.y0, b.y0);
  const x1 = Math.min(a.x1, b.x1);
  const y1 = Math.min(a.y1, b.y1);
  if (x1 <= x0 || y1 <= y0) return 0;
  return (x1 - x0) * (y1 - y0);
}

export function coverChecks(input: CoverInput): CoverCheck[] {
  const checks: CoverCheck[] = [];

  // words
  {
    const target = "1 to 3 words";
    const words = input.title.trim().split(/\s+/).filter(Boolean).length;
    let status: CoverCheck["status"];
    let measured: string;
    if (words === 0) {
      status = "unknown";
      measured = "No words yet";
    } else if (words <= COVER_MAX_WORDS) {
      status = "good";
      measured = words === 1 ? "1 word" : `${words} words`;
    } else {
      status = "bad";
      measured = `${words} words`;
    }
    checks.push({ id: "words", title: "Short words", status, measured, target });
  }

  // safe
  {
    const target = "Inside the safe area";
    if (input.rect === null) {
      checks.push({ id: "safe", title: "Words in the safe area", status: "unknown", measured: "Words not measured", target });
    } else {
      const box = COVER_SAFE_BOX;
      const rect = input.rect;
      const sides: string[] = [];
      if (rect.y0 < box.y0 - 0.005) sides.push("top");
      if (rect.y1 > box.y1 + 0.005) sides.push("bottom");
      if (rect.x0 < box.x0 - 0.005) sides.push("left");
      if (rect.x1 > box.x1 + 0.005) sides.push("right");
      if (sides.length === 0) {
        checks.push({ id: "safe", title: "Words in the safe area", status: "good", measured: "Inside the safe area", target });
      } else {
        const measured = `Reaches past the ${joinSides(sides)} of the safe area`;
        checks.push({ id: "safe", title: "Words in the safe area", status: "bad", measured, target });
      }
    }
  }

  // readable
  {
    const target = "At least 3 to 1";
    if (input.contrast === null) {
      checks.push({ id: "readable", title: "Easy to read", status: "unknown", measured: "Not measured", target });
    } else if (input.contrast >= COVER_MIN_CONTRAST) {
      checks.push({ id: "readable", title: "Easy to read", status: "good", measured: `Stands out (${input.contrast.toFixed(1)} to 1)`, target });
    } else {
      checks.push({ id: "readable", title: "Easy to read", status: "bad", measured: `Hard to read (${input.contrast.toFixed(1)} to 1)`, target });
    }
  }

  // face
  {
    const target = "Clear of the face";
    if (input.face === undefined) {
      checks.push({ id: "face", title: "Words clear of the face", status: "unknown", measured: "Face check not available", target });
    } else if (input.face === null) {
      checks.push({ id: "face", title: "Words clear of the face", status: "good", measured: "No face in this picture", target });
    } else if (input.rect === null) {
      checks.push({ id: "face", title: "Words clear of the face", status: "unknown", measured: "Words not measured", target });
    } else {
      const faceArea = rectArea(input.face);
      const overlap = faceArea === 0 ? 0 : intersectionArea(input.rect, input.face) / faceArea;
      if (overlap <= COVER_FACE_OVERLAP_MAX) {
        checks.push({ id: "face", title: "Words clear of the face", status: "good", measured: "Clear of the face", target });
      } else {
        checks.push({ id: "face", title: "Words clear of the face", status: "bad", measured: "Covers the face", target });
      }
    }
  }

  return checks;
}

export function coverSummary(checks: CoverCheck[]): { passed: number; total: number; level: "strong" | "okay" | "weak" | "unknown" } {
  const total = checks.filter((c) => c.status !== "unknown").length;
  const passed = checks.filter((c) => c.status === "good").length;
  let level: "strong" | "okay" | "weak" | "unknown";
  if (total === 0) {
    level = "unknown";
  } else if (passed === total) {
    level = "strong";
  } else if (passed * 2 >= total) {
    level = "okay";
  } else {
    level = "weak";
  }
  return { passed, total, level };
}
