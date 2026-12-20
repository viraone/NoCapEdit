import { create } from "zustand";

type Running = {
  id: number;
  name: string;
  controller: AbortController;
};

let counter = 0;

export const useChatJobs = create<{ running: Running[] }>(() => ({
  running: [],
}));

export async function runJob(
  name: string,
  work: (signal: AbortSignal) => Promise<void>
): Promise<"done" | "stopped"> {
  const controller = new AbortController();
  const id = ++counter;
  const entry: Running = { id, name, controller };

  useChatJobs.setState((state) => ({
    running: [...state.running, entry],
  }));

  let threw = false;
  let error: unknown = undefined;

  try {
    await work(controller.signal);
  } catch (e) {
    threw = true;
    error = e;
  } finally {
    useChatJobs.setState((state) => ({
      running: state.running.filter((r) => r.id !== id),
    }));
  }

  if (controller.signal.aborted) {
    return "stopped";
  }

  if (threw) {
    throw error;
  }

  return "done";
}

export function stopJobs(): string[] {
  const running = useChatJobs.getState().running;
  const names = running.map((r) => r.name);
  running.forEach((r) => r.controller.abort());
  return names;
}

export function jobNames(): string[] {
  return useChatJobs.getState().running.map((r) => r.name);
}
