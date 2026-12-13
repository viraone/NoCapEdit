import type { VideoProject } from "@/lib/models/project";
import { keepRange } from "./keepRange";

type ListenOpts = { signal?: AbortSignal };
type ListenResult = { text: string }[];
type ListenFn = (project: VideoProject, opts: ListenOpts) => Promise<ListenResult>;

export async function hearSection(
  project: VideoProject,
  span: { start: number; end: number },
  opts?: { signal?: AbortSignal; listen?: ListenFn }
): Promise<string | null> {
  if (!(span.end - span.start > 0.05)) return null;
  if (opts?.signal?.aborted) return null;

  try {
    const copy = structuredClone(project);
    keepRange(copy, span.start, span.end);
    copy.cues = [];

    const listen: ListenFn =
      opts?.listen ?? (await import("./listenVideo")).listenVideo;

    const lines = await listen(copy, { signal: opts?.signal });

    if (opts?.signal?.aborted) return null;

    return lines.map((l) => l.text).join(" ").trim();
  } catch {
    return null;
  }
}
