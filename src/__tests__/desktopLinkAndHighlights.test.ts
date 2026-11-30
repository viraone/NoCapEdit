import { describe, expect, it } from "vitest";
import { publicUrl, checkLink } from "../../desktop/lib/linkCheck.mjs";
import { onProfile, highlightsInView, highlightNames } from "../../desktop/lib/highlights.mjs";

type Ask = (url: URL, init: unknown) => Promise<{ status: number; headers: { get: (name: string) => string | null }; body: null }>;

function answer(status: number, location: string | null = null) {
  return { status, headers: { get: (name: string) => (name.toLowerCase() === "location" ? location : null) }, body: null };
}

describe("publicUrl", () => {
  it("adds https to a bare host", () => {
    expect(publicUrl("example.com/x")?.href).toBe("https://example.com/x");
  });

  it("rejects non-web, private and credential addresses", () => {
    for (const raw of ["ftp://example.com", "http://localhost:3000", "http://127.0.0.1/", "http://[::1]/", "http://192.168.1.4/", "http://mac.local/", "http://user:pw@example.com/", ""]) {
      expect(publicUrl(raw)).toBeNull();
    }
  });
});

describe("checkLink", () => {
  it("ok on 200", async () => {
    const ask: Ask = async () => answer(200);
    expect((await checkLink("example.com", ask as unknown as typeof fetch)).state).toBe("ok");
  });

  it("broken on 404 with the code in the note", async () => {
    const ask: Ask = async () => answer(404);
    const r = await checkLink("example.com", ask as unknown as typeof fetch);
    expect(r.state).toBe("broken");
    expect(r.note).toContain("404");
  });

  it("unknown on 403", async () => {
    const ask: Ask = async () => answer(403);
    expect((await checkLink("example.com", ask as unknown as typeof fetch)).state).toBe("unknown");
  });

  it("broken when ask throws", async () => {
    const ask: Ask = async () => {
      throw new Error("down");
    };
    expect((await checkLink("example.com", ask as unknown as typeof fetch)).state).toBe("broken");
  });

  it("follows a 301 to /next then 200, asking twice", async () => {
    let calls = 0;
    const ask: Ask = async () => {
      calls += 1;
      return calls === 1 ? answer(301, "/next") : answer(200);
    };
    const r = await checkLink("example.com", ask as unknown as typeof fetch);
    expect(r.state).toBe("ok");
    expect(calls).toBe(2);
  });

  it("unknown on a 302 to a private address, asking once", async () => {
    let calls = 0;
    const ask: Ask = async () => {
      calls += 1;
      return answer(302, "http://127.0.0.1/");
    };
    const r = await checkLink("example.com", ask as unknown as typeof fetch);
    expect(r.state).toBe("unknown");
    expect(calls).toBe(1);
  });

  it("broken on endless 301s", async () => {
    const ask: Ask = async () => answer(301, "/loop");
    expect((await checkLink("example.com", ask as unknown as typeof fetch)).state).toBe("broken");
  });
});

describe("highlights", () => {
  it("onProfile when the header container is present", () => {
    expect(onProfile([{ id: "profile_header_container", text: "", desc: "", x: 0, y: 0 }])).toBe(true);
    expect(onProfile([{ id: "other", text: "", desc: "", x: 0, y: 0 }])).toBe(false);
  });

  it("highlightsInView pairs a picture with its label", () => {
    const nodes = [
      { id: "avatar_image_view", text: "", desc: "someone's highlight story at column 2", x: 366, y: 1341 },
      { id: "username", text: "Thanksgiving", desc: "", x: 366, y: 1465 },
    ];
    expect(highlightsInView(nodes)).toEqual([{ column: 2, name: "Thanksgiving", y: 1341 }]);
  });

  it("ignores a picture with no column in its desc", () => {
    const nodes = [
      { id: "avatar_image_view", text: "", desc: "someone's story", x: 366, y: 1341 },
      { id: "username", text: "Thanksgiving", desc: "", x: 366, y: 1465 },
    ];
    expect(highlightsInView(nodes)).toEqual([]);
  });

  it("does not match a label far to the side", () => {
    const nodes = [
      { id: "avatar_image_view", text: "", desc: "someone's highlight story at column 2", x: 366, y: 1341 },
      { id: "username", text: "Thanksgiving", desc: "", x: 566, y: 1465 },
    ];
    expect(highlightsInView(nodes)).toEqual([]);
  });

  it("highlightNames groups by name, most common first", () => {
    const map = new Map<number, string>([[2, "Thanksgiving"], [1, "Highlights"], [3, "highlights"]]);
    expect(highlightNames(map)).toEqual([{ name: "Highlights", count: 2 }, { name: "Thanksgiving", count: 1 }]);
  });
});
