import { sendWire, type Fetcher } from "@/lib/ai/keyCalls"
import { authHeaders, type WireRequest } from "@/lib/ai/keyProviders"
import { parseOrModels, idsFrom, type OrModel } from "@/lib/ai/openRouterModels"
import { creditFrom, type OrCredit } from "@/lib/ai/openRouterAccount"

const USER_MODELS = "https://openrouter.ai/api/v1/models/user"
const ALL_MODELS = "https://openrouter.ai/api/v1/models"
const POPULAR = "https://openrouter.ai/api/v1/models?sort=most-popular&limit=40"
const CREDITS = "https://openrouter.ai/api/v1/credits"
const KEY_INFO = "https://openrouter.ai/api/v1/key"

export type OrList =
  | { ok: true; models: OrModel[]; popular: string[]; mine: boolean }
  | { ok: false; why: string }

function getWire(url: string, headers: Record<string, string>): WireRequest {
  return { url, method: "GET", headers }
}

export async function listOpenRouterModels(key: string, fetcher?: Fetcher): Promise<OrList> {
  const popularPromise = sendWire("openrouter", key, getWire(POPULAR, {}), 15000, fetcher)
    .then((data) => idsFrom(data))
    .catch(() => [])

  let headers: Record<string, string>
  try {
    headers = authHeaders("openrouter", key)
  } catch (err) {
    return { ok: false, why: (err as Error).message }
  }

  const popular = await popularPromise

  try {
    const data = await sendWire("openrouter", key, getWire(USER_MODELS, headers), 20000, fetcher)
    const models = parseOrModels(data)
    if (models.length > 0) {
      return { ok: true, models, popular, mine: true }
    }
  } catch (err) {
    const msg = (err as Error).message
    if (msg.includes("did not accept the key")) {
      return { ok: false, why: msg }
    }
  }

  try {
    const data = await sendWire("openrouter", key, getWire(ALL_MODELS, headers), 20000, fetcher)
    const models = parseOrModels(data)
    if (models.length === 0) {
      return { ok: false, why: "OpenRouter listed no models for this key." }
    }
    return { ok: true, models, popular, mine: false }
  } catch (err) {
    return { ok: false, why: (err as Error).message }
  }
}

export async function openRouterCredit(key: string, fetcher?: Fetcher): Promise<OrCredit | null> {
  let headers: Record<string, string>
  try {
    headers = authHeaders("openrouter", key)
  } catch {
    return null
  }

  const creditsPromise = sendWire("openrouter", key, getWire(CREDITS, headers), 15000, fetcher).catch(() => null)
  const keyPromise = sendWire("openrouter", key, getWire(KEY_INFO, headers), 15000, fetcher).catch(() => null)

  const creditsReply = await creditsPromise
  const keyReply = await keyPromise

  return creditFrom(creditsReply, keyReply)
}

