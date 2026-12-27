export interface ReadyInput {
  duration: number;
  width: number;
  height: number;
  music: string | null;
  captionPercent: number | null;
  hidden: string[];
  watermarks: string | null;
  tiktok?: boolean;
  burnedCaptions?: boolean;
}

export interface ReadyItem {
  id: "music" | "watermark" | "length" | "shape" | "captions" | "hidden";
  label: string;
  level: "ok" | "look" | "warn";
  text: string;
}

export function readyCheck(input: ReadyInput): ReadyItem[] {
  const items: ReadyItem[] = [];

  // music
  if (input.music !== null) {
    items.push({
      id: "music",
      label: "Baked-in music",
      level: "warn",
      text: input.tiktok
        ? `"${input.music}" is part of the video. Leave it out and add music inside TikTok from its Commercial Music Library.`
        : `"${input.music}" is part of the video. If it is a well-known song, Instagram may mute it.`,
    });
  } else {
    items.push({
      id: "music",
      label: "Baked-in music",
      level: "ok",
      text: "No music was added in the editor. A song playing in the room cannot be detected here.",
    });
  }

  // watermark
  if (input.watermarks === null) {
    items.push({
      id: "watermark",
      label: "Watermarks",
      level: "look",
      text: "Not checked yet.",
    });
  } else if (input.watermarks === "") {
    items.push({
      id: "watermark",
      label: "Watermarks",
      level: "ok",
      text: "No other app's watermark was seen in the stills.",
    });
  } else {
    items.push({
      id: "watermark",
      label: "Watermarks",
      level: "warn",
      text: `Seen in the stills: ${input.watermarks}`,
    });
  }

  // length
  if (input.tiktok) {
    if (input.duration < 7) {
      items.push({
        id: "length",
        label: "Length",
        level: "look",
        text: "Under 7 seconds is short. Cat clips work best at 7 to 15 seconds.",
      });
    } else if (input.duration <= 30) {
      items.push({
        id: "length",
        label: "Length",
        level: "ok",
        text: `${Math.round(input.duration)} seconds.`,
      });
    } else if (input.duration <= 60) {
      items.push({
        id: "length",
        label: "Length",
        level: "look",
        text: `${Math.round(input.duration)} seconds — demos do best at 15 to 30 seconds.`,
      });
    } else {
      items.push({
        id: "length",
        label: "Length",
        level: "warn",
        text: "Over 60 seconds. Try cutting to the best 15 to 30 seconds.",
      });
    }
  } else {
    if (input.duration < 3) {
      items.push({
        id: "length",
        label: "Length",
        level: "warn",
        text: "Under 3 seconds is very short for a Reel.",
      });
    } else if (input.duration > 180) {
      items.push({
        id: "length",
        label: "Length",
        level: "warn",
        text: "Over 3 minutes: Instagram does not recommend Reels that long to people who do not follow you.",
      });
    } else if (input.duration > 90) {
      items.push({
        id: "length",
        label: "Length",
        level: "look",
        text: "Over 90 seconds: check that every part earns its place.",
      });
    } else {
      items.push({
        id: "length",
        label: "Length",
        level: "ok",
        text: `${Math.round(input.duration)} seconds.`,
      });
    }
  }

  // shape
  const ratio = input.width / input.height;
  if (Math.abs(ratio - 9 / 16) <= 0.01) {
    items.push({
      id: "shape",
      label: "Shape",
      level: "ok",
      text: "Full-screen 9:16.",
    });
  } else {
    items.push({
      id: "shape",
      label: "Shape",
      level: "warn",
      text: "Not 9:16: it will not fill the phone screen.",
    });
  }

  // captions
  if (input.captionPercent === null || input.captionPercent === 0) {
    if (input.burnedCaptions === true) {
      items.push({
        id: "captions",
        label: "Captions",
        level: "ok",
        text: "Burned-in captions seen on the video.",
      });
    } else {
      items.push({
        id: "captions",
        label: "Captions",
        level: "warn",
        text: "No captions. Many people watch with the sound off.",
      });
    }
  } else {
    const rounded = Math.round(input.captionPercent);
    items.push({
      id: "captions",
      label: "Captions",
      level: input.captionPercent < 50 ? "look" : "ok",
      text: `Captions cover ${rounded}% of the video.`,
    });
  }

  // hidden
  if (input.hidden.length === 0) {
    items.push({
      id: "hidden",
      label: input.tiktok ? "Text under TikTok's buttons" : "Text under Instagram's buttons",
      level: "ok",
      text: input.tiktok
        ? "No text sits under TikTok's buttons."
        : "No text sits under Instagram's buttons.",
    });
  } else {
    const extra = input.hidden.length > 1 ? ` (and ${input.hidden.length - 1} more)` : "";
    items.push({
      id: "hidden",
      label: input.tiktok ? "Text under TikTok's buttons" : "Text under Instagram's buttons",
      level: "warn",
      text: `${input.hidden[0]}${extra}`,
    });
  }

  return items;
}

export function readySummary(items: ReadyItem[]): string {
  const warnCount = items.filter((i) => i.level === "warn").length;
  if (warnCount > 0) {
    return warnCount === 1 ? "1 thing to fix" : `${warnCount} things to fix`;
  }
  const lookCount = items.filter((i) => i.level === "look").length;
  if (lookCount > 0) {
    return `Nothing to fix, ${lookCount} to look at`;
  }
  return "Ready to post";
}
