import type { VideoProject } from "@/lib/models/project";
import { keepPieces } from "@/lib/coach/keepPieces";
import { partsOf } from "@/lib/coach/spanParts";
import type { Span } from "@/lib/coach/editPiece";

type ListenOpts = { signal?: AbortSignal };
type ListenResult = { text: string }[];
type ListenFn = (project: VideoProject, opts: ListenOpts) => Promise<ListenResult>;

export async function hearSection(
  project: VideoProject,
  span: Span,
  opts?: { signal?: AbortSignal; listen?: ListenFn }
): Promise<string | null> {
  if (!(span.end - span.start > 0.05)) return null;
  if (opts?.signal?.aborted) return null;

  try {
    const copy = structuredClone(project);
    keepPieces(copy, partsOf(span));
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
