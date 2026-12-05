// @ts-check
import { findRow, need, safeTap } from "./postWalk.mjs";

/**
 * @typedef {import("./postWalk.mjs").PostPhone} PostPhone
 * @typedef {import("./postWalk.mjs").UiNode} UiNode
 */

export const MAX_POST_TAGS = 15;

/**
 * @param {string[]} people
 * @returns {{ valid: string[], invalid: string[] }}
 */
export function splitTags(people) {
  const valid = [];
  const invalid = [];
  const seen = new Set();

  for (const raw of people) {
    let name = raw.trim();
    if (name.startsWith("@")) {
      name = name.slice(1);
    }
    if (!name) continue;

    const lower = name.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);

    if (/^[A-Za-z0-9._]{1,30}$/.test(name)) {
      if (valid.length < MAX_POST_TAGS) {
        valid.push(name);
      } else {
        invalid.push(name);
      }
    } else {
      invalid.push(name);
    }
  }

  return { valid, invalid };
}

/**
 * @param {{x: number, y: number, w: number, h: number}} box
 * @param {number} index
 * @returns {{x: number, y: number}}
 */
export function tagSpot(box, index) {
  const col = index % 3;
  const row = Math.floor(index / 3);

  const colFracs = [0.25, 0.5, 0.75];
  const rowFracs = [0.30, 0.40, 0.50, 0.60, 0.70];

  const left = box.x - box.w / 2;
  const top = box.y - box.h / 2;

  const x = left + box.w * colFracs[col];
  const y = top + box.h * rowFracs[row];

  return { x: Math.round(x), y: Math.round(y) };
}

/**
 * @param {string[]} names
 * @returns {string}
 */
export function tagSummary(names) {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  return `${names.length} people`;
}

/**
 * @param {UiNode[]} nodes
 * @returns {string[]}
 */
export function taggedOn(nodes) {
  const found = new Set();
  for (const node of nodes) {
    if (node.desc && node.desc.startsWith("Tagged user ")) {
      const rest = node.desc.slice("Tagged user ".length);
      if (/^[A-Za-z0-9._]{1,30}$/.test(rest)) {
        found.add(rest.toLowerCase());
      }
    }
  }
  return Array.from(found);
}

/**
 * @param {PostPhone} phone
 * @param {string[]} people
 * @returns {Promise<{ tagged: string[], missed: string[], extra: string[] }>}
 */
export async function tagPeople(phone, people) {
  const { valid, invalid } = splitTags(people);
  const missed = [...invalid];

  if (valid.length === 0) {
    return { tagged: [], missed, extra: [] };
  }

  phone.step("Tagging people");

  for (let i = 0; i < 4; i++) {
    await phone.scroll("up");
    await phone.wait(700);
  }

  const row = await findRow(phone, (n) => n.id === "tag_people_string");
  if (!row) {
    missed.push(...valid);
    return { tagged: [], missed, extra: [] };
  }

  await safeTap(phone, row.hit);
  await need(phone, { id: "tag_image_view" }, 20000, "the picture to tag.");

  for (let i = 0; i < valid.length; i++) {
    const name = valid[i];
    const image = await need(phone, { id: "tag_image_view" }, 15000, "the picture to tag.");
    const spot = tagSpot(image.hit, i);
    await safeTap(phone, { ...image.hit, ...spot });

    const search = await phone.waitFor({ id: "search_edit_text" }, 15000);
    if (!search) {
      missed.push(name);
      continue;
    }

    const typed = await phone.typeChecked("search_edit_text", name);
    let foundNode = null;
    if (typed) {
      for (let k = 0; k < 3; k++) {
        await phone.wait(2000);
        const nodes = await phone.look();
        const match = nodes.find(
          (n) =>
            n.id === "row_search_user_username" &&
            n.text.trim().toLowerCase() === name.toLowerCase()
        );
        if (match) {
          foundNode = match;
          break;
        }
      }
    }

    if (foundNode) {
      await safeTap(phone, foundNode);
      await phone.wait(1500);
    } else {
      missed.push(name);
    }

    // Close search if open
    for (let k = 0; k < 3; k++) {
      const nodes = await phone.look();
      if (!nodes.some((n) => n.id === "search_edit_text")) {
        break;
      }
      await phone.back();
      await phone.wait(1000);
    }
  }

  const foundNodes = await phone.look();
  const foundNames = taggedOn(foundNodes);
  const foundLower = new Set(foundNames);

  const tagged = [];
  const missedSet = new Set(missed.map((m) => m.toLowerCase()));

  for (const name of valid) {
    const lower = name.toLowerCase();
    if (foundLower.has(lower)) {
      tagged.push(name);
      missedSet.delete(lower);
    } else if (!missedSet.has(lower)) {
      missed.push(name);
      missedSet.add(lower);
    }
  }

  const validLower = new Set(valid.map((v) => v.toLowerCase()));
  const extra = foundNames.filter((n) => !validLower.has(n));

  const done = await need(phone, { desc: "Done" }, 15000, "the Done button.");
  await safeTap(phone, done.hit);
  await need(phone, { id: "share_footer_button" }, 20000, "the post screen.");

  if (tagged.length + extra.length > 0) {
    for (let i = 0; i < 4; i++) {
      await phone.scroll("up");
      await phone.wait(700);
    }
    const again = await findRow(phone, (n) => n.id === "tag_people_string");
    let shown = "";
    if (again) {
      const meta = again.nodes.find((n) => n.id === "metadata_textview_people");
      if (meta) {
        shown = meta.text.trim();
      }
    }
    const expected = tagSummary([...tagged, ...extra]);
    if (shown.toLowerCase() !== expected.toLowerCase()) {
      throw new Error("The post screen does not show the tags that were added.");
    }
  }

  const taggedLower = new Set(tagged.map((t) => t.toLowerCase()));
  const finalMissed = missed.filter((m) => !taggedLower.has(m.toLowerCase()));

  return { tagged, missed: finalMissed, extra };
}
