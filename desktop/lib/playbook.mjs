import { viewerAsksNote } from "./viewerAsks.mjs";

export const DEFAULT_VALUES = {
  hookWordsMax: 8,
  extraBanned: [],
  brandSpelling: "",
  wrongSpellings: [],
  neverOpenOn: [],
};
export const MAX_PROSE = 6000;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function copyDefaults() {
  return {
    hookWordsMax: DEFAULT_VALUES.hookWordsMax,
    extraBanned: [...DEFAULT_VALUES.extraBanned],
    brandSpelling: DEFAULT_VALUES.brandSpelling,
    wrongSpellings: [...DEFAULT_VALUES.wrongSpellings],
    neverOpenOn: [...DEFAULT_VALUES.neverOpenOn],
  };
}

export function pointerFrom(text) {
  try {
    const obj = JSON.parse(text);
    if (obj && typeof obj === "object" && typeof obj.file === "string") {
      const trimmed = obj.file.trim();
      return trimmed || null;
    }
    return null;
  } catch {
    return null;
  }
}

function findSections(text) {
  const lines = text.split("\n");
  const sections = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].startsWith("## ")) {
      const heading = lines[i];
      const id = heading.slice(3).split(".")[0].trim();
      const body = [heading];
      i++;
      while (i < lines.length && !lines[i].startsWith("## ") && lines[i] !== "<!-- app-values:start -->") {
        body.push(lines[i]);
        i++;
      }
      let end = body.length - 1;
      while (end >= 0 && body[end].trim() === "") end--;
      sections.push({ id, text: body.slice(0, end + 1).join("\n") });
    } else {
      i++;
    }
  }
  return sections;
}

function parseList(value, key, problems) {
  const items = value.split(";").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const kept = [];
  let dropped = false;
  for (const item of items) {
    if (kept.length >= 40 || item.length > 80) {
      dropped = true;
    } else {
      kept.push(item);
    }
  }
  if (dropped) problems.push(`Ignored items over the limit in ${key}.`);
  return kept;
}

export function parsePlaybook(text) {
  if (typeof text !== "string" || text.trim() === "") {
    return { status: "empty", values: copyDefaults(), prose: "", stamp: "", problems: ["The playbook is empty."], privateNames: [] };
  }

  const values = copyDefaults();
  const problems = [];
  let stamp = "";
  let hasBlock = false;
  let privateNames = [];

  const startMarker = "<!-- app-values:start -->";
  const endMarker = "<!-- app-values:end -->";
  const startIdx = text.indexOf(startMarker);
  const endIdx = text.indexOf(endMarker);

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    hasBlock = true;
    const block = text.slice(startIdx + startMarker.length, endIdx);
    const lines = block.split("\n");
    for (const line of lines) {
      if (!line.startsWith("|")) continue;
      const cells = line.split("|").map((c) => c.trim());
      if (cells[1] === "key") continue;
      if (cells[1] && /^[-:]+$/.test(cells[1])) continue;
      const key = cells[1];
      const value = cells[2];
      if (!key || !value) continue;
      const lk = key.toLowerCase();
      if (lk === "hook_words_max") {
        const n = Number(value);
        if (Number.isInteger(n) && n >= 3 && n <= 12) {
          values.hookWordsMax = n;
        } else {
          problems.push(`hook_words_max must be a whole number from 3 to 12; using ${DEFAULT_VALUES.hookWordsMax}.`);
        }
      } else if (lk === "extra_banned_words") {
        values.extraBanned = parseList(value, "extra_banned_words", problems);
      } else if (lk === "wrong_spellings") {
        values.wrongSpellings = parseList(value, "wrong_spellings", problems);
      } else if (lk === "never_open_on") {
        values.neverOpenOn = parseList(value, "never_open_on", problems);
      } else if (lk === "brand_spelling") {
        const trimmed = value.trim();
        if (trimmed.length <= 60) {
          values.brandSpelling = trimmed;
        } else {
          problems.push("Ignored brand_spelling: over 60 characters.");
        }
      } else if (lk === "playbook_date") {
        const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (m) {
          const mon = Number(m[2]);
          const day = Number(m[3]);
          if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
            stamp = `${MONTHS[mon - 1]} ${day}`;
          } else {
            problems.push("playbook_date should look like 2026-12-17.");
          }
        } else {
          problems.push("playbook_date should look like 2026-12-17.");
        }
      } else if (lk === "ai_sections") {
        // handled below
      } else if (lk === "private_names") {
        privateNames = parseList(value, "private_names", problems);
      } else {
        problems.push(`Ignored unknown key: ${key}.`);
      }
    }
  } else {
    problems.push("The playbook has no values block, so the built-in values are used.");
  }

  let prose = "";
  if (hasBlock) {
    const block = text.slice(startIdx + startMarker.length, endIdx);
    const lines = block.split("\n");
    let aiIds = [];
    for (const line of lines) {
      if (!line.startsWith("|")) continue;
      const cells = line.split("|").map((c) => c.trim());
      if (cells[1] === "key") continue;
      if (cells[1] && /^[-:]+$/.test(cells[1])) continue;
      if (cells[1] && cells[1].toLowerCase() === "ai_sections") {
        aiIds = cells[2].split(";").map((s) => s.trim()).filter(Boolean);
        break;
      }
    }
    if (aiIds.length > 0) {
      const sections = findSections(text);
      const chosen = [];
      const missing = [];
      for (const id of aiIds) {
        const sec = sections.find((s) => s.id === id);
        if (sec) chosen.push(sec);
        else missing.push(id);
      }
      for (const id of missing) {
        problems.push(`No section ${id} in the playbook.`);
      }
      const parts = [];
      let leftOut = [];
      for (let i = 0; i < chosen.length; i++) {
        const candidate = parts.length === 0 ? chosen[i].text : parts.join("\n\n") + "\n\n" + chosen[i].text;
        if (candidate.length > MAX_PROSE) {
          leftOut = chosen.slice(i).map((s) => s.id);
          break;
        }
        parts.push(chosen[i].text);
      }
      if (leftOut.length > 0) {
        problems.push(`Left out for length: ${leftOut.join(", ")}.`);
      }
      prose = parts.join("\n\n");
    }
  }

  const status = hasBlock && problems.length === 0 ? "loaded" : "partial";
  return { status, values, prose, stamp, problems, privateNames };
}

export function playbookNote(state) {
  if (!state || state.source !== "playbook") return "";
  const values = state.values || {};
  let prose = typeof state.prose === "string" ? state.prose : "";
  const stamp = typeof state.stamp === "string" ? state.stamp : "";
  const privateNames = Array.isArray(state.privateNames) ? state.privateNames : [];
  for (const name of privateNames) {
    if (typeof name !== "string" || name === "") continue;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    prose = prose.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "the owner");
  }
  const hookWordsMax = typeof values.hookWordsMax === "number" ? values.hookWordsMax : DEFAULT_VALUES.hookWordsMax;
  const neverOpenOn = Array.isArray(values.neverOpenOn) ? values.neverOpenOn : [];
  const extraBanned = Array.isArray(values.extraBanned) ? values.extraBanned : [];
  const wrongSpellings = Array.isArray(values.wrongSpellings) ? values.wrongSpellings : [];
  const brandSpelling = typeof values.brandSpelling === "string" ? values.brandSpelling : "";

  const differs =
    hookWordsMax !== DEFAULT_VALUES.hookWordsMax ||
    neverOpenOn.length > 0 ||
    extraBanned.length > 0 ||
    wrongSpellings.length > 0 ||
    brandSpelling !== "";

  if (prose === "" && !differs) return "";

  const lines = [];
  lines.push(
    `THE STORE'S PLAYBOOK${stamp ? ` of ${stamp}` : ""}. The store owner wrote this page; where it differs from the general rules above, the page wins.`
  );
  if (prose !== "") lines.push(prose);
  lines.push(`On-screen words: at most ${hookWordsMax} words per line.`);
  if (neverOpenOn.length) lines.push(`Never start the opening sentence with: ${neverOpenOn.join("; ")}.`);
  if (brandSpelling) lines.push(`Always spell the store's name "${brandSpelling}".`);

  return "\n\n" + lines.join("\n") + viewerAsksNote(state.viewerAsks);
}
