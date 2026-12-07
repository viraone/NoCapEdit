import { describe, expect, it } from "vitest";
import { fixAlreadyOnScreen } from "@/lib/coach/alreadyOnScreen";

const overlays = [{ kind: "text", text: "Taiwanese Mom: What can I get away with?", start: 0, end: 8 }];
const project = { overlays };

describe("fixAlreadyOnScreen", () => {
  it("returns true for exact match at start", () => {
    const fix = "Change the on-screen text at 0:00 to 'Taiwanese Mom: What can I get away with?' to ensure the hook is visible immediately.";
    expect(fixAlreadyOnScreen(project, fix)).toBe(true);
  });

  it("returns true for normalized match with double quotes", () => {
    const fix = 'Add a banner saying "taiwanese mom what can I get away with"';
    expect(fixAlreadyOnScreen(project, fix)).toBe(true);
  });

  it("returns false when text does not match", () => {
    const fix = "Change the on-screen text at 0:00 to 'Something else'";
    expect(fixAlreadyOnScreen(project, fix)).toBe(false);
  });

  it("returns false when last quoted part does not match", () => {
    const fix = "Replace the text 'Taiwanese Mom: What can I get away with?' with 'New line'";
    expect(fixAlreadyOnScreen(project, fix)).toBe(false);
  });

  it("returns false when look/timing change word is present", () => {
    const fix = "Make the text 'Taiwanese Mom: What can I get away with?' bigger";
    expect(fixAlreadyOnScreen(project, fix)).toBe(false);
  });

  it("returns false when overlay is not on screen at asked time", () => {
    const fix = "Add the title 'Taiwanese Mom: What can I get away with?' at 0:12";
    expect(fixAlreadyOnScreen(project, fix)).toBe(false);
  });

  it("returns false when no quoted part", () => {
    const fix = "Trim the start to 0:02.0";
    expect(fixAlreadyOnScreen(project, fix)).toBe(false);
  });

  it("returns false when overlay starts later than asked time", () => {
    const laterProject = { overlays: [{ kind: "text", text: "Taiwanese Mom: What can I get away with?", start: 3, end: 8 }] };
    const fix = "Change the on-screen text at 0:00 to 'Taiwanese Mom: What can I get away with?' to ensure the hook is visible immediately.";
    expect(fixAlreadyOnScreen(laterProject, fix)).toBe(false);
  });

  it("returns true for apostrophe inside quoted text", () => {
    const apostropheProject = { overlays: [{ kind: "text", text: "I can't even", start: 0, end: 8 }] };
    const fix = "Add the text 'I can't even'";
    expect(fixAlreadyOnScreen(apostropheProject, fix)).toBe(true);
  });

  it("returns true when 'stop' is present but not matched as 'top'", () => {
    const fix = "Change the text to 'Taiwanese Mom: What can I get away with?' to stop people swiping";
    expect(fixAlreadyOnScreen(project, fix)).toBe(true);
  });

  it("returns true when overlay text contains a newline", () => {
    const newlineProject = { overlays: [{ kind: "text", text: "Taiwanese Mom: What\ncan I get away with?", start: 0, end: 5 }] };
    const fix = "Change the on-screen text at 0:00 to 'Taiwanese Mom: What can I get away with?' to ensure the hook is visible immediately.";
    expect(fixAlreadyOnScreen(newlineProject, fix)).toBe(true);
  });
});
