export function hasWaiting(items: { status: string }[]): boolean {
  return items.some(
    (item) =>
      item.status === "scheduled" ||
      item.status === "posting" ||
      item.status === "sharing"
  );
}
