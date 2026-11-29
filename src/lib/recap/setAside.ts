import type { MomentEdit } from "@/lib/recap/momentEdits";

export function snapshotCuts(
  ids: string[],
  edits: Record<string, MomentEdit>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const id of ids) {
    const edit = edits[id];
    if (edit) {
      result[id] = JSON.stringify(edit.pieces);
    }
  }
  return result;
}

export function isSetAside(
  id: string,
  edits: Record<string, MomentEdit>,
  setAside: Record<string, string>,
): boolean {
  const edit = edits[id];
  if (!edit) return false;
  return setAside[id] === JSON.stringify(edit.pieces);
}

export function activeCuts(
  edits: Record<string, MomentEdit>,
  setAside: Record<string, string>,
): Record<string, MomentEdit> {
  const result: Record<string, MomentEdit> = {};
  for (const [id, edit] of Object.entries(edits)) {
    if (!isSetAside(id, edits, setAside)) {
      result[id] = edit;
    }
  }
  return result;
}
