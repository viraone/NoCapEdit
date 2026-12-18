import { VideoProject, Clip } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";

export interface Join {
  leftId: string;
  rightId: string;
  time: number;
}

export function joinFor(project: VideoProject, clipId: string): Join | null {
  const clips = project.clips;
  if (clips.length < 2) {
    return null;
  }

  const index = clips.findIndex((c) => c.id === clipId);
  if (index === -1) {
    return null;
  }

  const layouts = layoutClips(clips);
  
  let leftIndex: number;
  let rightIndex: number;

  if (index === clips.length - 1) {
    // Last clip: join before it
    leftIndex = index - 1;
    rightIndex = index;
  } else {
    // Not last clip: join after it
    leftIndex = index;
    rightIndex = index + 1;
  }

  const leftClip = clips[leftIndex];
  const rightClip = clips[rightIndex];
  const rightLayout = layouts[rightIndex];

  return {
    leftId: leftClip.id,
    rightId: rightClip.id,
    time: rightLayout.start,
  };
}

export interface CutVersion {
  id: string;
  label: string;
  hint: string;
  apply: (p: VideoProject) => void;
}

export function cutVersions(project: VideoProject, join: Join): CutVersion[] {
  const versions: CutVersion[] = [];
  const clips = project.clips;
  const leftClip = clips.find((c) => c.id === join.leftId);
  const rightClip = clips.find((c) => c.id === join.rightId);

  if (!leftClip || !rightClip) {
    return versions;
  }

  const layouts = layoutClips(clips);
  const leftIndex = clips.findIndex((c) => c.id === join.leftId);
  const rightIndex = clips.findIndex((c) => c.id === join.rightId);
  
  const leftLayout = layouts[leftIndex];
  const rightLayout = layouts[rightIndex];

  // Helper to convert timeline time to source time
  const timelineToSource = (clip: Clip, layoutStart: number, timelineTime: number) => {
    return clip.inPoint + (timelineTime - layoutStart) * clip.speed;
  };

  // 1. "now" "As it is now"
  versions.push({
    id: "now",
    label: "As it is now",
    hint: "Your join as it stands",
    apply: () => {},
  });

  // 2. "cut" "Straight cut"
  if (leftClip.transition.type !== "none") {
    versions.push({
      id: "cut",
      label: "Straight cut",
      hint: "Jump straight to the next clip",
      apply: (p) => {
        const l = p.clips.find((c) => c.id === join.leftId);
        if (l) {
          l.transition.type = "none";
        }
      },
    });
  }

  // 3. "dissolve" "Short dissolve"
  const isDissolve = leftClip.transition.type === "fade" && leftClip.transition.duration === 0.25;
  if (!isDissolve) {
    versions.push({
      id: "dissolve",
      label: "Short dissolve",
      hint: "One picture blends into the next",
      apply: (p) => {
        const l = p.clips.find((c) => c.id === join.leftId);
        if (l) {
          l.transition.type = "fade";
          l.transition.duration = 0.25;
        }
      },
    });
  }

  // 4. "dip" "Fade through black"
  const isDip = leftClip.transition.type === "fadeblack" && leftClip.transition.duration === 0.4;
  if (!isDip) {
    versions.push({
      id: "dip",
      label: "Fade through black",
      hint: "Dips to black in between",
      apply: (p) => {
        const l = p.clips.find((c) => c.id === join.leftId);
        if (l) {
          l.transition.type = "fadeblack";
          l.transition.duration = 0.4;
        }
      },
    });
  }

  // 5. "tighter" "Tighter pause"
  // Find last word ending inside left clip and first word starting inside right clip
  let lastWordEndSource: number | null = null;
  let firstWordStartSource: number | null = null;

  if (project.cues && project.cues.length > 0) {
    // Each clip covers only its in..out part on the timeline, not its whole source.
    const leftStart = leftLayout.start;
    const leftEnd = leftStart + (leftClip.outPoint - leftClip.inPoint) / leftClip.speed;
    const rightStart = rightLayout.start;
    const rightEnd = rightStart + (rightClip.outPoint - rightClip.inPoint) / rightClip.speed;

    for (const cue of project.cues) {
      if (!cue.words) continue;
      for (const word of cue.words) {
        // Check left clip words
        if (word.end > leftStart && word.end <= leftEnd + 0.01) {
          const sourceEnd = timelineToSource(leftClip, leftStart, word.end);
          if (lastWordEndSource === null || sourceEnd > lastWordEndSource) {
            lastWordEndSource = sourceEnd;
          }
        }
        
        // Check right clip words
        if (word.start >= rightStart - 0.01 && word.start < rightEnd) {
          const sourceStart = timelineToSource(rightClip, rightStart, word.start);
          if (firstWordStartSource === null || sourceStart < firstWordStartSource) {
            firstWordStartSource = sourceStart;
          }
        }
      }
    }
  }

  if (lastWordEndSource !== null && firstWordStartSource !== null) {
    const newLeftOut = lastWordEndSource + 0.1;
    const newRightIn = firstWordStartSource - 0.1;

    // Check if changes remove footage (only allowed to remove)
    // Left: outPoint decreases?
    const leftRemoves = newLeftOut < leftClip.outPoint;
    // Right: inPoint increases?
    const rightRemoves = newRightIn > rightClip.inPoint;

    if (leftRemoves || rightRemoves) {
      // Calculate removed source duration
      let removedSource = 0;
      if (leftRemoves) {
        removedSource += leftClip.outPoint - newLeftOut;
      }
      if (rightRemoves) {
        removedSource += newRightIn - rightClip.inPoint;
      }

      // Check constraints
      const leftKeeps = newLeftOut - leftClip.inPoint >= 0.3;
      const rightKeeps = rightClip.outPoint - newRightIn >= 0.3;

      if (removedSource >= 0.25 && leftKeeps && rightKeeps) {
        versions.push({
          id: "tighter",
          label: "Tighter pause",
          hint: "Takes out the quiet between the words",
          apply: (p) => {
            const l = p.clips.find((c) => c.id === join.leftId);
            const r = p.clips.find((c) => c.id === join.rightId);
            if (l) {
              l.transition.type = "none";
              if (newLeftOut < l.outPoint) {
                l.outPoint = newLeftOut;
              }
            }
            if (r) {
              if (newRightIn > r.inPoint) {
                r.inPoint = newRightIn;
              }
            }
          },
        });
      }
    }
  }

  // 6. "end-sooner" "First clip ends 3 frames sooner"
  // 3 frames at 30fps is 0.1s. Spec says "left outPoint - 0.1".
  const newLeftOutSooner = leftClip.outPoint - 0.1;
  if (newLeftOutSooner - leftClip.inPoint >= 0.3) {
    versions.push({
      id: "end-sooner",
      label: "First clip ends 3 frames sooner",
      hint: "A tiny trim before the join",
      apply: (p) => {
        const l = p.clips.find((c) => c.id === join.leftId);
        if (l) {
          l.outPoint = newLeftOutSooner;
        }
      },
    });
  }

  // 7. "start-later" "Second clip starts 3 frames later"
  const newRightInLater = rightClip.inPoint + 0.1;
  if (rightClip.outPoint - newRightInLater >= 0.3) {
    versions.push({
      id: "start-later",
      label: "Second clip starts 3 frames later",
      hint: "A tiny trim after the join",
      apply: (p) => {
        const r = p.clips.find((c) => c.id === join.rightId);
        if (r) {
          r.inPoint = newRightInLater;
        }
      },
    });
  }

  return versions;
}
