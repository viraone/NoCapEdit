import type { RuleId } from "./ruleCheck";

const EVERYWHERE_KEY = "nocap.coachRulesOff";
const PROJECTS_KEY = "nocap.coachRulesAllowed";
const ALLOWED_IDS: RuleId[] = ["interviewer", "opening", "long", "health", "proof", "works", "ending"];
const MAX_PROJECTS = 100;

function isAllowedId(id: string): id is RuleId {
  return ALLOWED_IDS.includes(id as RuleId);
}

function readEverywhere(): RuleId[] {
  try {
    const raw = localStorage.getItem(EVERYWHERE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((id): id is RuleId => typeof id === "string" && isAllowedId(id));
  } catch {
    return [];
  }
}

function writeEverywhere(ids: RuleId[]): void {
  try {
    localStorage.setItem(EVERYWHERE_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

function readProjects(): Record<string, RuleId[]> {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, RuleId[]> = {};
    for (const key of Object.keys(parsed)) {
      const value = (parsed as Record<string, unknown>)[key];
      if (Array.isArray(value)) {
        result[key] = value.filter((id): id is RuleId => typeof id === "string" && isAllowedId(id));
      }
    }
    return result;
  } catch {
    return {};
  }
}

function writeProjects(projects: Record<string, RuleId[]>): void {
  try {
    const keys = Object.keys(projects);
    if (keys.length > MAX_PROJECTS) {
      const toKeep = keys.slice(keys.length - MAX_PROJECTS);
      const trimmed: Record<string, RuleId[]> = {};
      for (const key of toKeep) {
        trimmed[key] = projects[key];
      }
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(trimmed));
    } else {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
    }
  } catch {
    // ignore
  }
}

export function rulesOffEverywhere(): RuleId[] {
  return readEverywhere();
}

export function rulesOffFor(projectId: string): RuleId[] {
  const everywhere = readEverywhere();
  const projects = readProjects();
  const forProject = projects[projectId] || [];
  const combined = new Set<RuleId>([...everywhere, ...forProject]);
  return Array.from(combined);
}

export function turnOffEverywhere(ids: RuleId[]): void {
  const current = readEverywhere();
  const currentSet = new Set(current);
  for (const id of ids) {
    if (isAllowedId(id)) {
      currentSet.add(id);
    }
  }
  writeEverywhere(Array.from(currentSet));
}

export function allowForProject(projectId: string, ids: RuleId[]): void {
  const projects = readProjects();
  const current = projects[projectId] || [];
  const currentSet = new Set(current);
  for (const id of ids) {
    if (isAllowedId(id)) {
      currentSet.add(id);
    }
  }
  projects[projectId] = Array.from(currentSet);
  writeProjects(projects);
}

export function turnOn(id: RuleId): void {
  if (!isAllowedId(id)) {
    return;
  }
  const everywhere = readEverywhere();
  const newEverywhere = everywhere.filter((x) => x !== id);
  writeEverywhere(newEverywhere);

  const projects = readProjects();
  for (const key of Object.keys(projects)) {
    projects[key] = projects[key].filter((x) => x !== id);
  }
  writeProjects(projects);
}
