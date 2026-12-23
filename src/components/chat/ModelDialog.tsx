"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { OpenRouterPicker } from "@/components/chat/OpenRouterPicker";
import { useModelUi } from "@/lib/ai/modelUiStore";
import { useKeyUi } from "@/lib/ai/keyUiStore";
import { loadKey } from "@/lib/ai/userKey";
import { saveSharedKey } from "@/lib/ai/sharedKey";
import { pictureModel, setPictureModel } from "@/lib/ai/modelMemory";

export function ModelDialog() {
  const open = useModelUi((s) => s.open);
  const pictures = useModelUi((s) => s.pictures);
  const hide = useModelUi((s) => s.hide);
  if (!open) return null;
  return (
    <Modal open={open} onClose={hide} title="Pick a model" width="max-w-lg">
      <ModelDialogBody startPictures={pictures} onDone={hide} />
    </Modal>
  );
}

function ModelDialogBody({ startPictures, onDone }: { startPictures: boolean; onDone(): void }) {
  const [saved] = useState(() => loadKey());
  const [side, setSide] = useState<"all" | "pictures">(startPictures ? "pictures" : "all");
  const [picModel, setPicModel] = useState<string | null>(() => pictureModel());
  const [why, setWhy] = useState("");

  if (saved === null || saved.company !== "openrouter") {
    return (
      <div data-model-dialog className="flex flex-col gap-3">
        <p data-model-not-or className="text-[12px] text-coach-mute">
          Picking from a list works with an OpenRouter key. Open the AI key window to change the company, key or model.
        </p>
        <button
          type="button"
          data-model-open-key
          className="rounded-lg px-3 py-1.5 text-[12px] bg-white/10 text-white"
          onClick={() => {
            onDone();
            useKeyUi.getState().openWindow();
          }}
        >
          Open the AI key window
        </button>
      </div>
    );
  }

  function pickMain(m: { id: string; pictures: boolean }) {
    const ok = saveSharedKey({ company: "openrouter", key: saved!.key, model: m.id, pictures: saved!.pictures });
    if (ok) {
      onDone();
    } else {
      setWhy("That model could not be saved.");
    }
  }

  function pickPicture(m: { id: string; pictures: boolean }) {
    setPictureModel(m.id);
    setPicModel(m.id);
    onDone();
  }

  return (
    <div data-model-dialog className="flex flex-col gap-3">
      <div className="flex gap-2">
        <button
          type="button"
          data-model-side="all"
          aria-pressed={side === "all"}
          className={`rounded-lg px-3 py-1.5 text-[12px] ${side === "all" ? "bg-white/10 text-white" : "text-coach-mute hover:text-white"}`}
          onClick={() => setSide("all")}
        >
          For everything
        </button>
        <button
          type="button"
          data-model-side="pictures"
          aria-pressed={side === "pictures"}
          className={`rounded-lg px-3 py-1.5 text-[12px] ${side === "pictures" ? "bg-white/10 text-white" : "text-coach-mute hover:text-white"}`}
          onClick={() => setSide("pictures")}
        >
          For picture jobs
        </button>
      </div>
      {side === "all" && (
        <>
          <p data-model-current className="text-[12px] text-coach-mute">In use: {saved.model}</p>
          <OpenRouterPicker apiKey={saved.key} value={saved.model} onPick={pickMain} />
        </>
      )}
      {side === "pictures" && (
        <>
          <p className="text-[12px] text-coach-mute">
            The cover pick and the Hook Report&apos;s picture check send pictures. Pick a model that sees pictures for those jobs, or leave this empty to use the same model as everything else.
          </p>
          <p data-picture-model className="text-[12px] text-white">
            {picModel !== null ? `Picture jobs use: ${picModel}` : "Picture jobs use the same model as everything else."}
          </p>
          {picModel !== null && (
            <button
              type="button"
              data-picture-model-clear
              className="rounded-lg px-3 py-1.5 text-[12px] text-coach-mute hover:text-white"
              onClick={() => {
                setPictureModel(null);
                setPicModel(null);
              }}
            >
              Use the same model
            </button>
          )}
          <OpenRouterPicker apiKey={saved.key} value={picModel ?? ""} picturesOnly onPick={pickPicture} />
        </>
      )}
      {why !== "" && (
        <p data-model-why className="text-[12px] text-[#ffb4a8]">{why}</p>
      )}
    </div>
  );
}
