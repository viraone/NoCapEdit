"use client";
import { useSyncExternalStore, useCallback } from "react";
import { Upload, Trash2, Check, Square } from "lucide-react";
import { loadKey, subscribeKey } from "@/lib/ai/userKey";
import { useKeyUi } from "@/lib/ai/keyUiStore";
import { useMultiClip } from "@/lib/multiclip/store";
import { clock } from "@/lib/multiclip/words";
import { PanelHeader } from "@/components/ui/Panel";
import { CalmPanel, CalmGroup } from "@/components/ui/Calm";
import { FileDrop } from "@/components/ui/FileDrop";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { cx } from "@/lib/utils/cx";
import { MultiClipReport } from "./MultiClipReport";

const STEPS = ["Reading the sound", "Lining them up", "Finding the laughs", "Looking at the picture"];

export function MultiClipPanel() {
  const hasKey = useSyncExternalStore(
    subscribeKey,
    () => loadKey() !== null,
    () => false,
  );
  const clips = useMultiClip((s) => s.clips);
  const phase = useMultiClip((s) => s.phase);
  const step = useMultiClip((s) => s.step);
  const progress = useMultiClip((s) => s.progress);
  const error = useMultiClip((s) => s.error);
  const notice = useMultiClip((s) => s.notice);
  const lineUp = useMultiClip((s) => s.lineUp);
  const addFiles = useMultiClip((s) => s.addFiles);
  const remove = useMultiClip((s) => s.remove);
  const openReport = useMultiClip((s) => s.openReport);
  const stop = useMultiClip((s) => s.stop);
  const check = useMultiClip((s) => s.check);

  const onFiles = useCallback(
    (files: File[]) => {
      addFiles(files);
    },
    [addFiles],
  );

  const working = phase === "working";
  const full = clips.length >= 5;
  const canCheck = clips.length >= 3;
  const unmatched = lineUp?.unmatched ?? [];
  const unmatchedNames = unmatched
    .map((id) => clips.find((c) => c.id === id)?.name ?? id)
    .join(", ");

  return (
    <>
      <PanelHeader
        title="Multiple Clips"
        body={
          <>
            <p className="rf-read-note">Filmed your set from more than one place? Add 3 to 5 clips and the coach tells you which sound and which angles to use.</p>
          </>
        }
      />
      <CalmPanel>
        {!hasKey ? (
          <CalmGroup>
            <div className="rounded-lg border border-sys-gray4 bg-sys-gray5 p-3">
              <p className="rf-read-face text-[14px] font-semibold text-white">Needs your own AI key (for example Gemini)</p>
              <Button variant="primary" size="sm" className="mt-2 w-full" onClick={() => useKeyUi.getState().openWindow()}>
                Add your AI key
              </Button>
              <p className="rf-read-note mt-2">Your key is saved in this browser.</p>
            </div>
          </CalmGroup>
        ) : (
          <>
            {!working && !full && (
              <CalmGroup>
                <FileDrop accept="video/*" multiple onFiles={onFiles} className="rf-calm-drop">
                  <Upload size={18} className="text-label-2" />
                  <span className="text-[13px] font-semibold">Choose clips</span>
                </FileDrop>
                <p className="rf-read-note">Your videos stay on this computer. They are not saved or uploaded, so add them again after a reload.</p>
              </CalmGroup>
            )}
            {clips.length > 0 && (
              <CalmGroup>
                <ul className="space-y-1.5">
                  {clips.map((c) => (
                    <li key={c.id} className="flex items-center gap-2 rounded-md border border-sys-gray4 p-2">
                      {c.thumb ? (
                        <img src={c.thumb} alt="" className="h-10 w-14 shrink-0 rounded object-cover" />
                      ) : (
                        <div className="h-10 w-14 shrink-0 rounded bg-sys-gray4" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="rf-read-face truncate text-[14px] text-white">{c.name}</p>
                        {c.duration != null && (
                          <p className="text-[12px] tabular-nums text-white/70">{clock(c.duration)} · {c.height}p</p>
                        )}
                      </div>
                      {!working && (
                        <Button variant="ghost" size="iconSm" className="text-sys-red" aria-label={`Remove ${c.name}`} onClick={() => remove(c.id)}>
                          <Trash2 size={12} />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </CalmGroup>
            )}
            {!working && phase !== "done" && (
              <CalmGroup>
                <p className="rf-read-note">{clips.length} of 5 added</p>
                <Button variant="primary" size="md" className="w-full" disabled={!canCheck} onClick={() => void check()}>
                  Check my clips
                </Button>
                {!canCheck && <p className="rf-read-note">Add at least 3 clips.</p>}
              </CalmGroup>
            )}
            {working && (
              <CalmGroup>
                <ul className="space-y-2">
                  {STEPS.map((label, i) => (
                    <li key={label} className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        {i < step ? (
                          <Check size={14} className="text-sys-green" />
                        ) : (
                          <span className="inline-block h-3 w-3 rounded-full border border-sys-gray4" />
                        )}
                        <span className={cx("text-[14px]", i === step ? "text-white" : "text-white/70")}>{label}</span>
                      </div>
                      {i === step && <ProgressBar value={progress} />}
                    </li>
                  ))}
                </ul>
                <Button variant="outline" size="sm" className="mt-2" onClick={stop}>
                  <Square size={11} /> Stop
                </Button>
              </CalmGroup>
            )}
            {phase === "done" && (
              <CalmGroup>
                <Button variant="primary" size="md" className="w-full" onClick={openReport}>
                  Open the report
                </Button>
                {unmatched.length > 0 && <p className="rf-read-note">Not the same show: {unmatchedNames}</p>}
              </CalmGroup>
            )}
            {error && <CalmGroup><p className="rf-read-note rf-error">{error}</p></CalmGroup>}
            {notice && <CalmGroup><p className="rf-read-note">{notice}</p></CalmGroup>}
          </>
        )}
      </CalmPanel>
      <MultiClipReport />
    </>
  );
}
