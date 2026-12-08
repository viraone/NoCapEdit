"use client";
import { useState } from "react";
import { useEditor } from "@/store/editorStore";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { keepThisTab, openOtherTab } from "@/store/otherTab";

export function OtherTabDialog() {
  const otherTab = useEditor((s) => s.otherTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!otherTab) return null;

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={() => {}} title="This project changed in another tab" required>
      <div data-other-tab>
        <p className="text-[13px] leading-relaxed text-label-2">
          This tab has stopped saving so it cannot overwrite that work. The version you don&apos;t pick is kept under Project, then Saved versions.
        </p>
        {error && (
          <p role="alert" className="mt-2 whitespace-pre-wrap text-[12px] text-sys-red">
            {error}
          </p>
        )}
        <div className="mt-4 flex flex-col gap-2">
          <Button autoFocus variant="primary" size="md" disabled={busy} onClick={() => void run(openOtherTab)} data-other-tab-open>
            Open the newer version
          </Button>
          <Button variant="secondary" size="md" disabled={busy} onClick={() => void run(keepThisTab)} data-other-tab-keep>
            Keep this tab&apos;s version
          </Button>
        </div>
      </div>
    </Modal>
  );
}
