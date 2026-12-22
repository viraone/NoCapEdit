import { describe, expect, it } from "vitest";
import { createProject, createClip, createTextOverlay } from "@/lib/models/project";
import { planText, applyText, screenTexts, type TextChange } from "@/lib/chat/areas/textArea";
import { NOT_POSSIBLE } from "@/lib/chat/areas/shared";

const makeProject = () => {
  const p = createProject({ name: "t" });
  p.clips = [
    {
      ...createClip({
        assetId: "a",
        name: "A",
        duration: 20,
        width: 1920,
        height: 1080,
        hasAudio: true,
      }),
      id: "A",
    },
  ];
  return p;
};

const withText = () => {
  const p = makeProject();
  const o = createTextOverlay("title", 2, 6);
  o.text = "HELLO";
  p.overlays.push(o);
  return p;
};

const changeOf = (r: ReturnType<typeof planText>): TextChange => {
  if (!r || !("change" in r)) {
    throw new Error("no change planned");
  }
  return r.change;
};

describe("textArea", () => {
  it("returns null for an unknown type", () => {
    const p = makeProject();
    expect(planText(p, { type: "nope" })).toBeNull();
  });

  it("adds a banner text at the top", () => {
    const p = makeProject();
    const change = changeOf(
      planText(p, {
        type: "add_text",
        words: "SALE TODAY",
        from: "0:05",
        to: "0:10",
        style: "banner",
        where: "top",
      })
    );
    applyText(p, change);
    const texts = screenTexts(p);
    expect(texts).toHaveLength(1);
    expect(texts[0].text).toBe("SALE TODAY");
    expect(texts[0].variant).toBe("banner");
    expect(texts[0].start).toBe(5);
    expect(texts[0].end).toBe(10);
    expect(texts[0].y).toBe(0.15);
  });

  it("refuses empty words", () => {
    const p = makeProject();
    const r = planText(p, { type: "add_text", words: "" });
    expect(r).toEqual({ refused: "Give the words to show, up to 80 characters." });
  });

  it("refuses a too-short range", () => {
    const p = makeProject();
    const r = planText(p, { type: "add_text", words: "Hi", from: "0:05", to: "0:05.2" });
    expect(r).toEqual({ refused: "That is too short to read." });
  });

  it("defaults add_text to the whole video", () => {
    const p = makeProject();
    const change = changeOf(planText(p, { type: "add_text", words: "Hi" }));
    applyText(p, change);
    const texts = screenTexts(p);
    expect(texts[0].start).toBe(0);
    expect(texts[0].end).toBe(20);
  });

  it("changes the look of a text", () => {
    const p = withText();
    const change = changeOf(
      planText(p, {
        type: "text_look",
        text: "T1",
        font: "bangers",
        color: "yellow",
        size: "big",
        bold: false,
        animation: "pop",
        where: "bottom",
      })
    );
    applyText(p, change);
    const t = screenTexts(p)[0];
    expect(t.fontFamily).toBe("bangers");
    expect(t.color).toBe("#ffd60a");
    expect(t.fontSize).toBe(0.065);
    expect(t.bold).toBe(false);
    expect(t.animation).toBe("pop");
    expect(t.y).toBe(0.85);
  });

  it("clears the background", () => {
    const p = withText();
    const change = changeOf(planText(p, { type: "text_look", text: "T1", background: "none" }));
    applyText(p, change);
    expect(screenTexts(p)[0].background).toBeNull();
  });

  it("refuses a missing text number", () => {
    const p = withText();
    const r = planText(p, { type: "text_look", text: "T2", color: "red" });
    expect(r).toEqual({ refused: "There is no text with that number." });
  });

  it("refuses an empty look", () => {
    const p = withText();
    const r = planText(p, { type: "text_look", text: "T1" });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("refuses an unknown font", () => {
    const p = withText();
    const r = planText(p, { type: "text_look", text: "T1", font: "wingdings" });
    expect(r).toEqual({ refused: "There is no font called that." });
  });

  it("changes the time of a text", () => {
    const p = withText();
    const change = changeOf(planText(p, { type: "text_time", text: "T1", to: "0:09" }));
    applyText(p, change);
    const t = screenTexts(p)[0];
    expect(t.start).toBe(2);
    expect(t.end).toBe(9);
  });

  it("deletes a text", () => {
    const p = withText();
    const change = changeOf(planText(p, { type: "delete_text", text: "T1" }));
    applyText(p, change);
    expect(screenTexts(p)).toHaveLength(0);
  });

  it("applies sticker look to a chat-added banner", () => {
    const p = makeProject();
    const change = changeOf(
      planText(p, {
        type: "add_text",
        words: "SALE TODAY",
        from: "0:05",
        to: "0:10",
        style: "banner",
        where: "top",
      })
    );
    applyText(p, change);
    const texts = screenTexts(p);
    expect(texts).toHaveLength(1);
    expect(texts[0].boxLook).toBe("sticker");
    expect(texts[0].background).toBe("#facc15");
    expect(texts[0].color).toBe("#111111");
    expect(texts[0].uppercase).toBe(true);
    expect(texts[0].text).toBe("SALE TODAY");
    expect(texts[0].y).toBe(0.15);
  });

  it("leaves a chat-added title without a box look", () => {
    const p = makeProject();
    const change = changeOf(
      planText(p, {
        type: "add_text",
        words: "HELLO",
        from: "0:05",
        to: "0:10",
        style: "title",
        where: "top",
      })
    );
    applyText(p, change);
    const texts = screenTexts(p);
    expect(texts).toHaveLength(1);
    expect(texts[0].boxLook).toBeUndefined();
  });
});
