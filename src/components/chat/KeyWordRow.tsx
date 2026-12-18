"use client";
import { create } from "zustand";
import { useEditor } from "@/store/editorStore";
import { bareWord, keyWordIndex } from "@/lib/captions/keyWord";
import { whileBusy } from "@/lib/utils/busy";

type DesktopKeyWords = {
  nocapDesktop?: {
    caption?: {
      keyWords?: (
        texts: string[]
      ) => Promise<{ words: ({ text: string; index: number } | null)[]; by: string }>;
    };
  };
};

type KeyWordStatus = {
  asking: boolean;
  projectId: string | null;
  status: string | null;
  error: boolean;
  setAsking: (asking: boolean, projectId: string | null) => void;
  setStatus: (status: string | null, error: boolean) => void;
};

const useKeyWordStatus = create<KeyWordStatus>((set) => ({
  asking: false,
  projectId: null,
  status: null,
  error: false,
  setAsking: (asking, projectId) => set({ asking, projectId }),
  setStatus: (status, error) => set({ status, error }),
}));

export function KeyWordRow({
  cueId,
  draft,
  isTranslated,
  onBeforeChange,
}: {
  cueId: string;
  draft: string;
  isTranslated: boolean;
  onBeforeChange: () => void;
}) {
  const project = useEditor((s) => s.project);
  const asking = useKeyWordStatus((s) => s.asking);
  const statusProjectId = useKeyWordStatus((s) => s.projectId);
  const status = useKeyWordStatus((s) => s.status);
  const statusError = useKeyWordStatus((s) => s.error);

  if (!project) return null;
  const cue = project.cues.find((c) => c.id === cueId);
  if (!cue) return null;

  const field = isTranslated ? "translatedText" : "text";
  const tokens = draft.split(/\s+/).filter((t) => t.length > 0);
  const pressedIndex = keyWordIndex(tokens, cue.keyWord);
  const anyKeyWord = project.cues.some((c) => c.keyWord);
  const desktop =
    typeof window !== "undefined"
      ? (window as unknown as DesktopKeyWords).nocapDesktop?.caption?.keyWords
      : undefined;
  const captionCount = project.cues.length;
  const showStatus = status !== null && statusProjectId === project.id;

  const toggleWord = (i: number) => {
    onBeforeChange();
    useEditor.getState().update((p) => {
      const c = p.cues.find((c) => c.id === cueId);
      if (!c) return;
      if (i === pressedIndex) {
        c.keyWord = null;
      } else {
        c.keyWord = { text: bareWord(tokens[i]), index: i };
      }
    });
  };

  const clearAll = () => {
    useKeyWordStatus.getState().setStatus(null, false);
    useEditor.getState().update((p) => {
      p.cues.forEach((c) => {
        c.keyWord = null;
      });
    });
  };

  const runAi = async () => {
    onBeforeChange();
    const store = useEditor.getState();
    const currentProject = store.project;
    if (!currentProject || !desktop) return;
    const projectId = currentProject.id;
    const sent = currentProject.cues.map((c) => ({
      id: c.id,
      text: (c[field as "text" | "translatedText"] ?? c.text) as string,
    }));
    const setAsking = useKeyWordStatus.getState().setAsking;
    const setStatus = useKeyWordStatus.getState().setStatus;
    setAsking(true, projectId);
    setStatus(null, false);
    try {
      const answers = await whileBusy(async () => {
        const collected: ({ text: string; index: number } | null)[] = [];
        let by = "";
        for (let i = 0; i < sent.length; i += 100) {
          const group = sent.slice(i, i + 100);
          const res = await desktop(group.map((s) => s.text));
          collected.push(...res.words);
          by = res.by;
        }
        return { collected, by };
      });
      if (useEditor.getState().project?.id !== projectId) return;
      let picked = 0;
      useEditor.getState().update((p) => {
        answers.collected.forEach((word, i) => {
          if (!word) return;
          const c = p.cues.find((c) => c.id === sent[i].id);
          if (!c) return;
          const shown = (c[field as "text" | "translatedText"] ?? c.text) as string;
          if (shown !== sent[i].text) return;
          c.keyWord = word;
          picked++;
        });
      });
      setStatus(`Picked ${picked} ${picked === 1 ? "word" : "words"} (${answers.by})`, false);
    } catch (e) {
      const message =
        e instanceof Error
          ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "")
          : String(e);
      setStatus(message, true);
    } finally {
      setAsking(false, projectId);
    }
  };

  return (
    <div data-testid="caption-key-row" className="mt-1 text-[12px]">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-coach-mute">Key word</span>
        {tokens.map((token, i) => (
          <button
            key={i}
            type="button"
            data-testid={`caption-key-word-${i}`}
            aria-pressed={i === pressedIndex}
            className={`rounded px-1.5 py-0.5 ${
              i === pressedIndex ? "bg-sys-blue text-white" : "bg-coach-raise text-white"
            }`}
            onClick={() => toggleWord(i)}
          >
            {token}
          </button>
        ))}
      </div>
      {desktop && (
        <div className="mt-1">
          <button
            type="button"
            data-testid="caption-key-ai"
            className="rounded border border-coach-edge bg-coach-raise px-2 py-0.5 text-white disabled:opacity-50"
            disabled={asking}
            onClick={runAi}
          >
            {asking
              ? "Asking…"
              : captionCount === 1
                ? "Let AI pick"
                : `Let AI pick (all ${captionCount})`}
          </button>
          {showStatus && (
            <p
              data-testid="caption-key-status"
              className={`mt-1 ${statusError ? "text-red-500" : "text-white"}`}
            >
              {status}
            </p>
          )}
          <p className="mt-1 text-[10px] text-coach-mute">
            Sends the caption text to your Mac Studio, or DeepSeek if it is off.
          </p>
        </div>
      )}
      {anyKeyWord && (
        <button
          type="button"
          data-testid="caption-key-clear"
          className="mt-1 rounded border border-coach-edge bg-coach-raise px-2 py-0.5 text-white"
          onClick={clearAll}
        >
          Clear all
        </button>
      )}
    </div>
  );
}
