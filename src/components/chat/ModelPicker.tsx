"use client";

import { useState } from "react";
import { Check, Search } from "lucide-react";
import { groupModels, priceLabel, searchModels, type OrModel } from "@/lib/ai/openRouterModels";

function Row({ m, on, onPick }: { m: OrModel; on: boolean; onPick(model: OrModel): void }) {
  const makerText = m.maker === "" ? m.id : m.maker;
  const priceClass = m.free ? "text-[#7ee2a8]" : "text-coach-mute";
  return (
    <button
      type="button"
      key={m.id}
      data-model-row={m.id}
      aria-pressed={on}
      onClick={() => onPick(m)}
      title={m.id}
      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5 ${on ? "bg-[#16233f] ring-1 ring-sys-blue" : ""}`}
    >
      <span className="w-4 shrink-0">
        {on ? <Check size={14} /> : null}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[13px] text-white truncate">{m.name}</span>
        <span className="block text-[11px] text-coach-mute truncate">{makerText}</span>
      </span>
      <span
        data-model-sees={m.pictures ? "yes" : "no"}
        className={`rounded-full px-2 py-0.5 text-[10px] whitespace-nowrap ${m.pictures ? "bg-[#12301f] text-[#7ee2a8]" : "bg-white/5 text-coach-mute"}`}
      >
        {m.pictures ? "Sees pictures" : "Words only"}
      </span>
      <span data-model-price className={`w-[150px] shrink-0 text-right text-[10px] ${priceClass}`}>
        {priceLabel(m)}
      </span>
    </button>
  );
}

export function ModelPicker({ models, popular, recents, value, onPick, picturesOnly }: {
  models: OrModel[];
  popular: string[];
  recents: string[];
  value: string;
  onPick(model: OrModel): void;
  picturesOnly?: boolean;
}) {
  const [query, setQuery] = useState("");
  const shown = picturesOnly ? models.filter((m) => m.pictures) : models;
  const searching = query.trim() !== "";

  let groups: { recent: OrModel[]; popular: OrModel[]; rest: OrModel[] } | null = null;
  let found: OrModel[] | null = null;
  if (searching) {
    found = searchModels(shown, query);
  } else {
    groups = groupModels(shown, recents, popular);
  }

  return (
    <div data-model-picker className="flex flex-col gap-1">
      <div className="flex items-center gap-2 rounded-lg border border-coach-line bg-black/30 px-2">
        <Search size={14} />
        <input
          type="search"
          data-model-search
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${shown.length} models by name or maker`}
          className="h-9 min-w-0 flex-1 bg-transparent text-[13px] text-white outline-none placeholder:text-coach-mute"
        />
      </div>
      <div className="max-h-[280px] overflow-y-auto pr-1">
        {searching ? (
          <>
            {found && found.length > 0 ? (
              <>
                {found.slice(0, 60).map((m) => (
                  <Row key={m.id} m={m} on={m.id === value} onPick={onPick} />
                ))}
                {found.length > 60 ? (
                  <p className="px-1 py-1 text-[11px] text-coach-mute">{`${found.length - 60} more. Keep typing.`}</p>
                ) : null}
              </>
            ) : (
              <p data-model-none className="px-1 py-1 text-[11px] text-coach-mute">No model matches.</p>
            )}
          </>
        ) : (
          <>
            {groups && groups.recent.length > 0 ? (
              <>
                <p data-model-group="recent" className="px-1 pt-2 pb-1 text-[10px] uppercase tracking-wide text-coach-mute">Recent</p>
                {groups.recent.map((m) => (
                  <Row key={m.id} m={m} on={m.id === value} onPick={onPick} />
                ))}
              </>
            ) : null}
            {groups && groups.popular.length > 0 ? (
              <>
                <p data-model-group="popular" className="px-1 pt-2 pb-1 text-[10px] uppercase tracking-wide text-coach-mute">Popular</p>
                {groups.popular.map((m) => (
                  <Row key={m.id} m={m} on={m.id === value} onPick={onPick} />
                ))}
              </>
            ) : null}
            {groups && groups.rest.length > 0 ? (
              <>
                <p data-model-group="all" className="px-1 pt-2 pb-1 text-[10px] uppercase tracking-wide text-coach-mute">All models</p>
                {groups.rest.slice(0, 40).map((m) => (
                  <Row key={m.id} m={m} on={m.id === value} onPick={onPick} />
                ))}
                {groups.rest.length > 40 ? (
                  <p className="px-1 py-1 text-[11px] text-coach-mute">{`${groups.rest.length - 40} more. Type to search.`}</p>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
