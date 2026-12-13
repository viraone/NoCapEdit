import { engine } from "@/lib/playback/engine";
import { useEditor } from "@/store/editorStore";

// The store's setPlaying only flips a flag: the engine is what really plays.
export const PLAYER = {
  getState: () => ({ ...useEditor.getState(), setPlaying: (on: boolean) => (on ? engine.play() : engine.pause()) }),
  subscribe: useEditor.subscribe,
};

