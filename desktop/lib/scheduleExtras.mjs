/**
 * @typedef {object} Extra
 * @property {boolean} repeat
 * @property {boolean} repeated
 * @property {{ id: string, stamp: number } | null} project
 * @property {{ at: number, ok: boolean, notes: string[] } | null} rehearsal
 * @property {number} [plannedAt]
 */

/**
 * @typedef {object} Template
 * @property {string} id
 * @property {string} name
 * @property {number} weekday
 * @property {string} time
 * @property {"story" | "close"} audience
 * @property {string} highlight
 * @property {object} options
 */

/**
 * @typedef {object} Extras
 * @property {{ [jobId: string]: Extra }} items
 * @property {Template[]} templates
 * @property {string[]} reminded
 */

/** @returns {Extras} */
export function emptyExtras() {
  return { items: {}, templates: [], reminded: [] };
}

/**
 * @param {Extras} extras
 * @param {string} id
 * @returns {Extra}
 */
export function extraFor(extras, id) {
  const item = extras.items[id];
  if (!item) {
    return { repeat: false, repeated: false, project: null, rehearsal: null };
  }
  const result = {
    repeat: item.repeat,
    repeated: item.repeated,
    project: item.project ? { ...item.project } : null,
    rehearsal: item.rehearsal ? { ...item.rehearsal, notes: [...item.rehearsal.notes] } : null,
  };
  if (item.plannedAt !== undefined) {
    result.plannedAt = item.plannedAt;
  }
  return result;
}

/**
 * @param {unknown} raw
 * @returns {Template | null}
 */
export function cleanTemplate(raw) {
  if (typeof raw !== "object" || raw === null) return null;
  const obj = /** @type {any} */ (raw);

  const id = obj.id;
  if (typeof id !== "string" || id.length === 0 || id.length > 40 || !/^[A-Za-z0-9_-]+$/.test(id)) {
    return null;
  }

  let name = obj.name;
  if (typeof name !== "string") return null;
  name = name.trim();
  if (name.length === 0) return null;
  if (name.length > 60) name = name.slice(0, 60);

  const weekday = obj.weekday;
  if (typeof weekday !== "number" || !Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
    return null;
  }

  const time = obj.time;
  if (typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return null;
  }

  const audience = obj.audience === "close" ? "close" : "story";

  let highlight = obj.highlight;
  if (typeof highlight !== "string") {
    highlight = "";
  } else {
    highlight = highlight.trim();
    if (highlight.length > 60) highlight = highlight.slice(0, 60);
  }

  const options = obj.options;
  if (typeof options !== "object" || options === null || Array.isArray(options)) {
    return null;
  }

  return { id, name, weekday, time, audience, highlight, options };
}

/**
 * @param {string | null} text
 * @returns {Extras}
 */
export function parseExtras(text) {
  if (typeof text !== "string") return emptyExtras();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return emptyExtras();
  }
  if (typeof parsed !== "object" || parsed === null) return emptyExtras();

  const rawItems = parsed.items;
  const items = {};
  if (typeof rawItems === "object" && rawItems !== null) {
    for (const key of Object.keys(rawItems)) {
      const rawExtra = rawItems[key];
      if (typeof rawExtra !== "object" || rawExtra === null) continue;

      const repeat = typeof rawExtra.repeat === "boolean" ? rawExtra.repeat : false;
      const repeated = typeof rawExtra.repeated === "boolean" ? rawExtra.repeated : false;

      let project = null;
      if (typeof rawExtra.project === "object" && rawExtra.project !== null) {
        const pId = rawExtra.project.id;
        const pStamp = rawExtra.project.stamp;
        if (typeof pId === "string" && pId.length > 0 && typeof pStamp === "number" && Number.isFinite(pStamp)) {
          project = { id: pId, stamp: pStamp };
        }
      }

      let rehearsal = null;
      if (typeof rawExtra.rehearsal === "object" && rawExtra.rehearsal !== null) {
        const rAt = rawExtra.rehearsal.at;
        const rOk = rawExtra.rehearsal.ok;
        const rNotes = rawExtra.rehearsal.notes;
        if (typeof rAt === "number" && Number.isFinite(rAt) && typeof rOk === "boolean") {
          let notes = [];
          if (Array.isArray(rNotes)) {
            for (const n of rNotes) {
              if (typeof n === "string") {
                notes.push(n);
                if (notes.length >= 20) break;
              }
            }
          }
          rehearsal = { at: rAt, ok: rOk, notes };
        }
      }

      const extra = { repeat, repeated, project, rehearsal };
      if (typeof rawExtra.plannedAt === "number" && Number.isFinite(rawExtra.plannedAt)) {
        extra.plannedAt = rawExtra.plannedAt;
      }
      items[key] = extra;
    }
  }

  const rawTemplates = parsed.templates;
  const templates = [];
  if (Array.isArray(rawTemplates)) {
    for (const t of rawTemplates) {
      const cleaned = cleanTemplate(t);
      if (cleaned) {
        templates.push(cleaned);
        if (templates.length >= 20) break;
      }
    }
  }

  const rawReminded = parsed.reminded;
  let reminded = [];
  if (Array.isArray(rawReminded)) {
    const strings = rawReminded.filter((s) => typeof s === "string");
    if (strings.length > 100) {
      reminded = strings.slice(-100);
    } else {
      reminded = strings;
    }
  }

  return { items, templates, reminded };
}

/**
 * @param {number} at
 * @param {number} now
 * @returns {number}
 */
export function nextWeek(at, now) {
  let d = new Date(at);
  d.setDate(d.getDate() + 7);
  while (d.getTime() <= now) {
    d.setDate(d.getDate() + 7);
  }
  return d.getTime();
}

/**
 * @param {Template} template
 * @param {number} now
 * @returns {number}
 */
export function templateSlot(template, now) {
  const nowDate = new Date(now);
  const [h, m] = template.time.split(":").map(Number);
  
  let d = new Date(nowDate);
  d.setHours(h, m, 0, 0);
  
  const currentDay = d.getDay();
  let diff = template.weekday - currentDay;
  
  if (diff < 0) {
    diff += 7;
  }
  
  d.setDate(d.getDate() + diff);
  
  if (d.getTime() <= now) {
    d.setDate(d.getDate() + 7);
  }
  
  return d.getTime();
}

/**
 * @param {Extras} extras
 * @param {{ at: number, status: string }[]} jobs
 * @param {number} now
 * @returns {{ templateId: string, name: string, slot: number, key: string }[]}
 */
export function dueReminders(extras, jobs, now) {
  const due = [];
  const coveringJobs = jobs.filter((j) => j.status !== "missed");
  
  for (const template of extras.templates) {
    const slot = templateSlot(template, now);
    const key = `${template.id}:${slot}`;
    
    if (slot - now > 24 * 60 * 60 * 1000) continue;
    if (extras.reminded.includes(key)) continue;
    
    const hasConflict = coveringJobs.some((job) => {
      return Math.abs(job.at - slot) <= 12 * 60 * 60 * 1000;
    });
    
    if (!hasConflict) {
      due.push({
        templateId: template.id,
        name: template.name,
        slot,
        key,
      });
    }
  }
  
  return due;
}
