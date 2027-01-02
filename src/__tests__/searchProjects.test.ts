import { describe, expect, it } from "vitest";
import { searchProjects, projectCountLabel } from "@/lib/projects/searchProjects";

describe("searchProjects", () => {
  const list = [
    { name: "Purrified Air recut 4" },
    { name: "Untitled reel" },
    { name: "And i really think" },
  ];

  it("returns all items for empty query", () => {
    expect(searchProjects(list, "")).toEqual(list);
  });

  it("returns all items for whitespace-only query", () => {
    expect(searchProjects(list, "   ")).toEqual(list);
  });

  it("is case-insensitive", () => {
    expect(searchProjects(list, "UNTITLED")).toEqual([{ name: "Untitled reel" }]);
  });

  it("matches all words regardless of order", () => {
    expect(searchProjects(list, "air recut")).toEqual([{ name: "Purrified Air recut 4" }]);
    expect(searchProjects(list, "recut air")).toEqual([{ name: "Purrified Air recut 4" }]);
  });

  it("returns all matching items in original order", () => {
    expect(searchProjects(list, "re")).toEqual(list);
  });

  it("returns empty array when no matches", () => {
    expect(searchProjects(list, "zebra")).toEqual([]);
  });
});

describe("projectCountLabel", () => {
  it("returns plural label when not searching", () => {
    expect(projectCountLabel(40, 40, false)).toBe("40 projects");
  });

  it("returns singular label when not searching", () => {
    expect(projectCountLabel(1, 1, false)).toBe("1 project");
  });

  it("returns 'of' label when searching", () => {
    expect(projectCountLabel(3, 40, true)).toBe("3 of 40 projects");
  });

  it("returns '0 of' label when searching with no results", () => {
    expect(projectCountLabel(0, 40, true)).toBe("0 of 40 projects");
  });

  it("returns singular 'of' label when searching with one result", () => {
    expect(projectCountLabel(1, 1, true)).toBe("1 of 1 project");
  });
});
