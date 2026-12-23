"use client";

import { useEffect, useState } from "react";
import { ModelPicker } from "@/components/chat/ModelPicker";
import { listOpenRouterModels, openRouterCredit, type OrList } from "@/lib/ai/openRouterCalls";
import { ADD_CREDIT_URL, creditLabel, outOfCredit, type OrCredit } from "@/lib/ai/openRouterAccount";
import { noteModelSees, recentModels, rememberModel } from "@/lib/ai/modelMemory";
import type { OrModel } from "@/lib/ai/openRouterModels";

export function OpenRouterPicker({ apiKey, value, onPick, picturesOnly }: {
  apiKey: string;
  value: string;
  onPick(model: OrModel): void;
  picturesOnly?: boolean;
}) {
  const [result, setResult] = useState<{ key: string; turn: number; list: OrList; credit: OrCredit | null } | null>(null);
  const [turn, setTurn] = useState(0);
  const [recents, setRecents] = useState<string[]>(() => recentModels());

  useEffect(() => {
    if (apiKey === "") {
      return;
    }
    let live = true;
    Promise.all([listOpenRouterModels(apiKey), openRouterCredit(apiKey)]).then(([list, credit]) => {
      if (live) {
        setResult({ key: apiKey, turn, list, credit });
      }
    }).catch(() => {
      // Both calls answer with a reason instead of failing; this is only a last guard against "loading" for ever.
      if (live) {
        setResult({ key: apiKey, turn, list: { ok: false, why: "OpenRouter could not be reached." }, credit: null });
      }
    });
    return () => {
      live = false;
    };
  }, [apiKey, turn]);

  const current = result !== null && result.key === apiKey && result.turn === turn ? result : null;
  const status = apiKey === "" ? "idle" : current === null ? "loading" : current.list.ok ? "ready" : "error";

  function handlePick(model: OrModel) {
    noteModelSees(model.id, model.pictures);
    rememberModel(model.id);
    setRecents(recentModels());
    onPick(model);
  }

  return (
    <div data-or-picker data-or-status={status} className="flex flex-col gap-2">
      {status === "loading" ? (
        <p data-or-loading className="text-[12px] text-coach-mute">Loading your models&hellip;</p>
      ) : null}
      {status === "error" && current !== null && !current.list.ok ? (
        <>
          <p data-or-error className="text-[12px] text-[#ffb4a8]">{current.list.why}</p>
          <button
            type="button"
            data-or-retry
            onClick={() => setTurn((n) => n + 1)}
            className="self-start rounded-lg border border-coach-line px-3 py-1.5 text-[12px] text-white hover:bg-white/5"
          >
            Try again
          </button>
        </>
      ) : null}
      {status === "ready" && current !== null && current.list.ok ? (() => {
        const list = current.list;
        const credit = current.credit;
        return (
          <>
            {credit !== null ? (
              <p
                data-or-credit
                data-or-out={outOfCredit(credit) ? "yes" : "no"}
                className={outOfCredit(credit) ? "text-[12px] text-[#ffcf7a]" : "text-[12px] text-coach-mute"}
              >
                {creditLabel(credit)}
                {outOfCredit(credit) ? (
                  <>
                    {" "}
                    <a
                      data-or-add-credit
                      href={ADD_CREDIT_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      Add credit
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}
            <p data-or-count className="text-[11px] text-coach-mute">
              {list.mine
                ? `Showing the ${list.models.length} models this key can use.`
                : `Showing all ${list.models.length} OpenRouter models.`}
            </p>
            <ModelPicker
              models={list.models}
              popular={list.popular}
              recents={recents}
              value={value}
              onPick={handlePick}
              picturesOnly={picturesOnly}
            />
          </>
        );
      })() : null}
    </div>
  );
}
