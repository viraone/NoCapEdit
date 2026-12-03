export function splitSchedule(reply: string): { text: string; raw: Record<string, unknown> | null; broken: boolean } {
  const fence = /```schedule\s*\n([\s\S]*?)\n```/g;
  let raw: Record<string, unknown> | null = null;
  let broken = false;
  let text = reply.replace(fence, (match, body: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      parsed = undefined;
    }
    if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
      raw = parsed as Record<string, unknown>;
    } else {
      broken = true;
    }
    return "";
  });
  const open = /```schedule\s*\n[\s\S]*$/.exec(text);
  if (open) {
    broken = true;
    text = text.slice(0, open.index);
  }
  text = text.replace(/\n{3,}/g, "\n\n");
  return { text: text.trim(), raw, broken };
}

