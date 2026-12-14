// Reads a show flyer picture with DeepSeek, for the desktop app only.
//
// A local config file, outside the project, says which file holds the key and which model to ask:
//   ~/.config/nocap-edit/deepseek.json
//   { "apiKeyFile": "~/path/to/key-or-env-file", "model": "deepseek-flash" }
// Without that file, or with no key in the key file, the button does not appear. The key is read here
// and never reaches the page, and never appears in a message or a log.
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { keyFromFile, parseDeepseekConfig } from "./lib/deepseek.mjs";
import { rickshawRequest, parseRickshaw } from "./lib/rickshawFlyer.mjs";

const DEEPSEEK_CONFIG_FILE = process.env.NOCAP_DEEPSEEK_CONFIG ?? path.join(os.homedir(), ".config", "nocap-edit", "deepseek.json");

/** The DeepSeek config and key, when both are there. */
async function loadSpare() {
  try {
    const config = parseDeepseekConfig(await fsp.readFile(DEEPSEEK_CONFIG_FILE, "utf8"), os.homedir());
    if (!config) return null;
    const key = keyFromFile(await fsp.readFile(config.apiKeyFile, "utf8"));
    return key ? { key, model: config.model } : null;
  } catch {
    return null;
  }
}

/** True when DeepSeek is set up and has a key. */
export async function rickshawReady() {
  return !!(await loadSpare());
}

/**
 * Asks DeepSeek to read a show flyer picture. Never throws.
 * @param {string} jpegBase64
 * @returns {Promise<{ ok: true, comics: any, date: any } | { ok: false, reason: string }>}
 */
export async function askRickshaw(jpegBase64) {
  const spare = await loadSpare();
  if (!spare) return { ok: false, reason: "DeepSeek is not set up on this Mac." };

  let res;
  try {
    res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${spare.key}` },
      body: JSON.stringify(rickshawRequest(spare.model, jpegBase64)),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    return { ok: false, reason: "DeepSeek did not answer." };
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const reason = typeof body?.error?.message === "string" ? body.error.message.slice(0, 200) : `status ${res.status}`;
    return { ok: false, reason: `DeepSeek refused the request: ${reason}` };
  }

  const content = body?.choices?.[0]?.message?.content;
  const parsed = typeof content === "string" ? parseRickshaw(content) : null;
  if (!parsed) return { ok: false, reason: "DeepSeek could not read this flyer." };
  return { ok: true, comics: parsed.comics, date: parsed.date };
}

