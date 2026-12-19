"use client";

import { useState } from "react";
import { rulesOffFor, rulesOffEverywhere, allowForProject, turnOffEverywhere, turnOn } from "@/lib/coach/ruleAllow";
import type { RuleId } from "@/lib/coach/ruleCheck";

export function useRuleGuard(projectId: string | undefined): {
  off: RuleId[];
  everywhere: RuleId[];
  allow: (ids: RuleId[]) => void;
  future: (ids: RuleId[]) => void;
  turnOn: (id: RuleId) => void;
} {
  const [, setVersion] = useState(0);
  const [lastProjectId, setLastProjectId] = useState(projectId);

  if (lastProjectId !== projectId) {
    setLastProjectId(projectId);
    setVersion((v) => v + 1);
  }

  const off = rulesOffFor(projectId ?? "");
  const everywhere = rulesOffEverywhere();

  function allow(ids: RuleId[]) {
    if (!projectId) {
      return;
    }
    allowForProject(projectId, ids);
    setVersion((v) => v + 1);
  }

  function future(ids: RuleId[]) {
    turnOffEverywhere(ids);
    setVersion((v) => v + 1);
  }

  function turnOnRule(id: RuleId) {
    turnOn(id);
    setVersion((v) => v + 1);
  }

  return { off, everywhere, allow, future, turnOn: turnOnRule };
}
