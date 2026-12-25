"use client";

import { useEffect, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { useMySpellings } from "@/lib/captions/mySpellingsStore";
import { applyMySpellings } from "@/lib/captions/mySpellings";
import { CalmRow } from "@/components/ui/Calm";
import { Toggle } from "@/components/ui/Toggle";
import { Button } from "@/components/ui/Button";
import { MySpellingForm } from "./MySpellingForm";

export function MySpellingsSection() {
  const value = useMySpellings((s) => s.value);
  const load = useMySpellings((s) => s.load);
  const add = useMySpellings((s) => s.add);
  const remove = useMySpellings((s) => s.remove);
  const setClock = useMySpellings((s) => s.setClock);

  const cueCount = useEditor((s) => s.project?.cues.length ?? 0);
  const update = useEditor((s) => s.update);

  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = (from: string, to: string) => {
    setNote(null);
    return add(from, to);
  };

  const handleRemove = (from: string) => {
    setNote(null);
    remove(from);
  };

  const handleSetClock = (on: boolean) => {
    setNote(null);
    setClock(on);
  };

  const fixNow = () => {
    const cues = useEditor.getState().project?.cues ?? [];
    const r = applyMySpellings(cues, value);
    if (r.changed === 0) {
      setNote("The captions already follow your list.");
    } else {
      update((p) => {
        p.cues = r.cues;
      });
      setNote(`Fixed ${r.changed} place${r.changed === 1 ? "" : "s"} in the captions. Undo puts them back.`);
    }
  };

  const n = value.list.length;
  const summary = n > 0 ? `${n} saved` : "Words the captions get wrong";

  return (
    <CalmRow id="subs-spellings" title="My spellings" summary={summary}>
      <div className="space-y-2" data-my-spellings>
        <p className="rf-read-note">
          Type a word the way the captions write it and how it should be spelled. Your spelling is used every time captions are made, on every video.
        </p>

        {value.list.map((entry) => (
          <div
            key={entry.from}
            data-my-spelling-row
            className="flex items-center gap-1.5 text-[13px]"
          >
            <span className="min-w-0 flex-1 truncate text-label-2">{entry.from}</span>
            <ArrowRight size={14} aria-hidden className="shrink-0 text-label-3" />
            <span className="min-w-0 flex-1 truncate text-white">{entry.to}</span>
            <button
              type="button"
              data-my-spelling-remove
              aria-label={`Remove ${entry.from}`}
              title="Remove"
              className="shrink-0 rounded-md p-1 text-label-2 hover:text-white max-sm:min-h-11 max-sm:min-w-11"
              onClick={() => handleRemove(entry.from)}
            >
              <X size={14} aria-hidden />
            </button>
          </div>
        ))}

        <MySpellingForm onAdd={handleAdd} />

        <div data-my-spelling-clock>
          <Toggle
            checked={value.clock}
            onChange={handleSetClock}
            label="Write clock times as 1:47"
            description="Captions often write 1.47 or 1 .47. Leave it off if your videos say numbers like 1.47."
          />
        </div>

        <Button
          type="button"
          variant="outline"
          size="md"
          className="w-full max-sm:min-h-11"
          data-my-spelling-fix-now
          disabled={cueCount === 0 || (value.list.length === 0 && !value.clock)}
          onClick={fixNow}
        >
          Fix the captions now
        </Button>

        {note !== null && (
          <p className="rf-read-note rf-ok" data-my-spelling-note>
            {note}
          </p>
        )}
      </div>
    </CalmRow>
  );
}
