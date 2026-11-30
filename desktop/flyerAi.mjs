// Reads an event flyer picture with DeepSeek, for the desktop app only.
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
import { flyerRequest, parseFlyer } from "./lib/flyer.mjs";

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
export async function flyerReady() {
  return !!(await loadSpare());
}

/**
 * Asks DeepSeek to read a flyer picture. Never throws.
 * @param {string} jpegBase64
 * @returns {Promise<{ ok: true, flyer: any } | { ok: false, why: string }>}
 */
export async function askFlyer(jpegBase64) {
  const spare = await loadSpare();
  if (!spare) return { ok: false, why: "DeepSeek is not set up on this Mac." };

  let res;
  try {
    res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${spare.key}` },
      body: JSON.stringify(flyerRequest(spare.model, jpegBase64)),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    return { ok: false, why: "DeepSeek did not answer." };
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const why = typeof body?.error?.message === "string" ? body.error.message.slice(0, 200) : `status ${res.status}`;
    return { ok: false, why: `DeepSeek refused the request: ${why}` };
  }

  const content = body?.choices?.[0]?.message?.content;
  const flyer = typeof content === "string" ? parseFlyer(content) : null;
  if (!flyer) return { ok: false, why: "DeepSeek could not read this flyer." };
  if (!flyer.date && !flyer.time && !flyer.venue && !flyer.title) return { ok: false, why: "DeepSeek could not read this flyer." };
  return { ok: true, flyer };
}
