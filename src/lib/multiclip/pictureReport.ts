export interface PoseBox {
  x: number;
  top: number;
  bottom: number;
  low: "ankles" | "knees" | "hips" | "shoulders";
}

export interface Performer {
  x: number;
  top: number;
  height: number;
  wholeBody: boolean;
  frame: number;
}

export interface Picture {
  id: string;
  width: number;
  height: number;
  light: number;
  performer: Performer | null;
  part?: boolean;
}

export type PictureJob = "main" | "close" | "crop" | "wide" | "backup" | "room";

export interface Angle {
  id: string;
  job: PictureJob;
  why: string;
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil(p * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
}

export function pickPerformer(frames: PoseBox[][]): Performer | null {
  const allBoxes: { box: PoseBox; frame: number }[] = [];
  for (let i = 0; i < frames.length; i++) {
    for (const box of frames[i]) {
      if (box.bottom - box.top >= 0.08) {
        allBoxes.push({ box, frame: i });
      }
    }
  }

  if (allBoxes.length === 0) return null;

  allBoxes.sort((a, b) => a.box.top - b.box.top);

  const groups: { boxes: { box: PoseBox; frame: number }[] }[] = [];

  for (const item of allBoxes) {
    let joined = false;
    for (const group of groups) {
      const medX = median(group.boxes.map(b => b.box.x));
      const medTop = median(group.boxes.map(b => b.box.top));
      if (Math.abs(item.box.x - medX) <= 0.15 && Math.abs(item.box.top - medTop) <= 0.08) {
        group.boxes.push(item);
        joined = true;
        break;
      }
    }
    if (!joined) {
      groups.push({ boxes: [item] });
    }
  }

  const totalFrames = frames.length;
  const validGroups = groups.filter(g => {
    const distinctFrames = new Set(g.boxes.map(b => b.frame));
    return distinctFrames.size >= 0.4 * totalFrames;
  });

  if (validGroups.length === 0) return null;

  let bestGroup = validGroups[0];
  let minMedTop = median(bestGroup.boxes.map(b => b.box.top));
  for (let i = 1; i < validGroups.length; i++) {
    const medTop = median(validGroups[i].boxes.map(b => b.box.top));
    if (medTop < minMedTop) {
      minMedTop = medTop;
      bestGroup = validGroups[i];
    }
  }

  const boxesByFrame = new Map<number, { box: PoseBox; frame: number }>();
  for (const item of bestGroup.boxes) {
    const existing = boxesByFrame.get(item.frame);
    if (!existing || item.box.bottom > existing.box.bottom) {
      boxesByFrame.set(item.frame, item);
    }
  }

  const selectedBoxes = Array.from(boxesByFrame.values());
  if (selectedBoxes.length === 0) return null;

  const tops = selectedBoxes.map(b => b.box.top);
  const bottoms = selectedBoxes.map(b => b.box.bottom);
  const heights = selectedBoxes.map(b => b.box.bottom - b.box.top);

  const medTop = median(tops);
  const p80Bottom = percentile(bottoms, 0.8);
  const medHeight = median(heights);

  const wholeBodyCount = selectedBoxes.filter(b => b.box.low === "ankles").length;
  const wholeBody = wholeBodyCount >= selectedBoxes.length / 2;

  let bestFrame = selectedBoxes[0].frame;
  let minDiff = Math.abs(heights[0] - medHeight);
  for (let i = 1; i < selectedBoxes.length; i++) {
    const diff = Math.abs(heights[i] - medHeight);
    if (diff < minDiff) {
      minDiff = diff;
      bestFrame = selectedBoxes[i].frame;
    }
  }

  const height = Math.min(1, (p80Bottom - medTop) * 1.08);

  return {
    x: boxesByFrame.get(bestFrame)!.box.x,
    top: boxesByFrame.get(bestFrame)!.box.top,
    height,
    wholeBody,
    frame: bestFrame
  };
}

export function assignJobs(pictures: Picture[]): Angle[] {
  const seen = pictures.filter(p => p.performer !== null);
  const notSeen = pictures.filter(p => p.performer === null);

  const angles: Angle[] = [];
  const usedIds = new Set<string>();

  // Main
  let mainPic: Picture | null = null;
  const nonPartSeen = seen.filter(p => !p.part);
  const wholeBodySeen = nonPartSeen.filter(p => p.performer!.wholeBody);
  let candidatesForMain = wholeBodySeen.length > 0 ? wholeBodySeen : nonPartSeen;

  if (candidatesForMain.length === 0) {
    const wholeBodyAll = seen.filter(p => p.performer!.wholeBody);
    candidatesForMain = wholeBodyAll.length > 0 ? wholeBodyAll : seen;
  }

  if (candidatesForMain.length > 0) {
    let minDiff = Infinity;
    for (const p of candidatesForMain) {
      const diff = Math.abs(p.performer!.height - 0.55);
      if (diff < minDiff) {
        minDiff = diff;
        mainPic = p;
      }
    }
  }

  if (mainPic) {
    usedIds.add(mainPic.id);
    const why = mainPic.performer!.wholeBody
      ? "Shows all of you, at a comfortable size."
      : "The best view of you here, though your legs are often hidden.";
    angles.push({ id: mainPic.id, job: "main", why });
  }

  // Close
  const remainingSeen = seen.filter(p => !usedIds.has(p.id));
  let closePic: Picture | null = null;
  if (remainingSeen.length > 0) {
    let maxH = -1;
    for (const p of remainingSeen) {
      if (p.performer!.height > maxH) {
        maxH = p.performer!.height;
        closePic = p;
      }
    }
    if (closePic && closePic.performer!.height >= 0.45) {
      usedIds.add(closePic.id);
      const n = Math.round(closePic.performer!.height * 100);
      angles.push({ id: closePic.id, job: "close", why: `Biggest you get: you fill about ${n}% of the height.` });
    } else {
      closePic = null;
    }
  }

  // Others
  const otherSeen = seen.filter(p => !usedIds.has(p.id));
  for (const p of otherSeen) {
    const h = p.performer!.height;
    const res = p.height;
    let job: PictureJob;
    let why: string;

    if (h * res >= 500 && h < 0.45) {
      job = "crop";
      const minDim = Math.min(p.width, p.height);
      const resStr = minDim >= 2160 ? "4K" : `${minDim}p`;
      why = `Far away, but ${resStr} is big enough to crop in and stay sharp.`;
    } else if (p.performer!.wholeBody) {
      job = "wide";
      why = "Shows all of you with the stage around you.";
    } else {
      job = "backup";
      why = "Small or partly hidden: use it only to cover a gap.";
    }
    angles.push({ id: p.id, job, why });
  }

  // Room
  for (const p of notSeen) {
    angles.push({ id: p.id, job: "room", why: "You were not found in it: use it for the room." });
  }

  // Part
  for (const p of seen) {
    if (p.part) {
      const angle = angles.find(a => a.id === p.id);
      if (angle) {
        angle.why += " Covers only part of your set.";
      }
    }
  }

  // Darkest
  if (pictures.length >= 2) {
    let minLight = Infinity;
    let maxLight = -Infinity;
    let darkestPic: Picture | null = null;

    for (const p of pictures) {
      if (p.light < minLight) {
        minLight = p.light;
        darkestPic = p;
      }
      if (p.light > maxLight) {
        maxLight = p.light;
      }
    }

    if (darkestPic && minLight < 0.75 * maxLight) {
      const angle = angles.find(a => a.id === darkestPic!.id);
      if (angle) {
        angle.why += " Darkest of your angles.";
      }
    }
  }

  const jobOrder: PictureJob[] = ["main", "close", "crop", "wide", "backup", "room"];
  angles.sort((a, b) => jobOrder.indexOf(a.job) - jobOrder.indexOf(b.job));

  return angles;
}
