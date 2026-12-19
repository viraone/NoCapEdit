"use client";

import { useState, useEffect } from "react";
import { rulesOffFor, rulesOffEverywhere, allowForProject, turnOffEverywhere, turnOn } from "@/lib/coach/ruleAllow";
import type { RuleId } from "@/lib/coach/ruleCheck";

const RULE_GUARD_EVENT = "rule-guard-changed";

function dispatchRuleGuardChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(RULE_GUARD_EVENT));
  }
}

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

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const handler = () => {
      setVersion((v) => v + 1);
    };
    window.addEventListener(RULE_GUARD_EVENT, handler);
    return () => {
      window.removeEventListener(RULE_GUARD_EVENT, handler);
    };
  }, []);

  const off = rulesOffFor(projectId ?? "");
  const everywhere = rulesOffEverywhere();

  function allow(ids: RuleId[]) {
    if (!projectId) {
      return;
    }
    allowForProject(projectId, ids);
    dispatchRuleGuardChange();
    setVersion((v) => v + 1);
  }

  function future(ids: RuleId[]) {
    turnOffEverywhere(ids);
    dispatchRuleGuardChange();
    setVersion((v) => v + 1);
  }

  function turnOnRule(id: RuleId) {
    turnOn(id);
    dispatchRuleGuardChange();
    setVersion((v) => v + 1);
  }

  return { off, everywhere, allow, future, turnOn: turnOnRule };
}
