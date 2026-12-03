type CompanyId = "openai" | "anthropic" | "gemini" | "openrouter" | "deepseek"

interface Company {
  id: CompanyId
  name: string
  pictures: boolean
  keyPage: string
}

const COMPANIES: readonly Company[] = [
  { id: "openai", name: "OpenAI", pictures: true, keyPage: "https://platform.openai.com/api-keys" },
  { id: "anthropic", name: "Anthropic", pictures: true, keyPage: "https://console.anthropic.com/settings/keys" },
  { id: "gemini", name: "Google Gemini", pictures: true, keyPage: "https://aistudio.google.com/apikey" },
  { id: "openrouter", name: "OpenRouter", pictures: true, keyPage: "https://openrouter.ai/keys" },
  { id: "deepseek", name: "DeepSeek", pictures: false, keyPage: "https://platform.deepseek.com/api_keys" },
]

function companyById(id: unknown): Company | null {
  if (typeof id !== "string") return null
  return COMPANIES.find((c) => c.id === id) ?? null
}

type AiPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }

interface AiMessage {
  role: "system" | "user" | "assistant"
  content: string | AiPart[]
}

interface AiAsk {
  messages: AiMessage[]
  temperature: number
  maxTokens: number
}

interface WireRequest {
  url: string
  method: "GET" | "POST"
  headers: Record<string, string>
  body?: string
}

function cleanKey(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const trimmed = raw.trim()
  if (trimmed.length < 8 || trimmed.length > 512) return null
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i)
    if (code < 0x21 || code > 0x7e) return null
  }
  return trimmed
}

function validModel(company: CompanyId, model: unknown): model is string {
  if (typeof model !== "string") return false
  if (model.length < 1 || model.length > 120) return false
  if (!/^[a-zA-Z0-9._\-:\/]+$/.test(model)) return false
  if (model.includes("..")) return false
  if (company === "gemini" && (model.includes("/") || model.includes(":"))) return false
  return true
}

function room(maxTokens: number): number {
  return Math.min(8000, Math.max(4096, maxTokens * 4))
}

function authHeaders(company: CompanyId, key: string): Record<string, string> {
  const cleaned = cleanKey(key)
  if (cleaned === null) throw new Error("That key does not look right.")
  switch (company) {
    case "openai":
    case "openrouter":
    case "deepseek":
      return { authorization: `Bearer ${cleaned}` }
    case "anthropic":
      return {
        "x-api-key": cleaned,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      }
    case "gemini":
      return { "x-goog-api-key": cleaned }
  }
}

function extractJpegData(url: string): string {
  const prefix = "data:image/jpeg;base64,"
  if (!url.startsWith(prefix)) throw new Error("Only JPEG pictures can be sent.")
  return url.slice(prefix.length)
}

function contentToText(content: string | AiPart[]): string {
  if (typeof content === "string") return content
  return content.filter((p) => p.type === "text").map((p) => p.text).join("\n")
}

function hasImage(content: string | AiPart[]): boolean {
  if (typeof content === "string") return false
  return content.some((p) => p.type === "image_url")
}

function chatRequest(company: CompanyId, key: string, model: string, ask: AiAsk): WireRequest {
  if (!validModel(company, model)) throw new Error("That model name does not look right.")
  const headers = { ...authHeaders(company, key), "content-type": "application/json" }
  const max = room(ask.maxTokens)
  const messages = ask.messages

  if (company === "openai") {
    const body = { model, messages, max_completion_tokens: max }
    return { url: "https://api.openai.com/v1/chat/completions", method: "POST", headers, body: JSON.stringify(body) }
  }

  if (company === "openrouter") {
    const body = { model, messages, max_tokens: max, temperature: ask.temperature }
    return { url: "https://openrouter.ai/api/v1/chat/completions", method: "POST", headers, body: JSON.stringify(body) }
  }

  if (company === "deepseek") {
    for (const m of messages) {
      if (hasImage(m.content)) throw new Error("DeepSeek reads words only.")
    }
    const mapped = messages.map((m) => ({ role: m.role, content: contentToText(m.content) }))
    const body = { model, messages: mapped, max_tokens: max, temperature: ask.temperature }
    return { url: "https://api.deepseek.com/chat/completions", method: "POST", headers, body: JSON.stringify(body) }
  }

  if (company === "anthropic") {
    const systemMsgs = messages.filter((m) => m.role === "system")
    const system = systemMsgs.map((m) => contentToText(m.content)).join("\n\n")
    const otherMsgs = messages.filter((m) => m.role !== "system")
    const anthropicMessages = otherMsgs.map((m) => {
      if (typeof m.content === "string") return { role: m.role, content: m.content }
      const parts = m.content.map((p) => {
        if (p.type === "text") return { type: "text", text: p.text }
        return { type: "image", source: { type: "base64", media_type: "image/jpeg", data: extractJpegData(p.image_url.url) } }
      })
      return { role: m.role, content: parts }
    })
    const body: Record<string, unknown> = { model, max_tokens: max, messages: anthropicMessages }
    if (system) body.system = system
    return { url: "https://api.anthropic.com/v1/messages", method: "POST", headers, body: JSON.stringify(body) }
  }

  // gemini
  const systemMsgs = messages.filter((m) => m.role === "system")
  const systemText = systemMsgs.map((m) => contentToText(m.content)).join("\n\n")
  const otherMsgs = messages.filter((m) => m.role !== "system")
  const contents = otherMsgs.map((m) => {
    const role = m.role === "assistant" ? "model" : "user"
    let parts: unknown[]
    if (typeof m.content === "string") {
      parts = [{ text: m.content }]
    } else {
      parts = m.content.map((p) => {
        if (p.type === "text") return { text: p.text }
        return { inlineData: { mimeType: "image/jpeg", data: extractJpegData(p.image_url.url) } }
      })
    }
    return { role, parts }
  })
  const body: Record<string, unknown> = {
    contents,
    generationConfig: { maxOutputTokens: max, temperature: ask.temperature },
  }
  if (systemText) body.systemInstruction = { parts: [{ text: systemText }] }
  return { url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, method: "POST", headers, body: JSON.stringify(body) }
}

export {
  COMPANIES,
  companyById,
  cleanKey,
  validModel,
  room,
  authHeaders,
  chatRequest,
}
export type { CompanyId, Company, AiPart, AiMessage, AiAsk, WireRequest }
