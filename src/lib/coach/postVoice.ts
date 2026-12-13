export type Voice = { speaker: "me" | "review" | null; name: string; got: "nothing" | "product" | "money"; brand: string };
export const EMPTY_VOICE: Voice = { speaker: null, name: "", got: "nothing", brand: "" };
type Store = Pick<Storage, "getItem" | "setItem">;

const VOICE_KEY = "nocap.postVoice";
const BRAND_KEY = "nocap.postBrand";

type VoiceEntry = { speaker: "me" | "review" | null; name: string; got: "nothing" | "product" | "money" };
type VoiceMap = { [projectId: string]: VoiceEntry };

function getStore(storage?: Store): Store | undefined {
  if (storage) return storage;
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function normalizeSpeaker(value: unknown): "me" | "review" | null {
  return value === "me" || value === "review" ? value : null;
}

function normalizeGot(value: unknown): "nothing" | "product" | "money" {
  return value === "product" || value === "money" ? value : "nothing";
}

function normalizeName(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function readVoiceMap(store: Store | undefined): VoiceMap {
  if (!store) return {};
  let raw: string | null = null;
  try {
    raw = store.getItem(VOICE_KEY);
  } catch {
    return {};
  }
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as VoiceMap;
    }
    return {};
  } catch {
    return {};
  }
}

function readBrand(store: Store | undefined): string {
  if (!store) return "";
  try {
    const raw = store.getItem(BRAND_KEY);
    return typeof raw === "string" ? raw : "";
  } catch {
    return "";
  }
}

export function loadVoice(projectId: string, storage?: Store): Voice {
  const store = getStore(storage);
  const map = readVoiceMap(store);
  const entry = map[projectId];
  const brand = readBrand(store);
  if (!entry || typeof entry !== "object") {
    return { ...EMPTY_VOICE, brand };
  }
  return {
    speaker: normalizeSpeaker(entry.speaker),
    name: normalizeName(entry.name),
    got: normalizeGot(entry.got),
    brand,
  };
}

export function saveVoice(projectId: string, voice: Voice, storage?: Store): void {
  const store = getStore(storage);
  if (!store) return;
  const map = readVoiceMap(store);
  map[projectId] = { speaker: voice.speaker, name: voice.name, got: voice.got };
  try {
    store.setItem(VOICE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
  try {
    store.setItem(BRAND_KEY, voice.brand);
  } catch {
    // ignore
  }
}

export function creditLine(voice: Voice): string {
  if (voice.speaker !== "review") return "";
  const parts: string[] = [];
  const trimmed = voice.name.trim();
  if (trimmed) {
    const cleaned = trimmed.startsWith("@") ? trimmed.slice(1) : trimmed;
    parts.push(`Review: ${cleaned}`);
  }
  if (voice.got === "product") parts.push("Gifted product");
  if (voice.got === "money") parts.push("Paid review");
  return parts.join(" · ");
}

export function withCredit(caption: string, voice: Voice): string {
  const line = creditLine(voice);
  if (!line) return caption;
  if (caption.trim() === "") return caption;
  if (caption.toLowerCase().includes(line.toLowerCase())) return caption;
  return `${caption.trimEnd()}\n${line}`;
}

export function voiceKey(voice: Voice): string {
  return `${voice.speaker ?? ""}|${voice.brand}`;
}
