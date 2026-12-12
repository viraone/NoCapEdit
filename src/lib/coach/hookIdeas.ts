import { riskyWords } from "@/lib/coach/tiktokChecks";

export function hookIdeas(banners: { text: string }[] | undefined, tiktok: boolean): string[] {
  if (!banners || banners.length === 0) return [];

  const seen = new Set<string>();
  const result: string[] = [];

  for (const banner of banners) {
    const text = banner.text.trim().replace(/\s+/g, " ");
    if (text === "") continue;

    const words = text.split(" ").filter(Boolean);
    if (words.length > 7) continue;

    if (tiktok && riskyWords([text]).length > 0) continue;

    const lower = text.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);

    result.push(text);
    if (result.length >= 3) break;
  }

  return result;
}
