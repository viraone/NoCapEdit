import { useEditor } from "@/store/editorStore";
import { runCleanJob } from "@/lib/audio/cleanJob";
import { restoreOriginalAudio } from "@/lib/audio/cleanClips";
import { translateCaptionsNow } from "@/lib/chat/translateJob";
import { followPersonNow } from "@/lib/chat/followJob";
import { cutOutPictureNow } from "@/lib/chat/cutOutJob";
import { saveVersionNow, exportNow, openNow } from "@/lib/chat/finishJobs";
import { addPictureNow, addMusicNow } from "@/lib/chat/addFileJob";
import { addIntroPictureNow } from "@/lib/chat/introPictureJob";
import { trackOverlayNow } from "@/lib/chat/trackJob";
import { runToolNow, stopNow } from "@/lib/chat/runJobs";
import { postStoryNow, postReelNow } from "@/lib/chat/postJob";
import { pickOpeningNow } from "@/lib/chat/pickJob";
import { videoPrint } from "@/lib/chat/planChanges";
import { useMarkAsk } from "@/lib/watermark/markAsk";
import { finishSentenceNow } from "@/lib/chat/finishSentenceJob";
import { keepPartsNow } from "@/lib/chat/keepPartsJob";
import type { ActionChange } from "@/lib/chat/more";

export interface StepResult {
  summary: string;
  ok: boolean;
  reason?: string;
  /** The step was fine but had nothing to do (not a failure). */
  nothing?: boolean;
}

export const NOTHING_TO_DO_REASONS: readonly string[] = [
  "I found no ums or uhs in the captions.",
  "I found no long pauses.",
  "Every long pause there has people laughing, so I left them.",
  "That would not cut anything.",
  "That part was already cut.",
  "There is nothing to undo.",
  "The sentence is already whole there.",
  "The new captions do not have that mistake.",
];

export function blindFixReason(type: string, reason: string, madeCaptions: boolean): string {
  if (type !== "fix_caption" || !madeCaptions) {
    return reason;
  }
  if (reason.startsWith("No caption says") || reason.startsWith("No matching caption near that time")) {
    return "The new captions do not have that mistake.";
  }
  return reason;
}

export function isNothingToDo(reason: string | undefined): boolean {
  if (reason === undefined) {
    return false;
  }
  return (
    NOTHING_TO_DO_REASONS.includes(reason) ||
    reason.startsWith("The clip already ") ||
    reason.startsWith("No caption has the spelling ")
  );
}

export function doneHeader(
  results: readonly StepResult[],
  refusedUpfront: readonly string[],
  stopped: boolean
): string {
  const done = results.filter((r) => r.ok);
  const nothing = results.filter((r) => !r.ok && r.nothing === true);
  const failed = results.filter((r) => !r.ok && r.nothing !== true);
  const counted = results.length - nothing.length;
  const plural = (n: number) => (n === 1 ? "step" : "steps");

  if (stopped) {
    return `Stopped (${done.length} of ${counted} ${plural(counted)} done)`;
  }
  if (done.length === 0 && failed.length === 0 && nothing.length > 0) {
    return "Nothing to change";
  }
  if (done.length === 0) {
    return "Nothing was changed";
  }
  if (failed.length === 0 && refusedUpfront.length === 0) {
    return `Done (${done.length} ${plural(done.length)})`;
  }
  return `Done (${done.length} of ${counted} ${plural(counted)})`;
}

export function formatDoneMessage(
  results: readonly StepResult[],
  refusedUpfront: readonly string[],
  stopped: boolean
): string {
  const done = results.filter((r) => r.ok);
  const nothing = results.filter((r) => !r.ok && r.nothing === true);
  const failed = results.filter((r) => !r.ok && r.nothing !== true);

  const header = doneHeader(results, refusedUpfront, stopped) + ".";

  const sections: string[] = [header];

  if (done.length > 0) {
    sections.push("Done:\n" + done.map((r) => "- " + r.summary).join("\n"));
  }

  if (nothing.length > 0) {
    sections.push(
      "Nothing to do:\n" +
        nothing.map((r) => `- ${r.summary}: ${r.reason || "Nothing to do."}`).join("\n")
    );
  }

  const missed = [
    ...failed.map((r) => `- ${r.summary}: ${r.reason || "Could not be done."}`),
    ...refusedUpfront.map((r) => `- ${r}`),
  ];
  if (missed.length > 0) {
    sections.push("Not done:\n" + missed.join("\n"));
  }

  if (done.length > 0) {
    sections.push("Press Undo to take it all back.");
  }

  return sections.join("\n\n");
}

export async function runActionStep(
  action: ActionChange,
  signal: AbortSignal
): Promise<{ ok: boolean; reason?: string }> {
  const s = useEditor.getState();
  if (!s.project) {
    return { ok: false, reason: "No project is open." };
  }

  if (action.type === "clean_noise") {
    const clipIdSet = new Set(s.project.clips.map((c) => c.id));
    const ids = action.clipIds.filter((id) => clipIdSet.has(id));
    if (ids.length === 0) {
      return { ok: false, reason: "No matching clips to clean." };
    }
    return await runCleanJob(s.project, ids, signal);
  } else if (action.type === "original_sound") {
    const n = restoreOriginalAudio(action.clipIds);
    if (n > 0) {
      s.setNotice(n === 1 ? "Back to the original sound." : `Back to the original sound on ${n} clips.`);
    }
    return n > 0 ? { ok: true } : { ok: false, reason: "No cleaned sound to restore." };
  } else if (action.type === "translate_captions") {
    return await translateCaptionsNow(action.to);
  } else if (action.type === "follow_person") {
    return await followPersonNow(action.clipIds);
  } else if (action.type === "cut_out_picture") {
    await cutOutPictureNow(action.overlayId);
    return signal.aborted ? { ok: false, reason: "Stopped." } : { ok: true };
  } else if (action.type === "save_version") {
    await saveVersionNow(action.name);
    return { ok: true };
  } else if (action.type === "export_video") {
    await exportNow(action);
    return signal.aborted ? { ok: false, reason: "Stopped." } : { ok: true };
  } else if (action.type === "undo_last") {
    if (s.past.length === 0) {
      return { ok: false, reason: "There is nothing to undo." };
    }
    s.undo();
    return { ok: true };
  } else if (action.type === "remove_watermark") {
    if (typeof window === "undefined" || !window.nocapDesktop?.ffmpeg) {
      return { ok: false, reason: "Removing a watermark works in the desktop app only." };
    }
    useMarkAsk.getState().open(action.clipId, action.box);
    return { ok: true };
  } else if (action.type === "open") {
    openNow(action.what);
    return { ok: true };
  } else if (action.type === "add_picture") {
    return await addPictureNow(action, signal);
  } else if (action.type === "add_intro_picture") {
    const before = videoPrint(s.project);
    await addIntroPictureNow(action);
    const after = useEditor.getState().project;
    return after && videoPrint(after) !== before ? { ok: true } : { ok: false, reason: "No picture was chosen." };
  } else if (action.type === "add_music") {
    return await addMusicNow(action, signal);
  } else if (action.type === "stick_to_video") {
    await trackOverlayNow(action.overlayId);
    return signal.aborted ? { ok: false, reason: "Stopped." } : { ok: true };
  } else if (action.type === "run_tool") {
    runToolNow(action.what);
    return { ok: true };
  } else if (action.type === "stop_jobs") {
    stopNow();
    return { ok: true };
  } else if (action.type === "post_story") {
    postStoryNow(action);
    return { ok: true };
  } else if (action.type === "post_reel") {
    postReelNow(action);
    return { ok: true };
  } else if (action.type === "pick_opening") {
    pickOpeningNow(action);
    return { ok: true };
  } else if (action.type === "finish_sentence") {
    const result = await finishSentenceNow({
      targets: action.targets,
      signal,
      onProgress: (text) => {
        s.setNotice(text);
      },
      spell: action.spell,
    });
    if (signal.aborted) {
      return { ok: false, reason: "Stopped." };
    }
    if (result === null) {
      return { ok: true };
    }
    return { ok: false, reason: result };
  } else if (action.type === "keep_parts") {
    const result = await keepPartsNow({
      parts: action.parts,
      leaveOut: action.leaveOut,
      target: action.target,
      signal,
      onProgress: (text) => {
        s.setNotice(text);
      },
    });
    if (signal.aborted) {
      return { ok: false, reason: "Stopped." };
    }
    if (!result.ok) {
      return { ok: false, reason: result.reason };
    }
    s.setNotice(result.note);
    return { ok: true };
  }

  return { ok: false, reason: "Unknown action." };
}
