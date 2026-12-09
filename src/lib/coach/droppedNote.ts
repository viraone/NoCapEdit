export function droppedNote(dropped: { fix: string; why: string }[] | undefined): string | null {
  if (!dropped || dropped.length === 0) return null;
  const n = dropped.length;
  if (n === 1) return "Double-checked: left out 1 suggestion your video already covers.";
  return `Double-checked: left out ${n} suggestions your video already covers.`;
}

