import { create } from "zustand";
import { askInsights } from "@/lib/chat/chatBridge";
import { loadPosts, removePost, savePost, type PostResult } from "@/lib/coach/postResults";
import { EMPTY_FORM, fillFromShot, formToPost, postToForm, type ResultsForm } from "@/lib/coach/resultsForm";

interface ResultsState {
  posts: PostResult[];
  loaded: boolean;
  form: ResultsForm;
  editingId: string | null;
  projectId: string | null;
  reading: boolean;
  readBy: string | null;
  note: string | null;
  error: string | null;
  saved: string | null;
  load(): void;
  startFor(project: { id: string; name: string }, hook: string, lengthSec: number): void;
  set(field: keyof ResultsForm, value: string): void;
  readShots(jpegs: string[]): Promise<void>;
  save(today: string, newId: string, platform?: "tiktok"): void;
  edit(id: string): void;
  newPost(): void;
  remove(id: string): void;
}

let runCounter = 0;

export const useResults = create<ResultsState>((set, get) => ({
  posts: [],
  loaded: false,
  form: EMPTY_FORM,
  editingId: null,
  projectId: null,
  reading: false,
  readBy: null,
  note: null,
  error: null,
  saved: null,

  load(): void {
    set({ posts: loadPosts(), loaded: true });
  },

  startFor(project: { id: string; name: string }, hook: string, lengthSec: number): void {
    const state = get();
    if (state.editingId !== null) return;
    if (state.projectId === project.id) return;
    ++runCounter;
    set({
      projectId: project.id,
      form: {
        ...EMPTY_FORM,
        name: project.name,
        hook,
        length: lengthSec > 0 ? String(Math.round(lengthSec)) : "",
      },
      note: null,
      readBy: null,
      error: null,
      saved: null,
    });
  },

  set(field: keyof ResultsForm, value: string): void {
    set({ form: { ...get().form, [field]: value }, error: null, saved: null });
  },

  async readShots(jpegs: string[]): Promise<void> {
    if (jpegs.length === 0 || get().reading) return;
    const runId = ++runCounter;
    set({ reading: true });
    const answer = await askInsights({ jpegs: jpegs.slice(0, 4) });
    if (runId !== runCounter) {
      set({ reading: false });
      return;
    }
    if (answer.ok) {
      set({ form: fillFromShot(get().form, answer.reply), readBy: answer.by, note: null, reading: false });
    } else {
      set({ note: answer.why, reading: false });
    }
  },

  save(today: string, newId: string, platform?: "tiktok"): void {
    const state = get();
    const editing = state.editingId !== null;
    const projectId = editing
      ? state.posts.find((p) => p.id === state.editingId)?.projectId ?? null
      : state.projectId;
    const savedPost = editing
      ? state.posts.find((p) => p.id === state.editingId)
      : undefined;
    const effectivePlatform = editing
      ? savedPost?.platform
      : platform;
    const result = formToPost(state.form, state.editingId ?? newId, projectId, today, effectivePlatform);
    if (!result.ok) {
      set({ error: result.error });
      return;
    }
    set({
      posts: savePost(result.post),
      saved: result.post.name,
      editingId: null,
      form: EMPTY_FORM,
      note: null,
      readBy: null,
      error: null,
    });
    ++runCounter;
  },

  edit(id: string): void {
    const post = get().posts.find((p) => p.id === id);
    if (!post) return;
    ++runCounter;
    set({ form: postToForm(post), editingId: id, note: null, readBy: null, error: null, saved: null });
  },

  newPost(): void {
    ++runCounter;
    set({ editingId: null, projectId: null, form: EMPTY_FORM, note: null, readBy: null, error: null, saved: null });
  },

  remove(id: string): void {
    set({ posts: removePost(id) });
    if (id === get().editingId) get().newPost();
  },
}));
