import { riskyWords } from "@/lib/coach/tiktokChecks";
import { playbookValues } from "@/lib/coach/playbook";

export function hookIdeas(banners: { text: string }[] | undefined, tiktok: boolean): string[] {
  if (!banners || banners.length === 0) return [];

  const seen = new Set<string>();
  const result: string[] = [];

  for (const banner of banners) {
    const text = banner.text.trim().replace(/\s+/g, " ");
    if (text === "") continue;

    const words = text.split(" ").filter(Boolean);
    if (words.length > playbookValues().hookWordsMax) continue;

    if (tiktok && riskyWords([text], playbookValues().extraBanned).length > 0) continue;

    const lower = text.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);

    result.push(text);
    if (result.length >= 3) break;
  }

  return result;
}
