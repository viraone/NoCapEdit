"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { useSharedKey } from "@/components/ai/useSharedKey";
import { useRecap } from "@/lib/recap/recapStore";
import { useEditor } from "@/store/editorStore";
import { companyById } from "@/lib/ai/keyProviders";

export function NameMoments() {
  const { website, saved } = useSharedKey();
  const laughs = useRecap((s) => s.laughs);
  const titles = useRecap((s) => s.titles);
  const naming = useRecap((s) => s.naming);
  const namingError = useRecap((s) => s.namingError);
  const nameClips = useRecap((s) => s.nameClips);

  const project = useEditor((s) => s.project);
  const cues = project?.cues ?? [];
  const hasCues = cues.length > 0;

  // Clear error when key changes
  useEffect(() => {
    if (website) useRecap.setState({ namingError: null });
  }, [saved?.company, saved?.key, website]);

  if (!website || !saved) return null;
  if (!laughs || laughs.length === 0) return null;

  const allTitled = laughs.every((laugh) => titles[laugh.id]);
  if (allTitled) return null;

  const name = companyById(saved.company)?.name ?? saved.company;
  const isNaming = !!naming;

  return (
    <div data-recap-name-moments className="space-y-1.5">
      <Button
        variant="outline"
        size="bar"
        className="w-full"
        data-recap-name-button
        onClick={() => void nameClips()}
        disabled={isNaming || !hasCues}
      >
        {isNaming
          ? `Asking ${name}… ${naming.done} of ${naming.total}`
          : `Name the moments with ${name}`}
      </Button>

      {namingError && <p className="rf-read-note rf-error">{namingError}</p>}

      <p className="text-[14px] text-label-2">
        Sends the words of these moments to {name}. You are billed by them.
      </p>

      {!hasCues && (
        <p className="text-[14px] text-label-2">Add captions in Subtitles first.</p>
      )}
    </div>
  );
}
