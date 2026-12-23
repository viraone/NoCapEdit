"use client";
import { PickModelButton } from "@/components/chat/PickModelButton";
import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useResults } from "@/lib/coach/resultsStore";
import { currentBanner } from "@/lib/coach/banner";
import { videoLength } from "@/lib/coach/projectInput";
import { rateLines, type PostResult } from "@/lib/coach/postResults";
import type { ResultsForm } from "@/lib/coach/resultsForm";
import { aiName } from "@/lib/chat/chatBridge";

const TEXT_FIELDS: { field: keyof ResultsForm; label: string; type?: string }[] = [
  { field: "name", label: "Post name" },
  { field: "hook", label: "Hook used" },
  { field: "postedAt", label: "Posted at", type: "datetime-local" },
];

const NUMBER_FIELDS: { field: keyof ResultsForm; label: string }[] = [
  { field: "length", label: "Length (seconds)" },
  { field: "views", label: "Views" },
  { field: "reach", label: "Viewers" },
  { field: "avgWatch", label: "Average watch time" },
  { field: "skip", label: "Skip rate" },
  { field: "likes", label: "Likes" },
  { field: "comments", label: "Comments" },
  { field: "sends", label: "Sends" },
  { field: "saves", label: "Saves" },
  { field: "follows", label: "Follows" },
];

async function fileToJpeg(file: File): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch {
    return null;
  }
}

function localToday(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function ResultsEntry() {
  const project = useEditor((s) => s.project);
  const openProjectId = project?.id ?? null;

  const posts = useResults((s) => s.posts);
  const form = useResults((s) => s.form);
  const editingId = useResults((s) => s.editingId);
  const reading = useResults((s) => s.reading);
  const readBy = useResults((s) => s.readBy);
  const note = useResults((s) => s.note);
  const error = useResults((s) => s.error);
  const saved = useResults((s) => s.saved);

  const [fileError, setFileError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    useResults.getState().load();
    const st0 = useResults.getState();
    const editing = st0.posts.find((p) => p.id === st0.editingId);
    if (editing && editing.platform === "tiktok") {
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

  const igPosts = posts.filter((p) => p.platform !== "tiktok");

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 4);
    e.target.value = "";
    if (files.length === 0) return;
    setFileError(null);
    const jpegs: string[] = [];
    for (const f of files) {
      const url = await fileToJpeg(f);
      if (url) jpegs.push(url);
    }
    if (jpegs.length === 0) {
      setFileError("That picture could not be opened.");
      return;
    }
    await useResults.getState().readShots(jpegs);
  };

  const handleSave = () => {
    useResults.getState().save(localToday(), crypto.randomUUID());
  };

  const handleDelete = (id: string) => {
    if (confirmDeleteId === id) {
      useResults.getState().remove(id);
      setConfirmDeleteId(null);
    } else {
      setConfirmDeleteId(id);
    }
  };

  const inputClass =
    "w-full rounded border border-sys-gray4 bg-sys-gray4 px-2 py-1 text-[12px] text-white focus:border-sys-blue focus:outline-none";

  return (
    <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2 space-y-2" data-results>
      <p className="text-[10px] text-label-3">
        Type the numbers from Instagram Insights, or choose a screenshot and check what was read. Nothing is read from Instagram by itself.
      </p>

      <div className="space-y-1">
        <input
          type="file"
          data-results-shot
          accept="image/*"
          multiple
          aria-label="Screenshot of Insights"
          disabled={reading}
          onChange={handleFileChange}
          className="text-[12px] text-label-1"
        />
        {reading && (
          <p className="text-[11px] text-label-3">{aiName()} is reading the screenshot...</p>
        )}
        {fileError && (
          <p data-results-file-error className="text-[11px] text-sys-red">{fileError}</p>
        )}
        {readBy && (
          <p data-results-readby className="text-[11px] text-label-3">
            Read by {readBy}. Check every number against your screen before you save.
          </p>
        )}
        {note && (
          <p data-results-note className="text-[11px] text-label-3">{note}<PickModelButton note={note} /></p>
        )}
      </div>

      <div className="space-y-1">
        {TEXT_FIELDS.map((f) => (
          <div key={f.field} className="space-y-1">
            <label className="block text-[11px] text-label-1" htmlFor={`result-${f.field}`}>
              {f.label}
            </label>
            <input
              id={`result-${f.field}`}
              data-result-field={f.field}
              aria-label={f.label}
              type={f.type ?? "text"}
              value={form[f.field]}
              onChange={(e) => useResults.getState().set(f.field, e.target.value)}
              className={inputClass}
            />
          </div>
        ))}
        <div className="grid grid-cols-2 gap-2">
          {NUMBER_FIELDS.map((f) => (
            <div key={f.field} className="space-y-1">
              <label className="block text-[11px] text-label-1" htmlFor={`result-${f.field}`}>
                {f.label}
              </label>
              <input
                id={`result-${f.field}`}
                data-result-field={f.field}
                aria-label={f.label}
                type="text"
                value={form[f.field]}
                onChange={(e) => useResults.getState().set(f.field, e.target.value)}
                className={inputClass}
              />
            </div>
          ))}
        </div>
      </div>

      {error && (
        <p data-results-error className="text-[11px] text-sys-red">{error}</p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          data-results-save
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleSave}
          className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
        >
          {editingId ? "Save changes" : "Save these numbers"}
        </button>
        <button
          type="button"
          data-results-new
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => useResults.getState().newPost()}
          className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
        >
          New empty form
        </button>
      </div>

      {saved && (
        <p data-results-saved className="text-[11px] text-green-400">Saved {saved}.</p>
      )}

      <div className="space-y-1">
        <p className="text-[12px] font-medium text-label-1">Saved posts</p>
        {igPosts.length === 0 ? (
          <p className="text-[11px] text-label-3">No posts saved yet.</p>
        ) : (
          igPosts.map((post: PostResult) => (
            <div
              key={post.id}
              data-result-post={post.id}
              className="rounded border border-sys-gray4 bg-sys-gray4 p-2 space-y-1"
            >
              <p className="text-[12px] font-medium text-label-1">{post.name}</p>
              <p className="text-[10px] text-label-3">numbers as of {post.savedAt}</p>
              <div className="space-y-0.5">
                {rateLines(post).map((line, i) => (
                  <p key={i} data-result-rate className="text-[10px] text-label-3">
                    {line.label}: {line.value}
                  </p>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-result-edit
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => useResults.getState().edit(post.id)}
                  className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
                >
                  Change
                </button>
                <button
                  type="button"
                  data-result-delete
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleDelete(post.id)}
                  className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-sys-red hover:bg-sys-gray4/80"
                >
                  {confirmDeleteId === post.id ? "Really delete?" : "Delete"}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
