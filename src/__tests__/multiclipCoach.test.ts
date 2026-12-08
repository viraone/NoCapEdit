import { describe, it, expect } from "vitest";
import { buildCoachAsk } from "@/lib/multiclip/coachAsk";
import { askTheCoach, type CoachDeps } from "@/lib/multiclip/coachSend";
import type { PlanInput } from "@/lib/multiclip/plan";
import type { SoundReport } from "@/lib/multiclip/types";
import type { PictureResult } from "@/lib/multiclip/readPicture";
import type { SavedKey } from "@/lib/ai/userKey";
import type { CompanyId, AiAsk } from "@/lib/ai/keyProviders";

function makeReport(): SoundReport {
  return {
    recordings: [
      { clipIds: ["id-a"], voiceDb: -30, quietDb: -40, cleanDb: 10, laughDb: -10, peak: 0.5, strip: [] },
      { clipIds: ["id-b"], voiceDb: -20, quietDb: -30, cleanDb: 20, laughDb: -5, peak: 0.99, strip: [] },
      { clipIds: ["id-c"], voiceDb: -25, quietDb: -35, cleanDb: 15, laughDb: -2, peak: 0.8, strip: [] },
    ],
    words: 0,
    laughs: 2,
    quieterDb: -35,
    start: 0,
    end: 100,
    moments: [],
    longest: null,
    best: null,
    quietest: null,
  };
}

function makePictures(): PictureResult[] {
  return [
    {
      picture: { id: "id-a", width: 1920, height: 1080, light: 100, performer: { x: 0.5, top: 0.2, height: 0.55, wholeBody: true, frame: 0 } },
      face: "",
      frame: "data:image/jpeg;base64,AAAA",
      hdr: false,
      fps: 30,
    },
    {
      picture: { id: "id-b", width: 1920, height: 1080, light: 80, performer: { x: 0.5, top: 0.3, height: 0.6, wholeBody: false, frame: 0 } },
      face: "",
      frame: "data:image/jpeg;base64,BBBB",
      hdr: true,
      fps: 30,
    },
    {
      picture: { id: "id-c", width: 1920, height: 1080, light: 90, performer: { x: 0.5, top: 0.4, height: 0.3, wholeBody: false, frame: 0 } },
      face: "",
      frame: "data:image/jpeg;base64,CCCC",
      hdr: false,
      fps: 24,
    },
    {
      picture: { id: "id-d", width: 1920, height: 1080, light: 95, performer: { x: 0.5, top: 0.2, height: 0.5, wholeBody: true, frame: 0 } },
      face: "",
      frame: "data:image/jpeg;base64,DDDD",
      hdr: false,
      fps: 30,
    },
  ];
}

function makeInput(): PlanInput {
  return {
    report: makeReport(),
    pictures: makePictures(),
    names: {
      "id-a": "SecretShow-Front",
      "id-b": "SecretShow-Side",
      "id-c": "SecretShow-Back",
      "id-d": "SecretShow-Wide",
    },
  };
}

function makeSavedKey(company: CompanyId = "openai", pictures = false): SavedKey {
  return { company, key: "sk-test-key-1234567890", model: "gpt-4o", pictures };
}

function makeDeps(overrides: Partial<CoachDeps> = {}): CoachDeps {
  return {
    loadKey: () => makeSavedKey(),
    allowPictures: () => true,
    askPictures: async () => true,
    askCompany: async () => "Clip 1 is your best.",
    ...overrides,
  };
}

describe("buildCoachAsk privacy", () => {
  it("a) JSON of ask never contains real clip names or ids (with and without pictures)", () => {
    const input = makeInput();
    const realNames = Object.values(input.names);
    const realIds = Object.keys(input.names);

    const { ask: askNoPic } = buildCoachAsk(input, false);
    const jsonNoPic = JSON.stringify(askNoPic);
    for (const name of realNames) {
      expect(jsonNoPic).not.toContain(name);
    }
    for (const id of realIds) {
      expect(jsonNoPic).not.toContain(id);
    }

    const { ask: askWithPic } = buildCoachAsk(input, true);
    const jsonWithPic = JSON.stringify(askWithPic);
    for (const name of realNames) {
      expect(jsonWithPic).not.toContain(name);
    }
    for (const id of realIds) {
      expect(jsonWithPic).not.toContain(id);
    }
  });
});

describe("buildCoachAsk pictures", () => {
  it("b) no image_url when withPictures=false; one per valid frame when true", () => {
    const input = makeInput();

    const { ask: askNoPic, sent: sentNoPic } = buildCoachAsk(input, false);
    const userContent = askNoPic.messages[1].content;
    expect(Array.isArray(userContent)).toBe(true);
    const partsNoPic = userContent as Array<{ type: string }>;
    expect(partsNoPic.some((p) => p.type === "image_url")).toBe(false);
    expect(sentNoPic).toBe(0);

    const { ask: askWithPic, sent: sentWithPic } = buildCoachAsk(input, true);
    const userContentPic = askWithPic.messages[1].content;
    const partsPic = userContentPic as Array<{ type: string }>;
    const imageParts = partsPic.filter((p) => p.type === "image_url");
    // id-a, id-b, id-c are matched (in recordings); id-d is not
    // All three matched clips have valid data:image/jpeg;base64 frames
    expect(imageParts.length).toBe(3);
    expect(sentWithPic).toBe(3);
  });

  it("c) unmatched clip picture data does not appear in the ask", () => {
    const input = makeInput();
    const { ask } = buildCoachAsk(input, true);
    const json = JSON.stringify(ask);
    // id-d is in names/pictures but not in any recording, so its frame should not appear
    expect(json).not.toContain("DDDD");
    // matched clips should appear
    expect(json).toContain("AAAA");
    expect(json).toContain("BBBB");
    expect(json).toContain("CCCC");
  });
});

describe("askTheCoach", () => {
  it("d1) reply with Clip 1 gets real name substituted", async () => {
    const input = makeInput();
    const deps = makeDeps({
      askCompany: async () => "Clip 1 is your best.",
    });
    const result = await askTheCoach(input, deps);
    expect(result.text).toBe("SecretShow-Front is your best.");
    expect(result.company).toBe("OpenAI");
  });

  it("d2) when askPictures returns false, no image_url in ask and pictures is 0", async () => {
    const input = makeInput();
    let capturedAsk: AiAsk | null = null;
    const deps = makeDeps({
      askPictures: async () => false,
      askCompany: async (_who, ask) => {
        capturedAsk = ask;
        return "Good job.";
      },
    });
    const result = await askTheCoach(input, deps);
    expect(result.pictures).toBe(0);
    const userContent = capturedAsk!.messages[1].content;
    const parts = userContent as Array<{ type: string }>;
    expect(parts.some((p) => p.type === "image_url")).toBe(false);
  });

  it("d3) throws when no key is saved", async () => {
    const input = makeInput();
    const deps = makeDeps({
      loadKey: () => null,
    });
    await expect(askTheCoach(input, deps)).rejects.toThrow("Add your AI key first.");
  });
});
