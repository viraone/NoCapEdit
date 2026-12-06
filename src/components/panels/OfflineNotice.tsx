"use client";
import { useState } from "react";
import { useEditor } from "@/store/editorStore";
import { reconnectAsset, relinkAsset } from "@/lib/storage/relink";
import { Button } from "@/components/ui/Button";

export function OfflineNotice({ assetId, name, reason }: { assetId: string; name: string; reason: "permission" | "missing" }) {
  const [currentReason, setCurrentReason] = useState<"permission" | "missing">(reason);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const allowAccess = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await reconnectAsset(assetId);
      if (result.ok) {
        useEditor.getState().assetReconnected(assetId, result.file);
      } else if (result.reason === "permission") {
        setMessage("Not allowed yet. Press Allow access and choose Allow.");
      } else if (result.reason === "missing") {
        setCurrentReason("missing");
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const findFile = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await relinkAsset(assetId);
      if (result.ok) {
        useEditor.getState().assetReconnected(assetId, result.file);
      } else if (result.reason === "different") {
        setMessage("That is a different file: the name or size doesn't match.");
      } else if (result.reason === "not-linked") {
        setMessage("This clip can't be reconnected.");
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-1.5">
      <p className="rf-read-note rf-error whitespace-pre-wrap">
        {currentReason === "permission"
          ? "This big video stays on your computer, so the browser needs your OK to open it again."
          : `Can't find ${name}. It may have been moved, renamed or deleted.`}
      </p>
      {message && <p className="rf-read-note rf-error whitespace-pre-wrap">{message}</p>}
      {currentReason === "permission" ? (
        <Button variant="secondary" size="xs" onClick={allowAccess} disabled={busy}>
          Allow access
        </Button>
      ) : (
        <Button variant="secondary" size="xs" onClick={findFile} disabled={busy}>
          Find the file
        </Button>
      )}
    </div>
  );
}
