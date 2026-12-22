import { describe, expect, it, vi, beforeEach } from "vitest";
import { useEditor } from "@/store/editorStore";
import { useSentenceOffer, redoWholeSentences } from "@/lib/chat/sentenceOffer";
import type { SentenceCheck } from "@/lib/chat/runWholeEdit";

vi.mock("@/lib/coach/makeCaptions", () => ({
  makeCaptionsNow: vi.fn(),
}));

vi.mock("@/lib/chat/addFileJob", () => ({
  addMusicNow: vi.fn(),
  addPictureNow: vi.fn(),
}));

vi.mock("@/lib/storage/db", () => ({
  saveProject: vi.fn(async () => {}),
}));

vi.mock("@/components/timeline/useActiveMoment", () => ({
  activeMoment: vi.fn(() => null),
}));

describe("sentenceOffer store", () => {
  beforeEach(() => {
    useSentenceOffer.setState({ offers: {} });
  });

  it("put then read back", () => {
    const offer = { changed: true } as unknown as SentenceCheck;
    useSentenceOffer.getState().put(1, offer);
    expect(useSentenceOffer.getState().offers[1]).toBe(offer);
  });

  it("put twice on the same id replaces", () => {
    const first = { changed: true } as unknown as SentenceCheck;
    const second = { changed: false } as unknown as SentenceCheck;
    useSentenceOffer.getState().put(1, first);
    useSentenceOffer.getState().put(1, second);
    expect(useSentenceOffer.getState().offers[1]).toBe(second);
  });

  it("clear removes only that id and gives a new offers object", () => {
    const a = { changed: true } as unknown as SentenceCheck;
    const b = { changed: true } as unknown as SentenceCheck;
    useSentenceOffer.getState().put(1, a);
    useSentenceOffer.getState().put(2, b);
    const before = useSentenceOffer.getState().offers;
    useSentenceOffer.getState().clear(1);
    const after = useSentenceOffer.getState().offers;
    expect(after).not.toBe(before);
    expect(after[1]).toBeUndefined();
    expect(after[2]).toBe(b);
  });
});

describe("redoWholeSentences", () => {
  beforeEach(() => {
    useSentenceOffer.setState({ offers: {} });
    useEditor.setState({
      project: null,
      past: [],
      future: [],
      txSnapshot: null,
      currentTime: 0,
      selection: null,
    });
  });

  it("no offer stored for the message returns nothing to change", async () => {
    const msg = await redoWholeSentences({
      projectId: "p1",
      messageId: 1,
      steps: [],
    });
    expect(msg).toBe("There is nothing to change.");
  });

  it("offer whose changed is false returns nothing to change", async () => {
    const offer = { changed: false } as unknown as SentenceCheck;
    useSentenceOffer.getState().put(1, offer);
    const msg = await redoWholeSentences({
      projectId: "p1",
      messageId: 1,
      steps: [],
    });
    expect(msg).toBe("There is nothing to change.");
  });

  it("no open project returns video no longer open", async () => {
    useEditor.setState({ project: null });
    const offer = { changed: true } as unknown as SentenceCheck;
    useSentenceOffer.getState().put(1, offer);
    const msg = await redoWholeSentences({
      projectId: "p1",
      messageId: 1,
      steps: [],
    });
    expect(msg).toBe("The video is no longer open.");
  });
});
