import type { VideoProject } from "@/lib/models/project";
import { projectDuration } from "@/lib/models/timeline";
import { formatTime } from "@/lib/utils/time";

export const SIDEBAR_STORAGE_KEY = "reelflow.projectsSidebarOpen";
export const SIDEBAR_MIN_WIDTH = 1100;

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function sortProjects<T extends { updatedAt: number; createdAt?: number }>(
  projects: readonly T[]
): T[] {
  return [...projects].sort((a, b) => {
    if (b.updatedAt !== a.updatedAt) {
      return b.updatedAt - a.updatedAt;
    }
    return (b.createdAt ?? 0) - (a.createdAt ?? 0);
  });
}

export function formatProjectDate(ts: number, now: number = Date.now()): string {
  const d = new Date(ts);
  const n = new Date(now);

  if (
    d.getFullYear() === n.getFullYear() &&
    d.getMonth() === n.getMonth() &&
    d.getDate() === n.getDate()
  ) {
    return "Today";
  }

  const yesterday = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
  if (
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  ) {
    return "Yesterday";
  }

  if (d.getFullYear() === n.getFullYear()) {
    return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  }

  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function projectLengthLabel(
  project: Pick<VideoProject, "updatedAt" | "clips">
): string {
  const dur = projectDuration(project.clips);

  if (project.clips.length === 0 || dur <= 0) {
    return "Empty";
  }

  return formatTime(dur, false);
}

export function formatProjectSubtitle(
  project: Pick<VideoProject, "updatedAt" | "clips">,
  now: number = Date.now()
): string {
  const date = formatProjectDate(project.updatedAt, now);
  const length = projectLengthLabel(project);

  return `${date} · ${length}`;
}

export function groupProjects<T extends { updatedAt: number }>(
  projects: T[],
  now: number = Date.now()
): { label: "Today" | "Yesterday" | "Earlier"; projects: T[] }[] {
  const today: T[] = [];
  const yesterday: T[] = [];
  const earlier: T[] = [];

  for (const p of projects) {
    const date = formatProjectDate(p.updatedAt, now);
    if (date === "Today") {
      today.push(p);
    } else if (date === "Yesterday") {
      yesterday.push(p);
    } else {
      earlier.push(p);
    }
  }

  const groups: { label: "Today" | "Yesterday" | "Earlier"; projects: T[] }[] = [];

  if (today.length > 0) {
    groups.push({ label: "Today", projects: today });
  }
  if (yesterday.length > 0) {
    groups.push({ label: "Yesterday", projects: yesterday });
  }
  if (earlier.length > 0) {
    groups.push({ label: "Earlier", projects: earlier });
  }

  return groups;
}

export function readSidebarOpen(
  windowWidth: number,
  storage?: Pick<Storage, "getItem"> | null
): boolean {
  const s = storage === undefined ? (typeof localStorage !== "undefined" ? localStorage : null) : storage;

  try {
    const val = s?.getItem(SIDEBAR_STORAGE_KEY);
    if (val === "1") {
      return true;
    }
    if (val === "0") {
      return false;
    }
  } catch {
    // ignore
  }

  return windowWidth >= SIDEBAR_MIN_WIDTH;
}

export function writeSidebarOpen(
  open: boolean,
  storage?: Pick<Storage, "setItem"> | null
): void {
  const s = storage === undefined ? (typeof localStorage !== "undefined" ? localStorage : null) : storage;

  try {
    s?.setItem(SIDEBAR_STORAGE_KEY, open ? "1" : "0");
  } catch {
    // ignore
  }
}

export interface SwitchGuardState {
  currentProjectId: string | null;
  targetProjectId: string;
  instagramRun: string | null;
  busyCount: number;
  chatJobNames: readonly string[];
  reelRun: boolean;
  cleaningAudio: boolean;
  phoneRendering: boolean;
  momentOpen: boolean;
}

export type SwitchDecision =
  | { kind: "noop" }
  | { kind: "allow"; closeMoment: boolean }
  | { kind: "refuse"; reason: string }
  | { kind: "confirm"; what: string; closeMoment: boolean };

export function decideProjectSwitch(state: SwitchGuardState): SwitchDecision {
  if (state.currentProjectId === state.targetProjectId) {
    return { kind: "noop" };
  }

  if (state.instagramRun && state.instagramRun.trim()) {
    return {
      kind: "refuse",
      reason: `${state.instagramRun.trim()} Wait for it to finish or cancel it before switching projects.`,
    };
  }

  const labels: string[] = [];

  for (const n of state.chatJobNames) {
    if (n.trim()) {
      labels.push(n.trim());
    }
  }

  if (state.reelRun) {
    labels.push("Making reels");
  }
  if (state.cleaningAudio) {
    labels.push("Cleaning background noise");
  }
  if (state.phoneRendering) {
    labels.push("Preparing video for Instagram");
  }

  if (labels.length === 0 && state.busyCount > 0) {
    labels.push("A job (captions, export, or trailer)");
  }

  if (labels.length > 0) {
    return {
      kind: "confirm",
      what: labels.join(", "),
      closeMoment: state.momentOpen,
    };
  }

  return {
    kind: "allow",
    closeMoment: state.momentOpen,
  };
}
