import { describe, test, expect } from "vitest";
import { agreeFixes } from "../lib/coach/agreeFixes";

describe("agreeFixes", () => {
  const fix1 = "Cut the start of the video to begin at 0:06.0 so it opens immediately on the product.";
  const fix2 = "Trim the end of the video to reduce the total length to under 30 seconds.";
  const fix3 = "Add the title 'Litter box smell?' to the start.";

  test("drops product-open and trim fixes when tooLong is true", () => {
    const result = agreeFixes([fix1, fix2, fix3], true);
    expect(result).toEqual([fix3]);
  });

  test("drops product-open fix but keeps trim fix when tooLong is false", () => {
    const result = agreeFixes([fix1, fix2, fix3], false);
    expect(result).toEqual([fix2, fix3]);
  });

  test("drops music add fix when tiktok is true", () => {
    const musicFix = "Add background music to the video to increase energy and engagement.";
    const result = agreeFixes([musicFix], false, true);
    expect(result).toEqual([]);
  });

  test("keeps music add fix when tiktok is false", () => {
    const musicFix = "Add background music to the video to increase energy and engagement.";
    const result = agreeFixes([musicFix], false, false);
    expect(result).toEqual([musicFix]);
  });

  test("keeps remove music fix even when tiktok is true", () => {
    const removeMusicFix = "Remove the music.";
    const result = agreeFixes([removeMusicFix], false, true);
    expect(result).toEqual([removeMusicFix]);
  });
});
