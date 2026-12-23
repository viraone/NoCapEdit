import { validModel } from "@/lib/ai/keyProviders";

export interface OrModel {
  id: string;
  name: string;
  maker: string;
  pictures: boolean;
  free: boolean;
  priceIn: number | null;
  priceOut: number | null;
  context: number | null;
}

export interface PickerGroups {
  recent: OrModel[];
  popular: OrModel[];
  rest: OrModel[];
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function makerFromId(id: string): string {
  const slash = id.indexOf("/");
  if (slash < 0) return "";
  const raw = id.slice(0, slash);
  if (raw.length === 0) return "";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function nameFromId(id: string): string {
  const slash = id.indexOf("/");
  if (slash < 0) return id;
  return id.slice(slash + 1);
}

function parsePrice(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  const scaled = n * 1_000_000;
  return Math.round(scaled * 1e4) / 1e4;
}

function parseItem(item: Record<string, unknown>): OrModel | null {
  const id = item.id;
  if (!validModel("openrouter", id)) return null;

  const architecture = isRecord(item.architecture) ? item.architecture : null;
  const outputModalities = architecture ? architecture.output_modalities : undefined;
  if (Array.isArray(outputModalities) && !outputModalities.includes("text")) {
    return null;
  }

  let name: string;
  let maker: string;
  const rawName = item.name;
  if (typeof rawName === "string" && rawName.length > 0) {
    const sep = rawName.indexOf(": ");
    if (sep >= 0) {
      maker = rawName.slice(0, sep).trim();
      name = rawName.slice(sep + 2).trim();
    } else {
      name = rawName.trim();
      maker = makerFromId(id);
    }
  } else {
    name = nameFromId(id);
    maker = makerFromId(id);
  }
  if (name.length > 80) name = name.slice(0, 80);

  const inputModalities = architecture ? architecture.input_modalities : undefined;
  const pictures = Array.isArray(inputModalities) && inputModalities.includes("image");

  const pricing = isRecord(item.pricing) ? item.pricing : null;
  const priceIn = pricing ? parsePrice(pricing.prompt) : null;
  const priceOut = pricing ? parsePrice(pricing.completion) : null;
  const free = priceIn === 0 && priceOut === 0;

  const rawContext = item.context_length;
  const context =
    typeof rawContext === "number" && Number.isFinite(rawContext) && rawContext > 0
      ? rawContext
      : null;

  return {
    id,
    name,
    maker,
    pictures,
    free,
    priceIn,
    priceOut,
    context,
  };
}

export function parseOrModels(data: unknown): OrModel[] {
  if (!isRecord(data)) return [];
  const list = data.data;
  if (!Array.isArray(list)) return [];
  const out: OrModel[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!isRecord(item)) continue;
    const model = parseItem(item);
    if (model === null) continue;
    if (seen.has(model.id)) continue;
    seen.add(model.id);
    out.push(model);
  }
  return out;
}

export function idsFrom(data: unknown): string[] {
  if (!isRecord(data)) return [];
  const list = data.data;
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!isRecord(item)) continue;
    const id = item.id;
    if (!validModel("openrouter", id)) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function fmt(n: number): string {
  if (n >= 0.01 || n === 0) return n.toFixed(2);
  return n.toFixed(4);
}

export function priceLabel(m: OrModel): string {
  if (m.free) return "Free";
  if (m.priceIn === null || m.priceOut === null) return "Price varies";
  return `$${fmt(m.priceIn)} in · $${fmt(m.priceOut)} out per 1M tokens`;
}

export function searchModels(models: OrModel[], query: string): OrModel[] {
  const q = query.trim().toLowerCase();
  if (q === "") return models;
  const words = q.split(/\s+/).filter((w) => w.length > 0);
  if (words.length === 0) return models;
  return models.filter((m) => {
    const hay = `${m.name} ${m.maker} ${m.id}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export function groupModels(
  models: OrModel[],
  recents: string[],
  popular: string[]
): PickerGroups {
  const byId = new Map<string, OrModel>();
  for (const m of models) {
    if (!byId.has(m.id)) byId.set(m.id, m);
  }

  const recent: OrModel[] = [];
  const used = new Set<string>();
  for (const id of recents) {
    if (recent.length >= 5) break;
    if (used.has(id)) continue;
    const m = byId.get(id);
    if (!m) continue;
    recent.push(m);
    used.add(id);
  }

  const popularGroup: OrModel[] = [];
  const auto = byId.get("openrouter/auto");
  if (auto && !used.has("openrouter/auto")) {
    popularGroup.push(auto);
    used.add("openrouter/auto");
  }
  for (const id of popular) {
    if (popularGroup.length >= 12) break;
    if (used.has(id)) continue;
    const m = byId.get(id);
    if (!m) continue;
    popularGroup.push(m);
    used.add(id);
  }

  const rest: OrModel[] = [];
  for (const m of models) {
    if (used.has(m.id)) continue;
    rest.push(m);
  }

  return { recent, popular: popularGroup, rest };
}
