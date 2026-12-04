"use client";

import { Button } from "@/components/ui/Button";
import { useKeyUi } from "@/lib/ai/keyUiStore";
import { companyById } from "@/lib/ai/keyProviders";
import { companyOfChoice, ownReelsKey } from "@/lib/ai/sharedKey";
import type { AiSettings } from "@/lib/edit/aiHighlights";
import type { SavedKey } from "@/lib/ai/userKey";

export function SharedKeyField({ settings, saved }: { settings: AiSettings; saved: SavedKey | null }) {
  const company = companyOfChoice(settings);
  if (company === null) return null;
  const name = companyById(company)?.name ?? company;

  if (saved?.company === company) {
    return (
      <div data-shared-key-field="shared" className="space-y-1.5">
        <p className="rf-read-note">
          Using your {name} key saved in this browser.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => useKeyUi.getState().openWindow()}
        >
          Change or remove
        </Button>
      </div>
    );
  }

  const reelsKey = ownReelsKey(settings);
  if (reelsKey) {
    return (
      <div data-shared-key-field="old" className="space-y-1.5">
        <p className="rf-read-note">
          Reels is using an older {name} key that was saved just for Reels. Add one key to use it in all the AI tools instead.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => useKeyUi.getState().openWindow()}
        >
          Replace with one AI key
        </Button>
      </div>
    );
  }

  return (
    <div data-shared-key-field="none" className="space-y-1.5">
      <p className="rf-read-note">
        No {name} key yet.
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => useKeyUi.getState().openWindow()}
      >
        Add your AI key
      </Button>
    </div>
  );
}
