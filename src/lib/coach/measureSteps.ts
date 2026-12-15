export type StepState = "done" | "now" | "todo" | "skipped";
export type StepRow = { key: string; label: string; state: StepState };

// The steps, in order. tiktok=false has no watch steps.
// keys: "opening", "watch", "listen", "about", "ai"   (tiktok)
// keys: "opening", "ai"                              (not tiktok)
export function stepKeys(tiktok: boolean): string[] {
  if (tiktok) return ["opening", "watch", "listen", "about", "ai"];
  return ["opening", "ai"];
}

// Which step is running right now, as an index into stepKeys(tiktok).
//  status "idle" or "error" -> -1
//  status "done" -> stepKeys(tiktok).length  (past the last step)
//  status "asking" -> index of "ai"
//  status "measuring": if tiktok and watchStep starts with "Watching" -> index of "watch";
//    starts with "Listening" -> "listen"; starts with "Working" -> "about"; anything else (null too) -> 0 ("opening")
//  When tiktok is false, watchStep is ignored.
export function stepAt(s: { status: string; watchStep: string | null; tiktok: boolean }): number {
  const keys = stepKeys(s.tiktok);
  if (s.status === "idle" || s.status === "error") return -1;
  if (s.status === "done") return keys.length;
  if (s.status === "asking") return keys.indexOf("ai");
  
  // status is "measuring"
  if (s.tiktok && s.watchStep) {
    if (s.watchStep.startsWith("Watching")) return keys.indexOf("watch");
    if (s.watchStep.startsWith("Listening")) return keys.indexOf("listen");
    if (s.watchStep.startsWith("Working") || s.watchStep.startsWith("Looking closer")) return keys.indexOf("about");
  }
  return 0; // "opening"
}

// The rows to draw. `reached` is the furthest index stepAt() has returned during this run (the caller keeps the maximum, because watchStep goes back to null after the watch steps and the list must never go backwards).
// Row i: i < reached -> "done"; i === reached -> "now"; i > reached -> "todo".
// reached < 0 -> every row "todo". reached >= number of steps -> every row "done",
//   EXCEPT when hasAi is false: then the "ai" row is "skipped".
// Labels depend on the state (ai is the helper's name, e.g. "Mac Studio"; if ai is "" use "The AI"):
//  opening: todo "Measure the opening" | now "Measuring the opening on this computer…" | done "Measured the opening"
//  watch:   todo "Watch the whole video" | now "Watching the whole video…" | done "Watched the whole video"
//  listen:  todo "Listen to what is said" | now "Listening to what is said…" | done "Listened to what is said"
//  about:   todo "Work out what it is about" | now "Working out what it is about…" | done "Worked out what it is about"
//  ai:      todo "<ai> looks at the opening" | now "<ai> is looking at the opening…" | done "<ai> looked at the opening" | skipped "No answer from <ai>"
// (the … is the single character U+2026)
export function measureSteps(s: { tiktok: boolean; reached: number; ai: string; hasAi: boolean }): StepRow[] {
  const keys = stepKeys(s.tiktok);
  const aiName = s.ai === "" ? "The AI" : s.ai;
  const total = keys.length;

  return keys.map((key, i) => {
    let state: StepState;
    if (s.reached < 0) {
      state = "todo";
    } else if (i < s.reached) {
      state = "done";
    } else if (i === s.reached) {
      state = "now";
    } else {
      state = "todo";
    }

    // Special case: reached >= total means everything is done, except ai if hasAi is false
    if (s.reached >= total) {
      if (key === "ai" && !s.hasAi) {
        state = "skipped";
      } else {
        state = "done";
      }
    }

    let label = "";
    if (key === "opening") {
      if (state === "todo") label = "Measure the opening";
      else if (state === "now") label = "Measuring the opening on this computer\u2026";
      else if (state === "done") label = "Measured the opening";
    } else if (key === "watch") {
      if (state === "todo") label = "Watch the whole video";
      else if (state === "now") label = "Watching the whole video\u2026";
      else if (state === "done") label = "Watched the whole video";
    } else if (key === "listen") {
      if (state === "todo") label = "Listen to what is said";
      else if (state === "now") label = "Listening to what is said\u2026";
      else if (state === "done") label = "Listened to what is said";
    } else if (key === "about") {
      if (state === "todo") label = "Work out what it is about";
      else if (state === "now") label = "Working out what it is about\u2026";
      else if (state === "done") label = "Worked out what it is about";
    } else if (key === "ai") {
      if (state === "todo") label = `${aiName} looks at the opening`;
      else if (state === "now") label = `${aiName} is looking at the opening\u2026`;
      else if (state === "done") label = `${aiName} looked at the opening`;
      else if (state === "skipped") label = `No answer from ${aiName}`;
    }

    return { key, label, state };
  });
}

// "2 of 5 checks pass" from a verdict's lists. total 0 -> "".
export function passLine(good: number, bad: number): string {
  const total = good + bad;
  if (total === 0) return "";
  return `${good} of ${total} checks pass`;
}
