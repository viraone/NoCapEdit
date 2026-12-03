// What the AI chat may put into the New Story form. Nothing is scheduled here: the producer reads the form
// and presses Schedule. Links, accounts and Highlights are taken only when the producer typed them.
import { isCleanTitle } from "@/lib/recap/clipTitles";
import type { ScheduleWanted } from "@/lib/schedule/scheduleBridge";
import { DEFAULT_LINK_URL, DEFAULT_MENTIONS, HEADS_UP_MS, fromLocalInput, mentionList } from "@/lib/schedule/scheduleForm";

export type SchedulePlan = { wanted: ScheduleWanted; lines: string[]; refused: string[] };

const bare = (url: string) => url.toLowerCase().replace(/^https?:\/\//, "").replace(/[/.,!?)]+$/, "");

export function planSchedule(raw: unknown, typed: string, now: number): SchedulePlan {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const lines: string[] = [];
  const refused: string[] = [];
  const str = (key: string) => (typeof r[key] === "string" ? (r[key] as string).trim() : "");
  const keep = (value: string, label: string, ok: boolean, why: string) => {
    if (value) (ok ? lines : refused).push(`${label}: ${value}${ok ? "" : ` (${why})`}`);
    return ok ? value : "";
  };
  const onPicture = (key: string, label: string, max: number) =>
    keep(str(key), label, str(key).length <= max && /^[ -~]*$/.test(str(key)) && isCleanTitle(str(key)), "short, clean, plain keyboard text only");

  const asked = fromLocalInput(str("at").replace(" ", "T"));
  const at = asked !== null && asked >= now + HEADS_UP_MS ? asked : 0; // 0: the form picks the next full hour
  if (str("at") && !at) refused.push(`Time: ${str("at")} (passed, too soon or unreadable)`);
  lines.push(at ? `When: ${new Date(at).toLocaleString("en-US", { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "When: not set. The form starts at the next full hour, so change it there.");

  const overlay = onPicture("words", "Words on the picture", 80);
  const linkLabel = onPicture("sticker", "Link sticker words", 30);

  const words = typed.split(/\s+/).map(bare);
  const link = keep(str("link"), "Link", /^https:\/\/\S+$/.test(str("link")) && words.includes(bare(str("link"))), "only a full https link you typed yourself");

  if (!link) lines.push(`Link: ${DEFAULT_LINK_URL} (the usual one)`);

  const mine = new Set(mentionList(`${DEFAULT_MENTIONS} ${(typed.match(/(?:^|\s)@[\w.]+/g) ?? []).join(" ")}`));
  const wantedNames = Array.isArray(r.mentions) ? mentionList(r.mentions.filter((m) => typeof m === "string").join(" ")) : null;
  const mentions = wantedNames ? wantedNames.filter((m) => mine.has(m)) : mentionList(DEFAULT_MENTIONS);
  for (const m of wantedNames ?? []) if (!mine.has(m)) refused.push(`Mention: @${m} (you did not type this account)`);
  lines.push(`Mentions: ${mentions.map((m) => `@${m}`).join(" ") || "none"}`);

  const title = str("song");
  const artist = str("artist");
  const music = title && artist && title.length <= 80 && artist.length <= 80 ? { title, artist } : null;
  if (music) lines.push(`Music from Instagram: ${title} by ${artist}`);
  else if (title || artist) refused.push("Music: needs both the song and the artist");

  const name = str("highlight");
  const highlight = keep(name, "Highlight", typed.toLowerCase().includes(name.toLowerCase()), "type its name yourself");
  const audience = r.closeFriends === true && /close\s*friends/i.test(typed) ? "close" : "story";
  lines.push(`Who sees it: ${audience === "close" ? "Close Friends" : "your Story"}`);

  const options = { mute: !!music, overlay, overlayAt: "top" as const, linkUrl: link || DEFAULT_LINK_URL, linkLabel, linkAt: "bottom" as const, music, mentions };
  return { wanted: { at, audience, highlight, options }, lines, refused };
}
