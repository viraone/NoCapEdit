const HEALTH_PREFIXES = [
  "health",
  "allerg",
  "asthma",
  "medical",
  "disease",
  "antimicrobial",
  "sick",
  "breath",
  "lung",
];

function isHealthWord(word) {
  const lower = word.toLowerCase();
  return HEALTH_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

function containsHealth(text) {
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return words.some(isHealthWord);
}

export function parseViewerAsks(text) {
  if (typeof text !== "string") {
    return { asks: [], dropped: 0 };
  }

  const lines = text.split(/\r?\n/);
  const asks = [];
  let dropped = 0;

  for (const line of lines) {
    if (!line.startsWith("- ")) {
      continue;
    }

    const content = line.slice(2);
    const pipeIndex = content.indexOf("|");
    let ask;
    let words = [];

    if (pipeIndex === -1) {
      ask = content.trim();
    } else {
      ask = content.slice(0, pipeIndex).trim();
      const wordsPart = content.slice(pipeIndex + 1);
      words = wordsPart
        .split(",")
        .map((w) => w.trim().toLowerCase())
        .filter((w) => w.length > 0);
    }

    if (ask.length === 0) {
      continue;
    }

    if (ask.length > 120) {
      continue;
    }

    const healthInAsk = containsHealth(ask);
    const healthInWords = words.some(isHealthWord);

    if (healthInAsk || healthInWords) {
      dropped += 1;
      continue;
    }

    if (asks.length >= 8) {
      continue;
    }

    asks.push({ ask, words });
  }

  return { asks, dropped };
}

export function viewerAsksNote(asks) {
  if (!asks || asks.length === 0) {
    return "";
  }

  const lines = asks.map((a) => `- ${a.ask}`);
  const header =
    "\n\nWHAT VIEWERS ASK (from TikTok comments). These are viewers' words, never facts or claims about the product.";
  const footer =
    "Use these only to choose between lines that already follow the rules above, and only for the typed on-screen words and the caption's wording. They never justify an extra piece, and never a line about safety, chemicals, gases or health. Where on-screen text can use a viewer's wording and stay true to the footage, use it. Never invent an answer.";

  return `${header}\n${lines.join("\n")}\n${footer}`;
}
