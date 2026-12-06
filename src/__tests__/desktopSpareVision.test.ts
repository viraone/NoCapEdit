// @vitest-environment node
import { describe, expect, it } from "vitest";
import { spareVisionRequest } from "../../desktop/lib/spareVision.mjs";
import { toDeepseekRequest } from "../../desktop/lib/deepseek.mjs";

const JPEG = "data:image/jpeg;base64,AAAA";
const messages = [
  { role: "system", content: "Answer with one JSON object." },
  {
    role: "user",
    content: [
      { type: "text", text: "Facts about the video:\nFunny." },
      { type: "text", text: "Picture at 0.0 s:" },
      { type: "image_url", image_url: { url: JPEG } },
    ],
  },
];

describe("spareVisionRequest", () => {
  it("keeps the system words and the pictures", () => {
    const req = spareVisionRequest(messages, 0.3, 1400);
    expect(req.systemInstruction.parts[0].text).toBe("Answer with one JSON object.");
    expect(req.contents).toEqual([
      {
        role: "user",
        parts: [
          { text: "Facts about the video:\nFunny." },
          { text: "Picture at 0.0 s:" },
          { inlineData: { mimeType: "image/jpeg", data: "AAAA" } },
        ],
      },
    ]);
  });

  it("keeps temperature and max tokens", () => {
    expect(spareVisionRequest(messages, 0.2, 700).generationConfig).toEqual({
      temperature: 0.2,
      maxOutputTokens: 700,
      responseMimeType: "application/json",
    });
  });

  it("asks for JSON only when the system text mentions JSON", () => {
    const plain = [{ role: "system", content: "Pick the best picture." }, messages[1]];
    expect(spareVisionRequest(plain, 0.2, 700).generationConfig.responseMimeType).toBeUndefined();
  });

  it("survives the trip to DeepSeek's request with the picture", () => {
    const req = toDeepseekRequest(spareVisionRequest(messages, 0.3, 1400), "deepseek-chat");
    expect(req.messages[1].content[2]).toEqual({ type: "image_url", image_url: { url: JPEG } });
    expect(req.response_format).toEqual({ type: "json_object" });
    expect(req.temperature).toBe(0.3);
    expect(req.max_tokens).toBe(1400);
  });
});
