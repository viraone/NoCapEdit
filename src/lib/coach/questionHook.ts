export function isQuestionHook(hook: string): boolean {
  if (hook.includes("?")) return true;
  const cleaned = hook.toLowerCase().replace(/^[\s"]+/, "");
  const prefixes = [
    "do you",
    "does ",
    "did you",
    "have you",
    "are you",
    "is it",
    "can you",
    "would you",
    "why do",
    "why is",
    "why are",
    "how do",
    "how many",
    "what do",
    "what is",
    "who here",
    "who else",
  ];
  return prefixes.some((p) => cleaned.startsWith(p));
}
