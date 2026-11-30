import { describe, expect, it } from "vitest";
import { flyerRequest, parseFlyer } from "../../desktop/lib/flyer.mjs";

describe("flyerRequest", () => {
  it("builds the chat completions body", () => {
    const body = flyerRequest("deepseek-flash", "QUJD");
    expect(body.model).toBe("deepseek-flash");
    expect(body.temperature).toBe(0);
    expect(body.max_tokens).toBe(2000);
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.messages[0]).toEqual({ role: "system", content: expect.any(String) });
    const user = body.messages[1];
    expect(user.role).toBe("user");
    expect(user.content[0]).toEqual({ type: "image_url", image_url: { url: "data:image/jpeg;base64,QUJD" } });
    expect(user.content[1]).toEqual({ type: "text", text: "Read this flyer." });
  });
});

describe("parseFlyer", () => {
  it("reads a good answer", () => {
    const flyer = parseFlyer(
      JSON.stringify({ month: 6, day: 14, weekday: "Friday", hour: 20, minute: 30, venue: "The Basement", title: "Late Set" }),
    );
    expect(flyer).toEqual({
      date: { month: 6, day: 14 },
      time: { hour: 20, minute: 30 },
      weekday: "Friday",
      venue: "The Basement",
      title: "Late Set",
    });
  });

  it("drops Feb 30", () => {
    const flyer = parseFlyer(JSON.stringify({ month: 2, day: 30, hour: 8, minute: 0, venue: "V", title: "T" }));
    expect(flyer?.date).toBeNull();
  });

  it("drops month 13", () => {
    const flyer = parseFlyer(JSON.stringify({ month: 13, day: 1, hour: 8, minute: 0, venue: "V", title: "T" }));
    expect(flyer?.date).toBeNull();
  });

  it("treats a missing minute as 0", () => {
    const flyer = parseFlyer(JSON.stringify({ month: 6, day: 14, hour: 20, venue: "V", title: "T" }));
    expect(flyer?.time).toEqual({ hour: 20, minute: 0 });
  });

  it("drops hour 24", () => {
    const flyer = parseFlyer(JSON.stringify({ month: 6, day: 14, hour: 24, minute: 0, venue: "V", title: "T" }));
    expect(flyer?.time).toBeNull();
  });

  it("returns null for non-JSON", () => {
    expect(parseFlyer("not json")).toBeNull();
  });

  it("returns null for a JSON array", () => {
    expect(parseFlyer(JSON.stringify([1, 2, 3]))).toBeNull();
  });

  it("cleans a long and multi-line venue", () => {
    const long = "The Basement\n\tClub  ".repeat(20);
    const flyer = parseFlyer(JSON.stringify({ month: 6, day: 14, hour: 20, minute: 0, venue: long, title: "T" }));
    expect(flyer?.venue).toBe("The Basement Club The Basement Club The Basement Club The Basement Club The Base");
    expect(flyer?.venue.length).toBeLessThanOrEqual(80);
  });
});
