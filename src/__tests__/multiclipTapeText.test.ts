import { describe, it, expect } from "vitest";
import {
  formatClock,
  formatSize,
  describeShots,
  describeSound,
} from "@/lib/multiclip/tapeText";

describe("formatClock", () => {
  it("formats minutes and seconds", () => {
    expect(formatClock(804.46)).toBe("13:24");
    expect(formatClock(5)).toBe("0:05");
  });

  it("rounds to whole seconds", () => {
    expect(formatClock(59.6)).toBe("1:00");
  });

  it("formats hours when >= 1 hour", () => {
    expect(formatClock(3725)).toBe("1:02:05");
  });

  it("returns 0:00 for zero", () => {
    expect(formatClock(0)).toBe("0:00");
  });

  it("returns 0:00 for negative or NaN", () => {
    expect(formatClock(-5)).toBe("0:00");
    expect(formatClock(NaN)).toBe("0:00");
  });
});

describe("formatSize", () => {
  it("returns <1 MB under a megabyte", () => {
    expect(formatSize(500000)).toBe("<1 MB");
  });

  it("returns whole megabytes", () => {
    expect(formatSize(829046789)).toBe("829 MB");
    expect(formatSize(999400000)).toBe("999 MB");
  });

  it("returns gigabytes with one decimal", () => {
    expect(formatSize(1234567890)).toBe("1.2 GB");
  });

  it("returns 0 MB for NaN", () => {
    expect(formatSize(NaN)).toBe("0 MB");
  });
});

describe("describeShots", () => {
  it("lists angles in fixed order with switches", () => {
    const summary = {
      switches: 44,
      seconds: {},
      percent: { main: 76, close: 3, crop: 3, wide: 17 },
      uncoveredSeconds: 0,
    };
    expect(describeShots(summary)).toBe(
      "main angle 76%, close-up 3%, zoomed-in 3%, wide shot 17%. 44 switches"
    );
  });

  it("uses singular switch", () => {
    const summary = {
      switches: 1,
      seconds: {},
      percent: { main: 76, close: 3, crop: 3, wide: 17 },
      uncoveredSeconds: 0,
    };
    expect(describeShots(summary)).toBe(
      "main angle 76%, close-up 3%, zoomed-in 3%, wide shot 17%. 1 switch"
    );
  });

  it("uses no switches for zero", () => {
    const summary = {
      switches: 0,
      seconds: {},
      percent: { main: 76, close: 3, crop: 3, wide: 17 },
      uncoveredSeconds: 0,
    };
    expect(describeShots(summary)).toBe(
      "main angle 76%, close-up 3%, zoomed-in 3%, wide shot 17%. no switches"
    );
  });

  it("skips jobs with 0 percent", () => {
    const summary = {
      switches: 2,
      seconds: {},
      percent: { main: 76, close: 0, wide: 17 },
      uncoveredSeconds: 0,
    };
    expect(describeShots(summary)).toBe("main angle 76%, wide shot 17%. 2 switches");
  });

  it("returns no angles message for empty percent", () => {
    const summary = {
      switches: 0,
      seconds: {},
      percent: {},
      uncoveredSeconds: 0,
    };
    expect(describeShots(summary)).toBe("No angles to show.");
  });
});

describe("describeSound", () => {
  const names = { CAM1: "Camera 1", PHONE02: "Phone 2" };

  it("returns no usable sound when words is null", () => {
    expect(describeSound(null, null, false, names)).toBe("There is no usable sound.");
  });

  it("returns words only when not mixing laughs", () => {
    expect(describeSound("CAM1", "PHONE02", false, names)).toBe("Sound: Camera 1.");
  });

  it("returns mixed sound when mixing laughs", () => {
    expect(describeSound("CAM1", "PHONE02", true, names)).toBe(
      "Sound: Camera 1 for the words, with Phone 2 brought in under the laughs."
    );
  });

  it("falls back to id when name missing", () => {
    expect(describeSound("CAM9", null, false, names)).toBe("Sound: CAM9.");
  });
});
