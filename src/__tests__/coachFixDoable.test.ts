import { describe, it, expect } from "vitest";
import { canFixFromChat } from "@/lib/coach/fixDoable";

describe("canFixFromChat", () => {
  it("refuses crop/close-up", () => {
    expect(
      canFixFromChat(
        "Crop the video to a medium close-up of the comedian's chest and head to make him look larger and more engaging.",
      ),
    ).toBe(false);
  });

  it("refuses zoom/effect", () => {
    expect(
      canFixFromChat(
        "Add a visual zoom-in effect on the comedian's face during the punchline to emphasize the joke.",
      ),
    ).toBe(false);
  });

  it("refuses reframe/framing", () => {
    expect(canFixFromChat("Frame it tighter with a reframe")).toBe(false);
  });

  it("refuses transition", () => {
    expect(canFixFromChat("Add a transition between pieces")).toBe(false);
  });

  it("accepts start time trim", () => {
    expect(
      canFixFromChat(
        "Start the video at 0:05.5 to open directly on the punchline 'I'm a piece of shit' instead of the setup.",
      ),
    ).toBe(true);
  });

  it("accepts music volume", () => {
    expect(canFixFromChat("Turn the music down to 25%.")).toBe(true);
  });

  it("accepts cut piece", () => {
    expect(canFixFromChat("Cut the second piece.")).toBe(true);
  });

  it("accepts empty string", () => {
    expect(canFixFromChat("")).toBe(true);
  });

  it("refuses increase volume", () => {
    expect(canFixFromChat("Increase the volume of the opening")).toBe(false);
  });

  it("accepts add text to opening frame", () => {
    expect(
      canFixFromChat("Add the text 'Have you ever?' to the opening frame"),
    ).toBe(true);
  });

  it("refuses fill the frame", () => {
    expect(canFixFromChat("Fill the frame with the face")).toBe(false);
  });

  it("refuses frame the comic closer", () => {
    expect(canFixFromChat("Frame the comic closer")).toBe(false);
  });

  it("refuses turn up the voice", () => {
    expect(canFixFromChat("Turn up the voice")).toBe(false);
  });

  it("accepts add banner on first frame", () => {
    expect(canFixFromChat("Add a banner on the first frame")).toBe(true);
  });

  it('accepts add text with double quotes', () => {
    expect(
      canFixFromChat('Add the text "Zoom out of your comfort zone" at the start'),
    ).toBe(true);
  });
});
