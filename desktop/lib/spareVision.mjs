// Pure helpers for sending the picture checks' chat messages to DeepSeek, pictures included.

/**
 * The Gemini-shaped request askDeepseek takes, built from OpenAI-style chat messages: the system
 * message, then each user message with its text and image_url data URLs. Asks for a JSON answer
 * only when the system text mentions JSON.
 * @param {{ role: string, content: unknown }[]} messages
 * @param {number} temperature
 * @param {number} maxTokens
 * @returns {{ systemInstruction: { parts: { text: string }[] }, contents: { role: string, parts: any[] }[], generationConfig: { temperature: number, maxOutputTokens: number, responseMimeType?: string } }}
 */
export function spareVisionRequest(messages, temperature, maxTokens) {
  const systemText = messageText(messages.find((m) => m.role === "system")?.content);
  const contents = [];
  for (const message of messages) {
    if (message.role === "system") continue;
    const parts = [];
    if (typeof message.content === "string") {
      parts.push({ text: message.content });
    } else if (Array.isArray(message.content)) {
      for (const part of message.content) {
        if (part?.type === "text" && typeof part.text === "string") {
          parts.push({ text: part.text });
        } else if (part?.type === "image_url" && typeof part.image_url?.url === "string") {
          const match = /^data:([^;,]+);base64,(.*)$/.exec(part.image_url.url);
          if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
        }
      }
    }
    contents.push({ role: message.role === "assistant" ? "model" : "user", parts });
  }
  /** @type {{ temperature: number, maxOutputTokens: number, responseMimeType?: string }} */
  const generationConfig = { temperature, maxOutputTokens: maxTokens };
  if (/json/i.test(systemText)) generationConfig.responseMimeType = "application/json";
  return {
    systemInstruction: { parts: [{ text: systemText }] },
    contents,
    generationConfig,
  };
}

/**
 * The text of a message's content, whether it is a string or a list of text parts.
 * @param {unknown} content
 * @returns {string}
 */
function messageText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => (part?.type === "text" && typeof part.text === "string" ? part.text : ""))
    .join("\n");
}
