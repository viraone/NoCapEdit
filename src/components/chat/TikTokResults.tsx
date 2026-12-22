"use client";
import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useResults } from "@/lib/coach/resultsStore";
import { currentBanner } from "@/lib/coach/banner";
import { videoLength } from "@/lib/coach/projectInput";
import type { ResultsForm } from "@/lib/coach/resultsForm";
import { TikTokResultCard } from "@/components/chat/TikTokResultCard";
import { usePosted, postedLabel } from "@/lib/coach/posted";

const FIELDS: { field: keyof ResultsForm; label: string; hint?: string }[] = [
  { field: "views", label: "Video views" },
  { field: "avgWatch", label: "Average watch time", hint: "seconds, like 6.2" },
  { field: "full", label: "Watched full video", hint: "a percent, like 18" },
  { field: "likes", label: "Likes" },
  { field: "comments", label: "Comments" },
  { field: "sends", label: "Shares" },
  { field: "saves", label: "Saves" },
  { field: "follows", label: "New followers" },
];

function localToday(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function TikTokResults() {
  const project = useEditor((s) => s.project);
  const openProjectId = project?.id ?? null;

  const posts = useResults((s) => s.posts);
  const form = useResults((s) => s.form);
  const editingId = useResults((s) => s.editingId);
  const error = useResults((s) => s.error);
  const saved = useResults((s) => s.saved);

  const postedAt = usePosted((s) => (project ? s.posted[project.id] : undefined));
  const [now] = useState(() => Date.now());

  useEffect(() => {
    useResults.getState().load();
    const st0 = useResults.getState();
    const editing = st0.posts.find((p) => p.id === st0.editingId);
    if (editing && editing.platform !== "tiktok") {
      st0.newPost();
      return;
    }
    if (!openProjectId) return;
    const st = useEditor.getState();
    const proj = st.project;
    if (!proj || proj.id !== openProjectId) return;
    const banner = currentBanner(proj);
    const hook = banner ? banner.text : proj.cues.length ? proj.cues[0].text : "";
    const length = videoLength(proj);
    useResults.getState().startFor({ id: proj.id, name: proj.name }, hook, length);
  }, [openProjectId, editingId]);

  if (!project) return null;

  const handleSave = () => {
    const st = useResults.getState();
    if (!st.form.name.trim()) st.set("name", project.name);
    if (!st.form.length.trim()) {
      const len = videoLength(project);
      if (len > 0) st.set("length", String(Math.round(len)));
    }
    useResults.getState().save(localToday(), crypto.randomUUID(), "tiktok");
  };

  const tiktokPosts = posts.filter((p) => p.platform === "tiktok");
  const own = tiktokPosts.filter((p) => p.projectId === project.id);
  const others = tiktokPosts.filter((p) => p.projectId !== project.id);
  const ordered = [...own, ...others];
  const ownPost = ordered.find((p) => p.projectId === project.id);
  const showForm = editingId !== null || !ownPost;

  return (
    <div data-tiktok-results className="space-y-4">
      <div className="rounded-xl border border-coach-line p-4 space-y-2">
        <div className="text-[15px] font-medium text-white">How did it do?</div>
        {typeof postedAt === "number" && (
          <div data-tiktok-posted-line className="text-[13px] text-sys-green">
            {postedLabel(postedAt, now)}. TikTok&apos;s numbers settle after a day or two.
          </div>
        )}
        <p className="text-[14px] text-white/80">
          In TikTok, open your video and tap More data (or the three dots, then Analytics). Type what it shows here. Nothing is read from TikTok by itself.
        </p>
      </div>

      {showForm ? (
        <div className="rounded-xl border border-coach-line p-4 space-y-3">
          <div className="space-y-1">
            <label className="block text-[13px] text-white/80" htmlFor="tt-result-name">
              Video name
            </label>
            <input
              id="tt-result-name"
              data-result-field="name"
              aria-label="Video name"
              type="text"
              value={form.name}
              onChange={(e) => useResults.getState().set("name", e.target.value)}
              className="w-full min-h-11 rounded-lg border border-coach-edge bg-black/30 px-3 text-[14px] text-white focus:border-coach-blue focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {FIELDS.map((f) => (
              <div key={f.field} className="space-y-1">
                <label className="block text-[13px] text-white/80" htmlFor={`tt-result-${f.field}`}>
                  {f.label}
                </label>
                <input
                  id={`tt-result-${f.field}`}
                  data-result-field={f.field}
                  aria-label={f.label}
                  type="text"
                  inputMode="decimal"
                  placeholder={f.hint ?? ""}
                  value={form[f.field]}
                  onChange={(e) => useResults.getState().set(f.field, e.target.value)}
                  className="w-full min-h-11 rounded-lg border border-coach-edge bg-black/30 px-3 text-[14px] text-white focus:border-coach-blue focus:outline-none"
                />
              </div>
            ))}
          </div>

          {error && (
            <p data-results-error className="text-[13px] text-sys-red">{error}</p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-results-save
              onClick={handleSave}
              className="rounded-lg bg-white px-3.5 py-2 text-[14px] font-medium text-black min-h-11"
            >
              {editingId ? "Save changes" : "Save and see what to change"}
            </button>
            {editingId && (
              <button
                type="button"
                data-results-new
                onClick={() => useResults.getState().newPost()}
                className="text-[13px] text-coach-mute underline hover:text-white"
              >
                Cancel
              </button>
            )}
          </div>

          {saved && (
            <p data-results-saved className="text-[13px] text-sys-green">Saved {saved}. Your advice is below.</p>
          )}
        </div>
      ) : (
        <p data-tiktok-saved-note className="text-[13px] text-sys-green">This video&apos;s numbers are saved. Press Change the numbers below when TikTok shows new ones.</p>
      )}

      <div className="space-y-2">
        <div className="text-[14px] font-medium text-white">Your TikTok videos</div>
        {ordered.length === 0 ? (
          <p data-tiktok-none className="text-[13px] text-coach-mute">
            Nothing saved yet. Save the numbers above to get your first advice.
          </p>
        ) : (
          ordered.map((post) => (
            <TikTokResultCard
              key={post.id}
              post={post}
              onChange={() => useResults.getState().edit(post.id)}
              onDelete={() => useResults.getState().remove(post.id)}
            />
          ))
        )}
      </div>
    </div>
  );
}
