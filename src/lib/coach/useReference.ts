"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { VideoProject } from "@/lib/models/project";
import {
  loadReference,
  saveReference,
  sectionParts,
  partsKey,
  syncReference,
  setOk,
  setHeard,
  type Section,
} from "./reference";
import { hearSection } from "./hearSections";

export function useReference(
  project: VideoProject | null,
  pieces: { start: number; end: number; label?: string; words: string }[] | null,
  enabled: boolean
): { rows: (Section | undefined)[]; hearing: boolean; toggleOk: (i: number) => void } {
  const [version, setVersion] = useState(0);
  const [hearing, setHearing] = useState(false);

  const projectRef = useRef(project);
  const piecesRef = useRef(pieces);
  useEffect(() => {
    projectRef.current = project;
    piecesRef.current = pieces;
  });

  const now = useMemo(() => {
    if (!enabled || !project || !pieces) return [];
    return pieces.map((p) => ({
      label: p.label ?? "",
      written: p.words,
      parts: sectionParts(project, p),
    }));
  }, [enabled, project, pieces]);

  const sections = useMemo(() => {
    if (!enabled || !project) return [];
    return syncReference(loadReference(project.id), now);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, project, now, version]);

  useEffect(() => {
    if (!enabled || !project) return;
    saveReference(project.id, sections);
  }, [enabled, project, sections]);

  const rows = useMemo(() => {
    if (!enabled || !project) return [];
    const byKey = new Map(sections.map((s) => [s.key, s]));
    return now.map((n) => byKey.get(partsKey(n.parts)));
  }, [enabled, project, sections, now]);

  const keysJoined = useMemo(() => now.map((n) => partsKey(n.parts)).join("|"), [now]);

  useEffect(() => {
    if (!enabled || !projectRef.current || !piecesRef.current) return;
    if (!keysJoined) return;

    let cancelled = false;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      if (cancelled) return;
      const proj = projectRef.current;
      const pcs = piecesRef.current;
      if (!proj || !pcs) return;

      setHearing(true);
      try {
        const current = loadReference(proj.id);
        const byKey = new Map(current.map((s) => [s.key, s]));
        for (let i = 0; i < pcs.length; i++) {
          if (cancelled || controller.signal.aborted) return;
          const key = partsKey(now[i].parts);
          const row = byKey.get(key);
          if (!row || row.heard !== null) continue;
          const text = await hearSection(proj, pcs[i], { signal: controller.signal });
          if (cancelled || controller.signal.aborted) return;
          if (text !== null) {
            saveReference(proj.id, setHeard(loadReference(proj.id), key, text));
            setVersion((v) => v + 1);
          }
        }
      } finally {
        if (!cancelled) setHearing(false);
      }
    }, 1500);

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, keysJoined]);

  const toggleOk = (i: number) => {
    if (!enabled || !project) return;
    const row = rows[i];
    if (!row) return;
    saveReference(project.id, setOk(loadReference(project.id), row.key, !row.ok));
    setVersion((v) => v + 1);
  };

  return { rows, hearing, toggleOk };
}
