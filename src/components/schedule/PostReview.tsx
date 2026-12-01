"use client";

import { Thumb } from "./ScheduleParts";

export function PostReview({ thumb, name, when, caption, location, music, maybePosted }: { thumb: string; name: string; when: string; caption: string; location: string; music: { title: string; artist: string } | null; maybePosted: boolean }) {
  return (
    <div data-post-summary className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.035] p-3">
      <div className="flex items-center gap-2">
        <Thumb src={thumb} name={name} />
        <p className="rf-read-note">{name}</p>
      </div>
      <p className="rf-read-note">Posts to your feed by itself: {when}</p>
      <p className="rf-read-note">Caption</p>
      <p className="rf-read-note whitespace-pre-wrap [overflow-wrap:anywhere]">{caption || "None"}</p>
      <p className="rf-read-note">Location: {location || "None"}</p>
      <p className="rf-read-note">{music ? `Music: ${music.title} by ${music.artist}` : "Music: None"}</p>
      <p className="rf-read-note">Facebook and Threads: switched off for this post.</p>
      <p className="rf-read-note">If anything on Instagram does not match, nothing is shared and it shows as Needs you.</p>
      {maybePosted && <p className="rf-read-note rf-warn">This may already have been posted. Check Instagram first.</p>}
    </div>
  );
}
