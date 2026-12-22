export interface PublishLeftInput {
  tiktok: boolean;
  cover: boolean;
  words: boolean;
  itemsKnown: boolean;
  warn: number;
  untickedReminders: number;
}

export function checkReady(o: PublishLeftInput): boolean {
  return (
    o.itemsKnown &&
    o.warn === 0 &&
    (!o.tiktok || o.untickedReminders === 0)
  );
}

export function publishLeft(o: PublishLeftInput): string[] {
  const left: string[] = [];

  if (!o.cover) {
    left.push("Pick a cover");
  }

  if (!o.words) {
    left.push("Write the caption");
  }

  if (o.warn === 1) {
    left.push("Fix 1 problem");
  } else if (o.warn > 1) {
    left.push(`Fix ${o.warn} problems`);
  }

  if (o.tiktok && o.untickedReminders === 1) {
    left.push("Tick 1 box in Before you post");
  } else if (o.tiktok && o.untickedReminders > 1) {
    left.push(`Tick ${o.untickedReminders} boxes in Before you post`);
  }

  return left;
}

export function leftLine(left: string[]): string {
  if (left.length === 0) {
    return "";
  }

  if (left.length === 1) {
    return `1 thing left: ${left[0]}`;
  }

  return `${left.length} things left: ${left.join(" · ")}`;
}
