import { engine } from "@/lib/playback/engine";
import { useEditor } from "@/store/editorStore";
import { rangeStep, type RangeStep } from "./rangeStep";

export { rangeStep, type RangeStep };

let cancelCurrent: (() => void) | null = null;

/** Seeks to `from`, plays, and stops (or loops) per rangeStep. Returns a cancel function that stops watching WITHOUT pausing. */
export function playRange(from: number, to: number, loop: boolean): () => void {
  if (from >= to) {
    return () => {};
  }

  if (cancelCurrent) {
    cancelCurrent();
  }

  useEditor.getState().seek(from);
  engine.play();

  let unsub: (() => void) | null = null;
  let started = false;

  const cancel = () => {
    if (unsub) {
      unsub();
      unsub = null;
    }
    if (cancelCurrent === cancel) {
      cancelCurrent = null;
    }
  };

  unsub = useEditor.subscribe((state) => {
    if (!unsub) return;

    if (state.isPlaying) {
      started = true;
    } else if (started) {
      cancel();
      return;
    }

    if (!state.isPlaying) return;

    const step = rangeStep(state.currentTime, from, to, loop);
    if (step === "pause") {
      engine.pause();
      cancel();
      return;
    }
    if (typeof step === "object") {
      useEditor.getState().seek(step.seek);
    }
  });

  cancelCurrent = cancel;
  return cancel;
}
