import { CompanyId, WireRequest, authHeaders, validModel, QWEN_BASE } from "@/lib/ai/keyProviders"

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null
}

function joinTextParts(parts: unknown): string {
  if (!Array.isArray(parts)) return ""
  const texts: string[] = []
  for (const p of parts) {
    if (isRecord(p) && typeof p.text === "string") {
      texts.push(p.text)
    }
  }
  return texts.join("")
}

export function chatText(company: CompanyId, data: unknown): string | null {
  if (!isRecord(data)) return null

  let text = ""

  if (company === "openai" || company === "openrouter" || company === "deepseek" || company === "qwen") {
    const choices = data.choices
    if (Array.isArray(choices) && choices.length > 0) {
      const first = choices[0]
      if (isRecord(first)) {
        const message = first.message
        if (isRecord(message)) {
          const content = message.content
          if (typeof content === "string") {
            text = content
          } else if (Array.isArray(content)) {
            text = joinTextParts(content)
          }
        }
      }
    }
  } else if (company === "anthropic") {
    const content = data.content
    if (Array.isArray(content)) {
      const texts: string[] = []
      for (const block of content) {
        if (isRecord(block) && block.type === "text" && typeof block.text === "string") {
          texts.push(block.text)
        }
      }
      text = texts.join("")
    }
  } else if (company === "gemini") {
    const candidates = data.candidates
    if (Array.isArray(candidates) && candidates.length > 0) {
      const first = candidates[0]
      if (isRecord(first)) {
        const content = first.content
        if (isRecord(content)) {
          const parts = content.parts
          if (Array.isArray(parts)) {
            const texts: string[] = []
            for (const part of parts) {
              if (isRecord(part) && part.thought !== true && typeof part.text === "string") {
                texts.push(part.text)
              }
            }
            text = texts.join("")
          }
        }
      }
    }
  }

  const trimmed = text.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function chatCutOff(company: CompanyId, data: unknown): boolean {
  if (!isRecord(data)) return false

  if (company === "openai" || company === "openrouter" || company === "deepseek" || company === "qwen") {
    const choices = data.choices
    if (Array.isArray(choices) && choices.length > 0) {
      const first = choices[0]
      if (isRecord(first) && first.finish_reason === "length") return true
    }
  } else if (company === "anthropic") {
    if (data.stop_reason === "max_tokens") return true
  } else if (company === "gemini") {
    const candidates = data.candidates
    if (Array.isArray(candidates) && candidates.length > 0) {
      const first = candidates[0]
      if (isRecord(first) && first.finishReason === "MAX_TOKENS") return true
    }
  }

  return false
}

export function modelsRequest(company: CompanyId, key: string): WireRequest {
  const headers = authHeaders(company, key)
  let url = ""
  switch (company) {
    case "openai": url = "https://api.openai.com/v1/models"; break
    case "anthropic": url = "https://api.anthropic.com/v1/models?limit=100"; break
    case "gemini": url = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200"; break
    case "openrouter": url = "https://openrouter.ai/api/v1/models"; break
    case "deepseek": url = "https://api.deepseek.com/models"; break
    case "qwen": url = `${QWEN_BASE}/models`; break
  }
  return { url, method: "GET", headers }
}

export function modelNames(company: CompanyId, data: unknown): string[] {
  const names: string[] = []
  const seen = new Set<string>()
  const list = isRecord(data) && Array.isArray(data.data) ? data.data : []

  const add = (name: unknown) => {
    if (typeof name === "string" && validModel(company, name) && !seen.has(name)) {
      seen.add(name)
      names.push(name)
    }
  }

  if (company === "openai") {
    if (Array.isArray(list)) {
      for (const item of list) {
        if (isRecord(item) && typeof item.id === "string") {
          const id = item.id
          if (id.startsWith("gpt-") || /^o[0-9]/.test(id)) {
            const lower = id.toLowerCase()
            if (!lower.includes("audio") && !lower.includes("realtime") && !lower.includes("tts") &&
                !lower.includes("transcribe") && !lower.includes("image") && !lower.includes("embedding") &&
                !lower.includes("instruct") && !lower.includes("search") && !lower.includes("moderation")) {
              add(id)
            }
          }
        }
      }
    }
  } else if (company === "anthropic" || company === "openrouter" || company === "deepseek" || company === "qwen") {
    if (Array.isArray(list)) {
      for (const item of list) {
        if (isRecord(item) && typeof item.id === "string") {
          add(item.id)
        }
      }
    }
  } else if (company === "gemini") {
    if (isRecord(data) && Array.isArray(data.models)) {
      for (const item of data.models) {
        if (isRecord(item)) {
          const methods = item.supportedGenerationMethods
          if (Array.isArray(methods) && methods.includes("generateContent")) {
            const name = item.name
            if (typeof name === "string" && name.startsWith("models/")) {
              const id = name.slice(7)
              if (id.startsWith("gemini")) {
                const lower = id.toLowerCase()
                if (!lower.includes("embedding") && !lower.includes("tts") && !lower.includes("image") &&
                    !lower.includes("audio") && !lower.includes("live")) {
                  add(id)
                }
              }
            }
          }
        }
      }
    }
  }

  return names
}

export function pickModel(company: CompanyId, models: string[]): string {
  if (models.length === 0) return ""

  if (company === "openai") {
    const minis = models.filter((m) => /^gpt-[0-9.]+-mini$/.test(m))
    if (minis.length > 0) {
      return minis.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0]
    }
    const gpts = models.filter((m) => /^gpt-[0-9.]+$/.test(m))
    if (gpts.length > 0) {
      return gpts.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0]
    }
    return models[0]
  }

  if (company === "gemini") {
    const flashes = models.filter((m) => /^gemini-[0-9.]+-flash$/.test(m))
    if (flashes.length > 0) {
      return flashes.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0]
    }
    return models[0]
  }

  if (company === "anthropic") {
    const sonnet = models.find((m) => m.includes("sonnet"))
    return sonnet ?? models[0]
  }

  if (company === "deepseek") {
    return models.includes("deepseek-flash") ? "deepseek-flash" : models[0]
  }

  if (company === "openrouter") {
    return models.includes("openrouter/auto") ? "openrouter/auto" : models[0]
  }

  if (company === "qwen") {
    const plus = models.filter((m) => /^qwen[0-9.]+-plus$/.test(m))
    if (plus.length > 0) {
      return plus.sort((a, b) => {
        const va = parseFloat(a.slice(4, -5))
        const vb = parseFloat(b.slice(4, -5))
        return vb - va
      })[0]
    }
    if (models.includes("qwen-plus")) return "qwen-plus"
    const qwen = models.find((m) => m.startsWith("qwen"))
    if (qwen) return qwen
    return models[0]
  }

  return models[0]
}

export function suggestedModel(company: CompanyId): string {
  switch (company) {
    case "anthropic": return "claude-sonnet-5-5"
    case "deepseek": return "deepseek-flash"
    case "openrouter": return "openrouter/auto"
    case "qwen": return "qwen3.7-plus"
    case "openai": return ""
    case "gemini": return ""
  }
}
