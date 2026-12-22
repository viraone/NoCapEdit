import { describe, expect, it } from "vitest";
import { groupProjects, projectLengthLabel } from "@/lib/projects/sidebarRules";
import type { VideoProject } from "@/lib/models/project";
import { createProject } from "@/lib/models/project";

describe("groupProjects", () => {
  it("groups with one of each, keeps order, omits empty groups", () => {
    const now = new Date(2026, 11, 22, 12).getTime();
    const today = new Date(2026, 11, 22, 10).getTime();
    const yesterday = new Date(2026, 11, 21, 10).getTime();
    const earlier = new Date(2026, 11, 20, 10).getTime();

    const projects = [
      { updatedAt: earlier, id: "e1" },
      { updatedAt: today, id: "t1" },
      { updatedAt: yesterday, id: "y1" },
      { updatedAt: today, id: "t2" },
    ] as unknown as VideoProject[];

    const groups = groupProjects(projects, now);

    expect(groups).toEqual([
      { label: "Today", projects: [projects[1], projects[3]] },
      { label: "Yesterday", projects: [projects[2]] },
      { label: "Earlier", projects: [projects[0]] },
    ]);
  });

  it("returns [] for empty input", () => {
    const now = new Date(2026, 11, 22, 12).getTime();
    expect(groupProjects([], now)).toEqual([]);
  });
});

describe("projectLengthLabel", () => {
  it("returns Empty for a project with no clips", () => {
    const p = createProject({ name: "t" });
    expect(projectLengthLabel(p)).toBe("Empty");
  });
});
