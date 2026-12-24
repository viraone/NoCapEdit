import { describe, it, expect } from "vitest";
import { blindFixReason, isNothingToDo } from "@/lib/chat/runPlanAction";

describe("blindFixReason", () => {
  it("swaps the reason for a blind fix_caption refusal", () => {
    expect(
      blindFixReason("fix_caption", "No caption says zeolight.", true)
    ).toBe("The new captions do not have that mistake.");
    expect(
      blindFixReason("fix_caption", "No matching caption near that time.", true)
    ).toBe("The new captions do not have that mistake.");
  });

  it("keeps other reasons unchanged", () => {
    expect(
      blindFixReason("fix_caption", "Some other problem.", true)
    ).toBe("Some other problem.");
  });

  it("keeps the reason when the plan did not make captions", () => {
    expect(
      blindFixReason("fix_caption", "No caption says zeolight.", false)
    ).toBe("No caption says zeolight.");
  });

  it("keeps the reason for other step types", () => {
    expect(
      blindFixReason("clean_noise", "No caption says zeolight.", true)
    ).toBe("No caption says zeolight.");
  });

  it("marks the swapped reason as nothing-to-do", () => {
    expect(isNothingToDo("The new captions do not have that mistake.")).toBe(true);
  });
});
