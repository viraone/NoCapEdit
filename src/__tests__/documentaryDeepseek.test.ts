import { describe, expect, it } from "vitest";
import { modelRequest } from "@/lib/documentary/ai";
import { chatBody, type DocChatMessage } from "@/lib/documentary/chat";
import { DEFAULT_AI_SETTINGS, type AiSettings } from "@/lib/edit/aiHighlights";

const settings = (patch: Partial<AiSettings>): AiSettings => ({ ...DEFAULT_AI_SETTINGS, ...patch });

describe("documentary DeepSeek requests", () => {
  it("chatBody maps retired DeepSeek names and disables thinking", () => {
    const messages: DocChatMessage[] = [{ role: "user", content: "q" }];
    const body = chatBody("deepseek-chat", "BRIEF", messages, () => "[NOTE]");
    expect(body.model).toBe("deepseek-flash");
    expect(body.thinking).toEqual({ type: "disabled" });
  });

  it("modelRequest for DeepSeek maps retired names and disables thinking", () => {
    const req = modelRequest(settings({ provider: "deepseek", deepseekKey: "k", deepseekModel: "deepseek-chat" }), "S", "U");
    expect(req.body.model).toBe("deepseek-flash");
    expect(req.body.thinking).toEqual({ type: "disabled" });
  });

  it("modelRequest for a non-DeepSeek provider has no thinking field", () => {
    const req = modelRequest(settings({ provider: "openai", apiKey: "k", apiModel: "gpt-x" }), "S", "U");
    expect(req.body).not.toHaveProperty("thinking");
    expect(req.body.model).toBe("gpt-x");
  });
});
