import { CompanyId, WireRequest, AiAsk, chatRequest, companyById } from "@/lib/ai/keyProviders"
import { chatText, chatCutOff, modelsRequest, modelNames } from "@/lib/ai/keyReplies"
import { recordProblem } from "@/lib/errors/problemLog"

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

type FailStatus = number | "timeout" | "no connection" | "unreadable answer" | "empty answer"
type AiFailure = Error & { status?: FailStatus }

function fail(company: CompanyId, model: string | undefined, status: FailStatus, startedAt: number, message: string): AiFailure {
  const seconds = Math.floor((Date.now() - startedAt) / 1000)
  recordProblem("AI request failed", message, { company: nameOf(company), model, status, seconds })
  return Object.assign(new Error(message), { status })
}

function extractModel(company: CompanyId, wire: WireRequest): string | undefined {
  if (company === "gemini") {
    const m = wire.url.match(/\/models\/([^:]+):generateContent/)
    return m ? m[1] : undefined
  }
  try {
    const body = JSON.parse(wire.body as string)
    if (typeof body === "object" && body !== null && typeof (body as Record<string, unknown>).model === "string") {
      return (body as Record<string, unknown>).model as string
    }
  } catch {
    // ignore
  }
  return undefined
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
  const startedAt = Date.now()
  const doFetch: Fetcher = fetcher ?? ((u, i) => fetch(u, i))
  const name = nameOf(company)
  const model = extractModel(company, wire)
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
    if (en === "TimeoutError" || en === "AbortError") throw fail(company, model, "timeout", startedAt, `${name} took too long to answer.`)
    const hint = company === "openai" ? " A wrong key can look like this too: OpenAI hides the reason from websites." : ""
    throw fail(company, model, "no connection", startedAt, `${name} could not be reached. Check your connection.${hint}`)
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
    if (!parsed) throw fail(company, model, "unreadable answer", startedAt, `${name}'s answer could not be read.`)
    return data
  }
  let msg = ""
  if (res.status === 401 || res.status === 403) msg = `${name} did not accept the key.`
  else if (res.status === 402) msg = `The ${name} account is out of credit.`
  else if (res.status === 404) msg = `${name} does not know that model.`
  else if (res.status === 429) msg = `${name} says too many requests, or the account is out of credit.`
  else msg = `${name} answered with an error (${res.status}).`
  if (parsed) msg += detail(data, key)
  throw fail(company, model, res.status, startedAt, scrub(msg, key))
}

export async function askCompany(who: { company: CompanyId; key: string; model: string }, ask: AiAsk, timeoutMs: number, fetcher?: Fetcher, options?: { backup?: boolean; pause?: (ms: number) => Promise<void> }): Promise<string> {
  const backup = options?.backup ?? true
  const pause = options?.pause ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))

  async function doAsk(model: string, tMs: number): Promise<string> {
    const wire = chatRequest(who.company, who.key, model, ask)
    const data = await sendWire(who.company, who.key, wire, tMs, fetcher)
    const text = chatText(who.company, data)
    if (text === null) {
      const name = nameOf(who.company)
      const startedAt = Date.now()
      if (chatCutOff(who.company, data)) throw fail(who.company, model, "empty answer", startedAt, `${name} ran out of room before answering. Try another model.`)
      throw fail(who.company, model, "empty answer", startedAt, `${name} sent an empty answer.`)
    }
    return text
  }

  try {
    return await doAsk(who.model, timeoutMs)
  } catch (err) {
    if (who.company !== "gemini" || !backup) throw err
    const status = (err as AiFailure).status
    const retryableFirst = status === 500 || status === 502 || status === 503 || status === 504
    const retryableLighter = status === 429 || status === "timeout"
    if (!retryableFirst && !retryableLighter) throw err

    let earlier = err as AiFailure
    if (retryableFirst) {
      await pause(2000)
      try {
        return await doAsk(who.model, timeoutMs)
      } catch (retryErr) {
        const rs = (retryErr as AiFailure).status
        const retryRetryable = rs === 500 || rs === 502 || rs === 503 || rs === 504 || rs === 429 || rs === "timeout"
        if (!retryRetryable) throw retryErr
        earlier = retryErr as AiFailure
      }
    }

    const listing = await listModels(who.company, who.key, fetcher)
    if (!listing.ok) throw earlier
    const candidates = listing.models
      .filter((m) => /^gemini-[0-9.]+-flash-lite$/.test(m) && m !== who.model)
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
    if (candidates.length === 0) throw earlier
    const lighter = candidates[0]
    const lighterTimeout = Math.min(timeoutMs, 60000)
    try {
      const text = await doAsk(lighter, lighterTimeout)
      recordProblem("AI used a lighter model", `${who.model} did not answer, so ${lighter} was used.`)
      return text
    } catch {
      throw new Error(`${earlier.message} The app also tried ${lighter}, which did not answer either.`)
    }
  }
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
    await askCompany(who, { messages: [{ role: "user", content: "Reply with the single word OK." }], temperature: 0, maxTokens: 16 }, 45000, fetcher, { backup: false })
    return { ok: true }
  } catch (err) {
    return { ok: false, why: (err as Error).message }
  }
}
