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
import { useMarkAsk } from "@/lib/watermark/markAsk";
import { finishSentenceNow } from "@/lib/chat/finishSentenceJob";
import { keepPartsNow } from "@/lib/chat/keepPartsJob";
import type { ActionChange } from "@/lib/chat/more";

export function doActions(actions: readonly ActionChange[]): void {
  const s = useEditor.getState();
  if (!s.project) {
    return;
  }

  for (const action of actions) {
    if (action.type === "clean_noise") {
      const clipIdSet = new Set(s.project.clips.map((c) => c.id));
      const ids = action.clipIds.filter((id) => clipIdSet.has(id));
      if (ids.length > 0) {
        void runCleanJob(s.project, ids);
      }
    } else if (action.type === "original_sound") {
      const n = restoreOriginalAudio(action.clipIds);
      s.setNotice(n === 1 ? "Back to the original sound." : `Back to the original sound on ${n} clips.`);
    } else if (action.type === "translate_captions") {
      void translateCaptionsNow(action.to);
    } else if (action.type === "follow_person") {
      void followPersonNow(action.clipIds);
    } else if (action.type === "cut_out_picture") {
      void cutOutPictureNow(action.overlayId);
    } else if (action.type === "save_version") {
      void saveVersionNow(action.name);
    } else if (action.type === "export_video") {
      void exportNow(action);
    } else if (action.type === "undo_last") {
      if (s.past.length === 0) {
        s.setNotice("There is nothing to undo.");
      } else {
        s.undo();
      }
    } else if (action.type === "remove_watermark") {
      if (typeof window === "undefined" || !window.nocapDesktop?.ffmpeg) {
        s.setNotice("Removing a watermark works in the desktop app only.");
      } else {
        useMarkAsk.getState().open(action.clipId, action.box);
      }
    } else if (action.type === "open") {
      openNow(action.what);
    } else if (action.type === "add_picture") {
      void addPictureNow(action);
    } else if (action.type === "add_intro_picture") {
      void addIntroPictureNow(action);
    } else if (action.type === "add_music") {
      void addMusicNow(action);
    } else if (action.type === "stick_to_video") {
      void trackOverlayNow(action.overlayId);
    } else if (action.type === "run_tool") {
      runToolNow(action.what);
    } else if (action.type === "stop_jobs") {
      stopNow();
    } else if (action.type === "post_story") {
      postStoryNow(action);
    } else if (action.type === "post_reel") {
      postReelNow(action);
    } else if (action.type === "pick_opening") {
      pickOpeningNow(action);
    } else if (action.type === "finish_sentence") {
      const controller = new AbortController();
      void finishSentenceNow({
        targets: action.targets,
        signal: controller.signal,
        onProgress: (text) => {
          s.setNotice(text);
        },
        spell: action.spell,
      }).then((result) => {
        if (result !== null) {
          s.setNotice(result);
        }
      });
    } else if (action.type === "keep_parts") {
      const controller = new AbortController();
      void keepPartsNow({
        parts: action.parts,
        leaveOut: action.leaveOut,
        target: action.target,
        signal: controller.signal,
        onProgress: (text) => {
          s.setNotice(text);
        },
      }).then((result) => {
        s.setNotice(result.ok ? result.note : result.reason);
      });
    }
  }
}
