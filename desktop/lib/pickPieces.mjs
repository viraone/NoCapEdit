import { clauseLines, lineFlags } from "./cutPieces.mjs";
import { fitChosen } from "./fitPieces.mjs";

/**
 * @param {{ text: string, wholeStart?: boolean }} clause
 * @returns {boolean}
 */
function cannotOpen(clause) {
  if (clause.blocked === true) return true;
  const flags = lineFlags(clause.text);
  return flags.leansBack || flags.noStart || clause.wholeStart === false;
}

/**
 * Checks if a screen string is valid according to the rules.
 * @param {unknown} s
 * @returns {boolean}
 */
export function goodScreen(s) {
  if (typeof s !== "string") return false;
  const trimmed = s.trim();
  if (trimmed.length > 60) return false;
  const words = trimmed.split(/\s+/).filter((w) => w.length > 0);
  if (words.length < 3 || words.length > 8) return false;
  if (!trimmed.endsWith("?")) return false;
  const f = lineFlags(trimmed);
  if (f.claim || f.price || f.listRef) return false;
  if (!/\b(smell|smells|smelly|odou?rs?|stink|stinks|stinky|litter)\b/i.test(trimmed)) return false;
  if (/\b(purifier|purifiers|filter|filters|air\s+purifier)\b/i.test(trimmed)) return false;
  if (/purified\s+air/i.test(trimmed)) return false;
  return true;
}

const TRAILING_STOP_WORDS = new Set([
  "and", "but", "so", "or", "because", "the", "a", "an", "to", "of",
  "with", "for", "in", "on", "you", "we", "i", "it", "is", "if",
  "that", "this", "then", "your", "my", "when", "as", "at", "be"
]);

/**
 * The numbered lines exactly as piecesMessages prints them, with their marks.
 * @param {{ start: number, end: number, text: string }[]} lines   // ask.lines
 * @returns {{ n: number, start: number, end: number, text: string, allowed: boolean, canOpen: boolean }[]}
 */
export function markedClauses(lines, noOpen = [], extraBanned = []) {
  const clauses = clauseLines(lines, noOpen);
  return clauses.map((c, i) => {
    const flags = lineFlags(c.text, extraBanned);
    const allowed = !(flags.claim || flags.price || flags.listRef);
    const canOpen = allowed && !cannotOpen(c);
    let text = c.text;
    if (i === clauses.length - 1) {
      const trimmed = text.trim();
      const lastChar = trimmed.slice(-1);
      const endsWithPunct = /[.!?;:,]/.test(lastChar);
      const endsWithQuote = /["']/.test(lastChar);
      const endsWithPunctOrQuote = endsWithPunct || (endsWithQuote && /[.!?;:,]/.test(trimmed.slice(-2, -1)));
      
      if (!endsWithPunctOrQuote) {
        const words = trimmed.split(/\s+/).filter(w => w.length > 0);
        if (words.length >= 5) {
          const lastWord = words[words.length - 1].toLowerCase().replace(/[^a-z]/g, "");
          if (!TRAILING_STOP_WORDS.has(lastWord)) {
            text = text + ".";
          }
        }
      }
    }
    return { n: i + 1, start: c.start, end: c.end, text, allowed, canOpen };
  });
}

/**
 * Numbers of the lines that may open the cut and whose picture shows the product being handled or the problem.
 * @param {{ start: number, end: number, text: string }[]} lines   // ask.lines
 * @param {{ time: number, shows: string, tags: string[] }[] | undefined} scenes
 * @returns {number[]}
 */
export function openerNumbers(lines, scenes, noOpen = [], extraBanned = []) {
  if (!Array.isArray(scenes) || scenes.length === 0) return [];
  const marked = markedClauses(lines, noOpen, extraBanned);
  const result = [];
  for (const c of marked) {
    if (!c.canOpen || !c.allowed) continue;
    if (c.end - c.start > 10) continue;
    const scene = sceneFor(scenes, c.start, c.end);
    if (!scene) continue;
    const tags = scene.tags || [];
    if (tags.includes("product_in_use") || tags.includes("problem") || (tags.includes("product_still") && /litter\s*box/i.test(c.text))) {
      result.push(c.n);
      if (result.length >= 6) break;
    }
  }
  return result;
}

/**
 * @typedef {{ start: number, end: number, text: string, words?: { text: string, start: number, end: number }[] }} AskLine
 * @typedef {{ time: number, shows: string, tags: string[] }} Scene
 * @typedef {{ lines: AskLine[], min: number, max: number, about: string, approved?: { label: string, seconds: number, words: string }[], scenes?: Scene[] }} Ask
 * @typedef {{ role: string, content: string }} Message
 * @typedef {{ start: number, end: number, words: string, label?: string }} Piece
 * @typedef {{ id: string, label: string, state: string, note: string }} Check
 * @typedef {{ start: number, end: number, words: string, why: string, pieces: Piece[], checks: Check[], screenWords: string }} Picked
 */

/**
 * Finds the scene on screen for a line spoken from start to end.
 * @param {Scene[] | undefined | null} scenes
 * @param {number} start
 * @param {number} end
 * @returns {Scene | null}
 */
export function sceneFor(scenes, start, end) {
  if (!Array.isArray(scenes) || scenes.length === 0) return null;
  const middle = (start + end) / 2;
  let bestInside = null;
  let bestInsideDist = Infinity;
  let bestOutside = null;
  let bestOutsideDist = Infinity;

  for (const scene of scenes) {
    const dist = Math.abs(scene.time - middle);
    if (scene.time >= start && scene.time <= end) {
      if (dist < bestInsideDist) {
        bestInside = scene;
        bestInsideDist = dist;
      }
    } else {
      if (dist < bestOutsideDist) {
        bestOutside = scene;
        bestOutsideDist = dist;
      }
    }
  }

  if (bestInside) return bestInside;
  if (bestOutside && bestOutsideDist <= 8) return bestOutside;
  return null;
}

/**
 * Builds the system and user messages for asking an LLM to pick pieces.
 * @param {Ask} ask
 * @returns {Message[]}
 */
export function piecesMessages(ask) {
  const clauses = clauseLines(ask.lines, ask.noOpen);
  const hasScenes = Array.isArray(ask.scenes) && ask.scenes.length > 0;
  const userLines = [ask.about];
  clauses.forEach((c, i) => {
    const flags = lineFlags(c.text, ask.extraBanned ?? []);
    let mark = "";
    if (flags.claim || flags.price || flags.listRef) {
      mark = "[NOT ALLOWED] ";
    } else if (cannotOpen(c)) {
      mark = "[NO OPENER] ";
    }
    let lineText = `${i + 1}. [${c.start.toFixed(1)}-${c.end.toFixed(1)}] ${mark}${c.text}`;
    if (hasScenes) {
      const scene = sceneFor(ask.scenes, c.start, c.end);
      if (scene) {
        const tagsStr = scene.tags && scene.tags.length > 0 ? `; ${scene.tags.join(", ")}` : "";
        lineText += ` {on screen: ${scene.shows}${tagsStr}}`;
      }
    }
    userLines.push(lineText);
  });

  if (hasScenes) {
    const nums = openerNumbers(ask.lines, ask.scenes, ask.noOpen, ask.extraBanned ?? []);
    if (nums.length > 0) {
      userLines.push(`Lines that may open and show the product being handled or the problem: ${nums.join(", ")}. Open on one of them. Count the seconds: all pieces together must stay under ${ask.max} seconds, so use a single line for each later piece, and always keep a piece that tells the result.`);
    }
  }

  let system = `You cut one short TikTok about a cat or the litter box smell from a longer talking video. Choose 2 to 5 pieces. A piece is [first,last,"name"] line numbers (first may equal last), where name is one or two short plain words saying what that piece shows (for example Surprise, Proof, Noise test) and never a word like eradicate. Keep the original order. The FIRST piece is the intro; it must make sense to someone who has seen nothing else and be about the cat or the litter box smell. Its first line must itself name the subject (cat, litter box, smell, odor, purifier or Purrified Air). The best opening is one whole sentence that names the product and says it works, even if the speaker is only talking to the camera. Then the best moments where something happens or a result is told. End on the verdict or the result, never on a doubt or a downside such as noise. Total between ${ask.min} and ${ask.max} seconds. Keep each piece under 10 seconds. Never join lines so the speaker seems to say something they did not mean. Never use a [NOT ALLOWED] line. Never open on a [NO OPENER] line. The video is about the cat or the smell problem, not mainly about the product or a list of things to buy; the product may come in after. screen is the words shown on the video in the first second: one question of at most 8 words that names the smell problem (litter box, smell or odor) and not the product, with no claim and no price. `;

  if (hasScenes) {
    system += `Many lines end with {on screen: ...}: what the picture shows while that line is said, then its tags. Use the pictures to make the pieces a short story, still in time order. Open on a line whose picture shows the product being handled or working (tag product_in_use) or shows the problem (tag problem) whenever such a line may open; a line where the product only stands there or someone only talks is a weaker opening, except a sentence that names the product and says it works. Include a piece that says what the product is or does, best over a picture tagged filter. Include a piece that states the result. End on the verdict or the result, never on a doubt or a downside such as noise. Name each piece by its part of the story, exactly one of: "Opening", "Why", "Proof", "Ending"; use "Worry" only for a piece about a downside. `;
  }

  system += `Reply ONLY JSON {"pieces":[[first,last,"name"]],"screen":"...","why":"one short plain sentence"}.`;

  if (Array.isArray(ask.approved) && ask.approved.length > 0) {
    const validItems = [];
    for (const item of ask.approved) {
      if (validItems.length >= 8) break;
      if (!item || typeof item !== "object") continue;
      if (typeof item.words !== "string" || item.words.trim() === "") continue;
      if (typeof item.seconds !== "number" || !isFinite(item.seconds) || item.seconds <= 0) continue;
      validItems.push(item);
    }
    if (validItems.length > 0) {
      system += "\n\nEarlier cuts this creator listened to and approved are listed below. Prefer the same kinds of moment, a similar length for each piece, and endings like these. They only show their taste: never copy their words, and choose only from the numbered lines.";
      for (const item of validItems) {
        let label = typeof item.label === "string" ? item.label : "Section";
        label = label.replace(/[\n\r"]/g, " ").slice(0, 30);
        let words = item.words.replace(/[\n\r"]/g, " ").slice(0, 200);
        system += `\n- ${item.seconds.toFixed(1)}s ${label}: "${words}"`;
      }
    }
  }

  return [
    { role: "system", content: system },
    { role: "user", content: userLines.join("\n") },
  ];
}

/**
 * Parses the LLM reply into a picked result, or null if invalid.
 * @param {string} content
 * @param {Ask} ask
 * @returns {Picked | null}
 */
export function parsePiecesReply(content, ask) {
  let obj;
  try {
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) return null;
    obj = JSON.parse(match[0]);
  } catch {
    return null;
  }
  if (!obj || !Array.isArray(obj.pieces)) return null;

  const clauses = clauseLines(ask.lines, ask.noOpen);
  const flags = clauses.map((c) => lineFlags(c.text, ask.extraBanned ?? []));

  // With word times, a trimmed clause is shorter than the words the video still plays.
  const hasWords = ask.lines.length > 0 && ask.lines.every((l) => l.words && l.words.length > 0);
  const allWords = hasWords ? ask.lines.flatMap((l) => l.words) : [];
  const wordMiddle = (w) => (w.start + w.end) / 2;
  // "but" between the two halves of a sentence is kept on purpose, not trimmed away.
  const wordsBetween = (from, to, afterBut) =>
    allWords.some((w) => wordMiddle(w) > from && wordMiddle(w) < to && !(afterBut && /^but\W*$/i.test(w.text.trim())));

  // b. chosen = every clause number covered by the pairs, integers within 1..clauses.length, unique, ascending.
  let chosen = new Set();
  for (const pair of obj.pieces) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const first = Math.floor(pair[0]);
    const last = Math.floor(pair[1]);
    if (first < 1 || last > clauses.length || first > last) continue;
    for (let n = first; n <= last; n++) {
      chosen.add(n);
    }
  }
  chosen = Array.from(chosen).sort((a, b) => a - b);

  // c. remove clauses flagged claim, price, or listRef.
  chosen = chosen.filter((n) => !flags[n - 1].claim && !flags[n - 1].price && !flags[n - 1].listRef);
  if (chosen.length === 0) return null;

  // d. while more than one chosen and the first cannotOpen: remove it.
  while (chosen.length > 1 && cannotOpen(clauses[chosen[0] - 1])) {
    chosen.shift();
  }
  // If the first still cannotOpen, replace it with the nearest EARLIER clause that is not claim, price, cannotOpen or listRef (keep it if none).
  if (chosen.length > 0 && cannotOpen(clauses[chosen[0] - 1])) {
    const firstNum = chosen[0];
    let replacement = null;
    for (let n = firstNum - 1; n >= 1; n--) {
      if (!flags[n - 1].claim && !flags[n - 1].price && !cannotOpen(clauses[n - 1]) && !flags[n - 1].listRef) {
        replacement = n;
        break;
      }
    }
    if (replacement !== null) {
      chosen[0] = replacement;
      chosen.sort((a, b) => a - b);
    }
  }
  // If the first chosen clause does not have namesSubject, find the EARLIEST clause, numbered before the first chosen one, that has namesSubject and is not claim, price, cannotOpen or listRef; if found, ADD it to the front of chosen.
  if (chosen.length > 0 && !flags[chosen[0] - 1].namesSubject) {
    const firstNum = chosen[0];
    let addition = null;
    for (let n = 1; n < firstNum; n++) {
      if (flags[n - 1].namesSubject && !flags[n - 1].claim && !flags[n - 1].price && !cannotOpen(clauses[n - 1]) && !flags[n - 1].listRef) {
        addition = n;
        break;
      }
    }
    if (addition !== null) {
      chosen.unshift(addition);
      chosen.sort((a, b) => a - b);
    }
  }

  // Rule 3: A piece after the first one must not start on a clause whose text STARTS with "instead", "also" or "next" (any case): such a clause is removed from chosen when the clause numbered just before it is not chosen.
  const startsWithForbidden = (n) => {
    const t = clauses[n - 1].text.trim().toLowerCase();
    return t.startsWith("instead") || t.startsWith("also") || t.startsWith("next");
  };
  for (let i = chosen.length - 1; i >= 1; i--) {
    const n = chosen[i];
    if (startsWithForbidden(n)) {
      const prevNum = n - 1;
      if (!chosen.includes(prevNum)) {
        chosen.splice(i, 1);
      }
    }
  }

  // e. Fit whole sentences within [min, max] (fitChosen takes 0-based indexes).
  const allowed = (i) => !flags[i].claim && !flags[i].price && !flags[i].listRef;
  const canOpen = (i) => !cannotOpen(clauses[i]);
  const fitted = fitChosen(chosen.map((n) => n - 1), clauses, {
    min: ask.min,
    max: ask.max,
    allowed,
    canOpen,
  });
  if (fitted.length === 0) return null;
  chosen = fitted.map((i) => i + 1);

  // Rule 3 again after length steps
  for (let i = chosen.length - 1; i >= 1; i--) {
    const n = chosen[i];
    if (startsWithForbidden(n)) {
      const prevNum = n - 1;
      if (!chosen.includes(prevNum)) {
        chosen.splice(i, 1);
      }
    }
  }

  // f. neighbouring numbers join into one piece
  const pieces = [];
  const pieceClauseNums = [];
  if (chosen.length > 0) {
    let currentStart = chosen[0];
    let currentEnd = chosen[0];
    let currentTexts = [clauses[chosen[0] - 1].text];
    for (let i = 1; i < chosen.length; i++) {
      const trimmedWordsBetween =
        hasWords && wordsBetween(clauses[currentEnd - 1].end, clauses[chosen[i] - 1].start, clauses[chosen[i] - 1].afterBut);
      if (chosen[i] === currentEnd + 1 && !trimmedWordsBetween) {
        currentEnd = chosen[i];
        let text = clauses[chosen[i] - 1].text;
        if (clauses[chosen[i] - 1].afterBut) {
          text = "but " + text;
        }
        currentTexts.push(text);
      } else {
        pieces.push({
          start: clauses[currentStart - 1].start,
          end: clauses[currentEnd - 1].end,
          words: currentTexts.join(" "),
        });
        pieceClauseNums.push({ first: currentStart, last: currentEnd });
        currentStart = chosen[i];
        currentEnd = chosen[i];
        currentTexts = [clauses[chosen[i] - 1].text];
      }
    }
    pieces.push({
      start: clauses[currentStart - 1].start,
      end: clauses[currentEnd - 1].end,
      words: currentTexts.join(" "),
    });
    pieceClauseNums.push({ first: currentStart, last: currentEnd });
  }

  // Map raw labels to pieces based on clause coverage
  // We need to associate each piece with the label from the model's pair that covers its first clause.
  // Since pieces are formed by merging adjacent clauses, we find the first model pair that includes the piece's first clause.
  const mappedLabels = new Array(pieces.length).fill(null);
  for (let pIdx = 0; pIdx < pieces.length; pIdx++) {
    const firstClauseNum = pieceClauseNums[pIdx].first;
    // Find the first model pair that covers this clause
    for (let mIdx = 0; mIdx < obj.pieces.length; mIdx++) {
      const pair = obj.pieces[mIdx];
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const first = Math.floor(pair[0]);
      const last = Math.floor(pair[1]);
      if (first <= firstClauseNum && firstClauseNum <= last) {
        if (pair.length >= 3) {
          mappedLabels[pIdx] = pair[2];
        }
        break;
      }
    }
  }

  // Validate and clean labels
  const cleanLabels = mappedLabels.map((raw, idx) => {
    if (idx === 0) return "Opening";
    if (typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    // Check for letters and single spaces only
    if (!/^[a-zA-Z ]+$/.test(trimmed)) return null;
    // Check word count <= 2
    const words = trimmed.split(" ").filter(w => w.length > 0);
    if (words.length > 2) return null;
    if (trimmed.toLowerCase() === "opening") return null; // only the first piece is the opening
    // Check length <= 22 (it sits on the card's small heading line)
    if (trimmed.length > 22) return null;
    // Check flags
    const f = lineFlags(trimmed);
    if (f.claim || f.price) return null;
    // Capitalize first letter
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  });

  // Apply labels to pieces
  for (let i = 0; i < pieces.length; i++) {
    if (cleanLabels[i]) {
      pieces[i].label = cleanLabels[i];
    }
  }

  // Then pad:
  for (let i = 0; i < pieces.length; i++) {
    const firstClauseNum = pieceClauseNums[i].first;
    const lastClauseNum = pieceClauseNums[i].last;

    const prevClause = firstClauseNum > 1 ? clauses[firstClauseNum - 2] : null;
    const nextClause = lastClauseNum < clauses.length ? clauses[lastClauseNum] : null;

    const unpaddedStart = pieces[i].start;
    const unpaddedEnd = pieces[i].end;

    let padStart = prevClause ? Math.max(prevClause.end, unpaddedStart - 0.15) : unpaddedStart - 0.15;
    if (hasWords) {
      // Never pad back into the last word that plays before this piece (a trimmed word).
      let lastWordEnd = null;
      for (const w of allWords) {
        if (wordMiddle(w) < unpaddedStart && (lastWordEnd === null || w.end > lastWordEnd)) {
          lastWordEnd = w.end;
        }
      }
      if (lastWordEnd !== null && padStart < lastWordEnd) padStart = lastWordEnd;
    }
    pieces[i].start = Math.min(padStart, unpaddedStart);

    let padEnd = nextClause ? Math.min(nextClause.start, unpaddedEnd + 0.15) : unpaddedEnd + 0.15;
    if (hasWords) {
      // Never pad forward into the first word that plays after this piece (a trimmed word).
      const firstWordAfter = allWords.find((w) => wordMiddle(w) > unpaddedEnd);
      if (firstWordAfter && padEnd > firstWordAfter.start) padEnd = firstWordAfter.start;
    }
    pieces[i].end = Math.max(padEnd, unpaddedEnd);
  }

  // g. start = first piece start, end = last piece end, words = piece words joined with " … ", why = reply.why if string else "", trimmed to 300 chars.
  const start = pieces.length > 0 ? pieces[0].start : 0;
  const end = pieces.length > 0 ? pieces[pieces.length - 1].end : 0;
  const words = pieces.map((p) => p.words).join(" … ");
  let why = typeof obj.why === "string" ? obj.why : "";
  if (why.length > 300) why = why.slice(0, 300);

  // screenWords logic
  let screenWords = "";
  if (typeof obj.screen === "string") {
    const s = obj.screen.trim();
    if (goodScreen(s)) {
      screenWords = s;
    }
  }
  if (!screenWords) {
    const hasLitterOrSmell = chosen.some(n => /litter|odou?r|smell/i.test(clauses[n - 1].text));
    if (hasLitterOrSmell) {
      screenWords = "Does your house smell like the litter box?";
    }
  }

  // h. checks (the opening is the final first piece's first clause)
  const checks = [];
  const firstPieceClause = pieceClauseNums[0].first;
  const firstClause = clauses[firstPieceClause - 1];
  const firstFlags = flags[firstPieceClause - 1];

  if (cannotOpen(firstClause)) {
    checks.push({ id: "opening", label: "The opening makes sense on its own", state: "fail", note: "It points back to something" });
  } else if (!firstFlags.namesSubject) {
    checks.push({ id: "opening", label: "The opening makes sense on its own", state: "fail", note: "It does not say what it is about" });
  } else if (firstFlags.vague) {
    const firstWord = firstClause.text.trim().split(/\s+/)[0].toLowerCase();
    checks.push({ id: "opening", label: "The opening makes sense on its own", state: "check", note: `Starts with "${firstWord}"` });
  } else {
    checks.push({ id: "opening", label: "The opening makes sense on its own", state: "pass", note: "" });
  }

  checks.push({ id: "claims", label: "No banned words said", state: "pass", note: "" });
  checks.push({ id: "prices", label: "No prices", state: "pass", note: "" });

  let halfSentence = false;
  for (let i = 0; i < pieces.length; i++) {
    const firstNum = pieceClauseNums[i].first;
    const lastNum = pieceClauseNums[i].last;
    if (!clauses[firstNum - 1].wholeStart) halfSentence = true;
    if (!clauses[lastNum - 1].wholeEnd) halfSentence = true;
  }
  if (halfSentence) {
    checks.push({ id: "sentences", label: "No half sentences", state: "check", note: "A piece starts or ends partway through a sentence" });
  } else {
    checks.push({ id: "sentences", label: "No half sentences", state: "pass", note: "" });
  }

  const paddedTotal = pieces.reduce((sum, p) => sum + (p.end - p.start), 0);
  const lengthState = paddedTotal >= ask.min && paddedTotal <= ask.max ? "pass" : "fail";
  checks.push({ id: "length", label: `${ask.min} to ${ask.max} seconds`, state: lengthState, note: `${Math.round(paddedTotal)} s` });

  checks.push({ id: "picture", label: "Cat or problem in the first picture", state: "notChecked", note: "The AI reads only the words" });

  return { start, end, words, why, pieces, checks, screenWords };
}
