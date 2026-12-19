import { describe, it, expect, vi } from "vitest";
import {
  rulesOffEverywhere,
  rulesOffFor,
  turnOffEverywhere,
  allowForProject,
  turnOn,
} from "@/lib/coach/ruleAllow";

function setupLocalStorage() {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
  vi.stubGlobal("localStorage", mockLocalStorage);
  return store;
}

describe("ruleAllow", () => {
  it("allowing for one project does not affect another", () => {
    setupLocalStorage();
    allowForProject("p1", ["interviewer"]);
    expect(rulesOffFor("p1")).toContain("interviewer");
    expect(rulesOffFor("p2")).not.toContain("interviewer");
  });

  it("turnOffEverywhere affects all projects", () => {
    setupLocalStorage();
    turnOffEverywhere(["long"]);
    expect(rulesOffFor("p1")).toContain("long");
    expect(rulesOffFor("p2")).toContain("long");
  });

  it("calling turnOffEverywhere twice keeps both ids", () => {
    setupLocalStorage();
    turnOffEverywhere(["interviewer"]);
    turnOffEverywhere(["opening"]);
    const off = rulesOffEverywhere();
    expect(off).toContain("interviewer");
    expect(off).toContain("opening");
  });

  it("calling allowForProject twice keeps both ids", () => {
    setupLocalStorage();
    allowForProject("p1", ["interviewer"]);
    allowForProject("p1", ["opening"]);
    const off = rulesOffFor("p1");
    expect(off).toContain("interviewer");
    expect(off).toContain("opening");
  });

  it("turnOn removes from everywhere and from every project", () => {
    setupLocalStorage();
    turnOffEverywhere(["long"]);
    allowForProject("p1", ["long"]);
    allowForProject("p2", ["long"]);
    turnOn("long");
    expect(rulesOffEverywhere()).not.toContain("long");
    expect(rulesOffFor("p1")).not.toContain("long");
    expect(rulesOffFor("p2")).not.toContain("long");
  });

  it("price is ignored", () => {
    setupLocalStorage();
    turnOffEverywhere(["price" as never]);
    expect(rulesOffEverywhere()).not.toContain("price");
    allowForProject("p1", ["price" as never]);
    expect(rulesOffFor("p1")).not.toContain("price");
  });

  it("bad JSON gives []", () => {
    const store = setupLocalStorage();
    store.set("nocap.coachRulesOff", "not json");
    store.set("nocap.coachRulesAllowed", "not json");
    expect(rulesOffEverywhere()).toEqual([]);
    expect(rulesOffFor("p1")).toEqual([]);
  });
});
