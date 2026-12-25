"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

export function MySpellingForm({ onAdd }: { onAdd: (from: string, to: string) => string | null }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const err = onAdd(from, to);
    if (typeof err === "string") {
      setError(err);
    } else {
      setFrom("");
      setTo("");
      setError(null);
    }
  };

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-1.5 items-center">
        <Input
          value={from}
          placeholder="Heard as"
          aria-label="The word as the captions write it"
          data-my-spelling-from
          className="max-sm:min-h-11"
          onChange={(e) => {
            setFrom(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
          }}
        />
        <Input
          value={to}
          placeholder="Should be"
          aria-label="How it should be spelled"
          data-my-spelling-to
          className="max-sm:min-h-11"
          onChange={(e) => {
            setTo(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="md"
          data-my-spelling-add
          className="max-sm:min-h-11"
          onClick={submit}
        >
          Add
        </Button>
      </div>
      {error !== null && (
        <p className="rf-read-note rf-error" data-my-spelling-error>
          {error}
        </p>
      )}
    </div>
  );
}
