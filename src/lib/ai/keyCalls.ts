import { CompanyId, WireRequest, AiAsk, chatRequest, companyById } from "@/lib/ai/keyProviders"
import { chatText, chatCutOff, modelsRequest, modelNames } from "@/lib/ai/keyReplies"

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>

export function scrub(text: string, key: string): string {
  if (!key) return text
  const trimmed = key.trim()
  let out = text
  if (trimmed && trimmed !== key) out = out.split(trimmed).join("[key]")
  return out.split(key).join("[key]")
}

function nameOf(company: CompanyId): string {
  return companyById(company)?.name ?? company
}

function detail(err: unknown, key: string): string {
  if (typeof err !== "object" || err === null) return ""
  const rec = err as Record<string, unknown>
  let raw = ""
  const e = rec.error
  if (typeof e === "string") raw = e
  else if (typeof e === "object" && e !== null && typeof (e as Record<string, unknown>).message === "string") raw = (e as Record<string, unknown>).message as string
  if (!raw && typeof rec.message === "string") raw = rec.message
  if (!raw) return ""
  const clean = scrub(raw, key).replace(/\r?\n/g, " ")
  return " It said: " + (clean.length > 200 ? clean.slice(0, 200) : clean)
}

export async function sendWire(company: CompanyId, key: string, wire: WireRequest, timeoutMs: number, fetcher?: Fetcher): Promise<unknown> {
  const doFetch: Fetcher = fetcher ?? ((u, i) => fetch(u, i))
  const name = nameOf(company)
  const init: RequestInit = {
    method: wire.method,
    headers: wire.headers,
    body: wire.body,
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  }
  let res: Response
  try {
    res = await doFetch(wire.url, init)
  } catch (err) {
    const en = (err as { name?: string })?.name
    if (en === "TimeoutError" || en === "AbortError") throw new Error(`${name} took too long to answer.`)
    const hint = company === "openai" ? " A wrong key can look like this too: OpenAI hides the reason from websites." : ""
    throw new Error(`${name} could not be reached. Check your connection.${hint}`)
  }
  let data: unknown = null
  let parsed = false
  try {
    data = await res.json()
    parsed = true
  } catch {
    parsed = false
  }
  if (res.ok) {
    if (!parsed) throw new Error(`${name}'s answer could not be read.`)
    return data
  }
  let msg = ""
  if (res.status === 401 || res.status === 403) msg = `${name} did not accept the key.`
  else if (res.status === 402) msg = `The ${name} account is out of credit.`
  else if (res.status === 404) msg = `${name} does not know that model.`
  else if (res.status === 429) msg = `${name} says too many requests, or the account is out of credit.`
  else msg = `${name} answered with an error (${res.status}).`
  if (parsed) msg += detail(data, key)
  throw new Error(scrub(msg, key))
}

export async function askCompany(who: { company: CompanyId; key: string; model: string }, ask: AiAsk, timeoutMs: number, fetcher?: Fetcher): Promise<string> {
  const wire = chatRequest(who.company, who.key, who.model, ask)
  const data = await sendWire(who.company, who.key, wire, timeoutMs, fetcher)
  const text = chatText(who.company, data)
  if (text === null) {
    const name = nameOf(who.company)
    if (chatCutOff(who.company, data)) throw new Error(`${name} ran out of room before answering. Try another model.`)
    throw new Error(`${name} sent an empty answer.`)
  }
  return text
}

export async function listModels(company: CompanyId, key: string, fetcher?: Fetcher): Promise<{ ok: true; models: string[] } | { ok: false; why: string }> {
  try {
    const wire = modelsRequest(company, key)
    const data = await sendWire(company, key, wire, 20000, fetcher)
    const models = modelNames(company, data)
    if (models.length === 0) return { ok: false, why: `${nameOf(company)} listed no models for this key.` }
    return { ok: true, models }
  } catch (err) {
    return { ok: false, why: (err as Error).message }
  }
}

export async function testKey(who: { company: CompanyId; key: string; model: string }, fetcher?: Fetcher): Promise<{ ok: true } | { ok: false; why: string }> {
  try {
    await askCompany(who, { messages: [{ role: "user", content: "Reply with the single word OK." }], temperature: 0, maxTokens: 16 }, 45000, fetcher)
    return { ok: true }
  } catch (err) {
    return { ok: false, why: (err as Error).message }
  }
}
