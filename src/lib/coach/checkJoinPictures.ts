import type { VideoProject } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import type { JoinReport, JoinIssue } from "@/lib/coach/roughJoins";
import { greyAt, greyAtSource, capLead, meanAbsDiff, SAME_MAX, isJump } from "@/lib/coach/pictureProbe";

export async function checkJoinPictures(
  project: VideoProject,
  urls: Record<string, string>,
  base: JoinReport[],
  signal: AbortSignal,
): Promise<JoinReport[]> {
  try {
    const pieces = layoutClips(project.clips);
    const reports = structuredClone(base);

    // Process tight-start issues
    for (const r of reports) {
      if (signal.aborted) return structuredClone(base);
      const b = pieces[r.join]?.clip;
      const a = pieces[r.join - 1]?.clip;
      if (!b || !a) continue;

      const newIssues: JoinIssue[] = [];
      for (const issue of r.issues) {
        if (issue.kind === "tight-start") {
          const g0 = await greyAtSource(project, urls, issue.clipId, b.inPoint, signal);
          if (signal.aborted) return structuredClone(base);
          const newEarly = await capLead(issue.early, async (d) => {
            if (!g0) return false;
            const g1 = await greyAtSource(project, urls, issue.clipId, b.inPoint - d, signal);
            if (!g1 || meanAbsDiff(g0, g1) >= SAME_MAX) return false;
            // one frame further back too, so the first frame shown is surely the same shot
            const g2 = await greyAtSource(project, urls, issue.clipId, b.inPoint - d - 0.04, signal);
            return !!g2 && meanAbsDiff(g0, g2) < SAME_MAX;
          });
          if (newEarly >= 0.06) {
            newIssues.push({ ...issue, early: newEarly });
          }
          // else remove the issue
        } else {
          newIssues.push(issue);
        }
      }
      r.issues = newIssues;
    }

    // Check for picture jumps at every join
    for (let j = 1; j < pieces.length; j++) {
      if (signal.aborted) return structuredClone(base);
      const a = pieces[j - 1];
      const b = pieces[j];

      if (a.clip.transition.type !== "none") continue;
      if (a.end - a.start < 1) continue;
      if (b.end - b.start < 1) continue;

      const ga = await greyAt(project, urls, b.start - 0.05, signal);
      if (signal.aborted) return structuredClone(base);
      const gb = await greyAt(project, urls, b.start + 0.05, signal);
      if (signal.aborted) return structuredClone(base);

      if (ga && gb) {
        const diff = meanAbsDiff(ga, gb);
        const sourceGap = a.clip.assetId === b.clip.assetId
          ? Math.abs(b.clip.inPoint - a.clip.outPoint)
          : Infinity;
        if (isJump(diff, sourceGap)) {
          let report = reports.find((r) => r.join === j);
          if (!report) {
            report = { join: j, at: b.start, issues: [] };
            reports.push(report);
          }
          report.issues.push({ kind: "picture-jump", clipId: a.clip.id, diff });
        }
      }
    }

    // Return only reports with at least one issue, sorted by join
    return reports
      .filter((r) => r.issues.length > 0)
      .sort((a, b) => a.join - b.join);
  } catch {
    return [];
  }
}
