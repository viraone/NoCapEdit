import { PostResult } from "@/lib/coach/postResults";
import { whatWorks } from "@/lib/coach/whatWorks";

export function openingPatternFacts(posts: PostResult[]): string {
  // Instagram posts only: a TikTok video's numbers (platform "tiktok") are a different measure.
  const works = whatWorks(posts.filter((p) => p.platform !== "tiktok"));
  const finding = works.findings.find((f) => f.id === "question");
  if (!finding) return "";

  const questionGroup = finding.groups.find((g) => g.name === "Question");
  const otherGroup = finding.groups.find((g) => g.name === "Other");
  if (!questionGroup || !otherGroup) return "";
  if (questionGroup.posts < 2 || otherGroup.posts < 2) return "";
  if (questionGroup.value === otherGroup.value) return "";

  const higher = questionGroup.value > otherGroup.value ? questionGroup : otherGroup;
  const lower = questionGroup.value > otherGroup.value ? otherGroup : questionGroup;

  const a = higher.name === "Question"
    ? "posts that opened with a question"
    : "posts that opened another way";
  const b = lower.name === "Question"
    ? "posts that opened with a question"
    : "posts that opened another way";

  return `A pattern in this creator's own past posts, not a promise: ${a} did better than ${b} (${works.measureName}: ${higher.value} against ${lower.value}, ${higher.posts} posts against ${lower.posts}). When you suggest opening words, you may use that kind.`;
}
