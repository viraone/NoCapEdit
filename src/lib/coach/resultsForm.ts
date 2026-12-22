import {
  parseCount,
  parseSeconds,
  parsePercent,
  type PostResult,
} from "@/lib/coach/postResults";

export interface ResultsForm {
  name: string;
  hook: string;
  postedAt: string;
  length: string;
  views: string;
  reach: string;
  avgWatch: string;
  skip: string;
  full: string;
  likes: string;
  comments: string;
  sends: string;
  saves: string;
  follows: string;
}

export const EMPTY_FORM: ResultsForm = {
  name: "",
  hook: "",
  postedAt: "",
  length: "",
  views: "",
  reach: "",
  avgWatch: "",
  skip: "",
  full: "",
  likes: "",
  comments: "",
  sends: "",
  saves: "",
  follows: "",
};

const POSTED_AT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function formToPost(
  form: ResultsForm,
  id: string,
  projectId: string | null,
  today: string,
  platform?: "tiktok",
): { ok: true; post: PostResult } | { ok: false; error: string } {
  const name = form.name.trim();
  const hook = form.hook.trim();

  if (!name) return { ok: false, error: "Give the post a name." };

  const length = form.length.trim();
  const views = form.views.trim();
  const reach = form.reach.trim();
  const avgWatch = form.avgWatch.trim();
  const skip = form.skip.trim();
  const full = form.full.trim();
  const likes = form.likes.trim();
  const comments = form.comments.trim();
  const sends = form.sends.trim();
  const saves = form.saves.trim();
  const follows = form.follows.trim();

  let lengthSec: number | null = null;
  if (length) {
    lengthSec = parseSeconds(length);
    if (lengthSec === null) return { ok: false, error: "Check the Length box." };
  }

  let viewsNum: number | null = null;
  if (views) {
    viewsNum = parseCount(views);
    if (viewsNum === null) return { ok: false, error: "Check the Views box." };
  }

  let reachNum: number | null = null;
  if (reach) {
    reachNum = parseCount(reach);
    if (reachNum === null) return { ok: false, error: "Check the Viewers box." };
  }

  let avgWatchSec: number | null = null;
  if (avgWatch) {
    avgWatchSec = parseSeconds(avgWatch);
    if (avgWatchSec === null) return { ok: false, error: "Check the Average watch time box." };
  }

  let skipPercent: number | null = null;
  if (skip) {
    skipPercent = parsePercent(skip);
    if (skipPercent === null) return { ok: false, error: "Check the Skip rate box." };
  }

  let fullPercent: number | null = null;
  if (full) {
    fullPercent = parsePercent(full);
    if (fullPercent === null) return { ok: false, error: "Check the Watched full video box." };
  }

  let likesNum: number | null = null;
  if (likes) {
    likesNum = parseCount(likes);
    if (likesNum === null) return { ok: false, error: "Check the Likes box." };
  }

  let commentsNum: number | null = null;
  if (comments) {
    commentsNum = parseCount(comments);
    if (commentsNum === null) return { ok: false, error: "Check the Comments box." };
  }

  let sendsNum: number | null = null;
  if (sends) {
    sendsNum = parseCount(sends);
    if (sendsNum === null) return { ok: false, error: "Check the Sends box." };
  }

  let savesNum: number | null = null;
  if (saves) {
    savesNum = parseCount(saves);
    if (savesNum === null) return { ok: false, error: "Check the Saves box." };
  }

  let followsNum: number | null = null;
  if (follows) {
    followsNum = parseCount(follows);
    if (followsNum === null) return { ok: false, error: "Check the Follows box." };
  }

  if (viewsNum === null && reachNum === null) {
    return { ok: false, error: "Enter views or viewers." };
  }

  const postedAt = POSTED_AT_RE.test(form.postedAt) ? form.postedAt : "";

  const post: PostResult = {
    id,
    projectId,
    name: name.slice(0, 80),
    hook: hook.slice(0, 120),
    postedAt,
    lengthSec,
    views: viewsNum,
    reach: reachNum,
    avgWatchSec,
    skipPercent,
    likes: likesNum,
    comments: commentsNum,
    sends: sendsNum,
    saves: savesNum,
    follows: followsNum,
    savedAt: today,
  };

  if (full) {
    post.fullPercent = fullPercent;
  }

  if (platform === "tiktok") {
    post.platform = "tiktok";
  }

  return { ok: true, post };
}

export function postToForm(post: PostResult): ResultsForm {
  const num = (n: number | null): string => (n === null ? "" : String(n));
  return {
    name: post.name,
    hook: post.hook,
    postedAt: post.postedAt,
    length: num(post.lengthSec),
    views: num(post.views),
    reach: num(post.reach),
    avgWatch: num(post.avgWatchSec),
    skip: num(post.skipPercent),
    full: num(post.fullPercent ?? null),
    likes: num(post.likes),
    comments: num(post.comments),
    sends: num(post.sends),
    saves: num(post.saves),
    follows: num(post.follows),
  };
}

export function fillFromShot(
  form: ResultsForm,
  shot: {
    views: string;
    reach: string;
    avgWatch: string;
    skip: string;
    likes: string;
    comments: string;
    sends: string;
    saves: string;
    follows: string;
  },
): ResultsForm {
  const pick = (shotVal: string, curVal: string): string =>
    shotVal.trim() ? shotVal : curVal;
  return {
    ...form,
    views: pick(shot.views, form.views),
    reach: pick(shot.reach, form.reach),
    avgWatch: pick(shot.avgWatch, form.avgWatch),
    skip: pick(shot.skip, form.skip),
    likes: pick(shot.likes, form.likes),
    comments: pick(shot.comments, form.comments),
    sends: pick(shot.sends, form.sends),
    saves: pick(shot.saves, form.saves),
    follows: pick(shot.follows, form.follows),
  };
}
