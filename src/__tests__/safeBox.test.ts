import { describe, it, expect } from "vitest";
import { createProject, createTextOverlay, type VideoProject, type CaptionCue } from "@/lib/models/project";
import { textOutsideBox, moveTextIntoBox } from "@/lib/coach/safeBox";
import { putBanner } from "@/lib/coach/banner";
import { projectNumbers } from "@/lib/coach/projectInput";

function makeProject(overrides: Partial<VideoProject> = {}): VideoProject {
  return createProject(overrides);
}

describe("safeBox", () => {
  it("reports a new project with one cue and fixes it after moving", () => {
    const project = makeProject();
    const cue: CaptionCue = {
      id: "cue1",
      start: 0,
      end: 1,
      text: "Hello",
    };
    project.cues = [cue];
    
    // Default style y 0.72, maxWidth 0.86
    // TIKTOK_BOX.bottom = 1 - 538/1920 = 1 - 0.2802 = 0.7198
    // 0.72 + 0.05 = 0.77 > 0.7198 + 0.01 -> Outside
    const warnings = textOutsideBox(project);
    expect(warnings).toContain("The captions can reach under TikTok's buttons");

    const changed = moveTextIntoBox(project);
    expect(changed).toBe(true);
    
    const warningsAfter = textOutsideBox(project);
    expect(warningsAfter).toEqual([]);
  });

  it("does not report a title overlay at y 0.22, maxWidth 0.65 and leaves it unchanged", () => {
    const project = makeProject();
    const overlay = createTextOverlay("title", 0, 1);
    overlay.y = 0.22;
    overlay.maxWidth = 0.65;
    overlay.x = 0.5;
    overlay.fontSize = 0.05; // Default title font size
    overlay.text = "Title";
    project.overlays = [overlay];
    
    // Check if reported
    const warnings = textOutsideBox(project);
    // TIKTOK_BOX.top = 230/1920 = 0.1198
    // TIKTOK_BOX.left = 184/1080 = 0.1704
    // TIKTOK_BOX.right = 1 - 184/1080 = 0.8296
    // halfHeight = 0.05 * 1 / 2 = 0.025
    // top = 0.22 - 0.025 = 0.195 > 0.1198 - 0.01
    // bottom = 0.22 + 0.025 = 0.245 < 0.7198 + 0.01
    // halfWidth = 0.65 / 2 = 0.325
    // left = 0.5 - 0.325 = 0.175 > 0.1704 - 0.01
    // right = 0.5 + 0.325 = 0.825 < 0.8296 + 0.01
    // Inside.
    expect(warnings).not.toContain(expect.stringContaining("Title"));

    const initialX = overlay.x;
    const initialY = overlay.y;
    const initialMaxWidth = overlay.maxWidth;

    moveTextIntoBox(project);

    expect(overlay.x).toBe(initialX);
    expect(overlay.y).toBe(initialY);
    expect(overlay.maxWidth).toBe(initialMaxWidth);
  });

  it("reports a lower-third banner at y 0.86 and moves it up", () => {
    const project = makeProject();
    const overlay = createTextOverlay("banner", 0, 1);
    overlay.y = 0.86;
    overlay.text = "Banner";
    project.overlays = [overlay];

    const warnings = textOutsideBox(project);
    expect(warnings.some(w => w.includes("Banner"))).toBe(true);

    moveTextIntoBox(project);
    
    expect(overlay.y).toBeLessThan(0.72);
    const warningsAfter = textOutsideBox(project);
    expect(warningsAfter.some(w => w.includes("Banner"))).toBe(false);
  });

  it("does not report hidden captions", () => {
    const project = makeProject();
    project.captions.visible = false;
    const cue: CaptionCue = {
      id: "cue1",
      start: 0,
      end: 1,
      text: "Hello",
    };
    project.cues = [cue];

    const warnings = textOutsideBox(project);
    expect(warnings).not.toContain("The captions can reach under TikTok's buttons");
  });

  it("returns true then false when calling moveTextIntoBox twice", () => {
    const project = makeProject();
    const cue: CaptionCue = {
      id: "cue1",
      start: 0,
      end: 1,
      text: "Hello",
    };
    project.cues = [cue];

    const first = moveTextIntoBox(project);
    expect(first).toBe(true);

    const second = moveTextIntoBox(project);
    expect(second).toBe(false);
  });

  it("putBanner on TikTok gives maxWidth 0.65 and stays inside the box for chest and top", () => {
    const project = makeProject({ formatId: "tiktok" });
    putBanner(project, "Hello World", false, 10, "chest");
    const overlay = project.overlays.find((o) => o.kind === "text");
    expect(overlay).toBeDefined();
    expect(overlay!.maxWidth).toBe(0.65);
    expect(textOutsideBox(project)).toEqual([]);

    const project2 = makeProject({ formatId: "tiktok" });
    putBanner(project2, "Hello World", false, 10, "top");
    const overlay2 = project2.overlays.find((o) => o.kind === "text");
    expect(overlay2).toBeDefined();
    expect(overlay2!.maxWidth).toBe(0.65);
    expect(textOutsideBox(project2)).toEqual([]);
  });

  it("putBanner on non-TikTok gives maxWidth 0.82", () => {
    const project = makeProject({ formatId: "instagram" });
    putBanner(project, "Hello World", false, 10, "chest");
    const overlay = project.overlays.find((o) => o.kind === "text");
    expect(overlay).toBeDefined();
    expect(overlay!.maxWidth).toBe(0.82);
  });

  it("projectNumbers on tiktok project with one cue returns TikTok hidden message and no Instagram", () => {
    const project = makeProject({ formatId: "tiktok" });
    const cue: CaptionCue = {
      id: "cue1",
      start: 0,
      end: 1,
      text: "Hello",
    };
    project.cues = [cue];

    const numbers = projectNumbers(project, {});
    
    expect(numbers.hidden).toContain("The captions can reach under TikTok's buttons");
    expect(numbers.hidden.some(h => h.includes("Instagram"))).toBe(false);
  });

  it("does not report a wide top banner at y 0.20 and leaves it unchanged", () => {
    const project = makeProject();
    const overlay = createTextOverlay("banner", 0, 1);
    overlay.y = 0.20;
    overlay.maxWidth = 0.88;
    overlay.fontSize = 0.04;
    overlay.text = "Top Banner";
    project.overlays = [overlay];

    const warnings = textOutsideBox(project);
    expect(warnings).toEqual([]);

    const initialX = overlay.x;
    const initialY = overlay.y;
    const initialMaxWidth = overlay.maxWidth;

    moveTextIntoBox(project);

    expect(overlay.x).toBe(initialX);
    expect(overlay.y).toBe(initialY);
    expect(overlay.maxWidth).toBe(initialMaxWidth);
  });

  it("reports a wide lower banner at y 0.65", () => {
    const project = makeProject();
    const overlay = createTextOverlay("banner", 0, 1);
    overlay.y = 0.65;
    overlay.maxWidth = 0.88;
    overlay.fontSize = 0.04;
    overlay.text = "Lower Banner";
    project.overlays = [overlay];

    const warnings = textOutsideBox(project);
    expect(warnings.some(w => w.includes("Lower Banner"))).toBe(true);
  });
});
