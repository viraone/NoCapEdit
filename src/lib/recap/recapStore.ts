import { create } from "zustand";
import { findLaughs, type Laugh } from "@/lib/recap/findLaughs";
import { makeTrailer } from "@/lib/recap/makeTrailer";
import { useEditor } from "@/store/editorStore";
import { findSets, setAt, oneEach } from "@/lib/recap/performers";
import { layoutClips } from "@/lib/models/timeline";
import { loadRecap, saveHook, saveRecap, saveTitles } from "@/lib/recap/recapNames";
import { batches, isCleanTitle, matchTitles, momentText, titleKey } from "@/lib/recap/clipTitles";
import { cutPieces } from "@/lib/recap/cutPieces";
import { clearOpener, loadOpener as loadSavedOpener, parseClock, saveOpener, type Opener, clearSong, loadSong as loadSavedSong, saveSong, type SavedSong, loadPhotos as loadSavedPhotos, savePhotos, loadEndPhoto, saveEndPhoto, type SavedPhoto } from "@/lib/recap/opener";
import { PHOTO_SECONDS, MAX_PHOTOS } from "@/lib/recap/photos";
import { whileBusy } from "@/lib/utils/busy";
import type { MomentEdit } from "@/lib/recap/momentEdits";
import { defaultEdit } from "@/lib/recap/momentEdits";
import { DEFAULT_SHOT, hookAsk, trailerOrder, openingId } from "@/lib/recap/hook";
import { loadSession, saveSession, recordTrailer } from "@/lib/recap/recapSession";
import { END_CARD_SECONDS, fitMoments, loadPolish, savePolish, type PolishSettings } from "@/lib/recap/polish";
import { currentOrder, moveId, orderedRanges } from "@/lib/recap/order";
import { snapshotCuts, activeCuts } from "@/lib/recap/setAside";
import { oneLengthEach, fitTo } from "@/lib/recap/simple";
import { onWebsite } from "@/lib/chat/chatBridge";
import { webRecapAi } from "@/lib/ai/webRecap";

export function recapKey(projectId: string, clips: { id: string; inPoint: number; outPoint: number; speed?: number }[]): string {
  const parts = [projectId];
  for (const c of clips) {
    parts.push(c.id, String(c.inPoint), String(c.outPoint), String(c.speed ?? 1));
  }
  return parts.join("|");
}

type Namer = (texts: string[]) => Promise<{ titles: string[]; by: string }>;

export interface HookSuggestion {
  lines: string[];
  /** The laugh the model would open with, if it named one. */
  openId: string | null;
  why: string;
  by: string;
}

type HookSuggester = (
  moments: { text: string; seconds: number }[],
) => Promise<{ lines: string[]; open: number | null; why: string; by: string }>;

function desktopCaption(): { titles?: Namer; hook?: HookSuggester } | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { nocapDesktop?: { caption?: { titles?: Namer; hook?: HookSuggester } } }).nocapDesktop
    ?.caption;
}

function isOnWebsite(): boolean {
  return typeof window !== "undefined" && onWebsite();
}

/** The naming call: desktop's bridge, else the website's user key, else null. */
function namer(): Namer | null {
  const desktop = desktopCaption()?.titles;
  if (desktop) return desktop;
  if (isOnWebsite()) return (texts) => webRecapAi().titles(texts);
  return null;
}

/** The hook suggestion call: desktop's bridge, else the website's user key, else null. */
function hookSuggester(): HookSuggester | null {
  const desktop = desktopCaption()?.hook;
  if (desktop) return desktop;
  if (isOnWebsite()) return (moments) => webRecapAi().hook(moments);
  return null;
}

/** Whether hook suggestions are available (desktop bridge or website user key). */
export function canSuggestHook(): boolean {
  return hookSuggester() !== null;
}

function plainError(e: unknown): string {
  return e instanceof Error
    ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "")
    : String(e);
}

interface RecapState {
  key: string;
  laughs: Laugh[] | null;
  job: { message: string; progress: number | null } | null;
  error: string | null;
  kept: string[];
  toggleKeep(id: string): void;
  names: Record<number, string>;
  setName(index: number, name: string): void;
  closing: string;
  setClosing(text: string): void;
  keepOnly(ids: string[]): void;
  /** The laugh the trailer should open with, or null to use the biggest added one. */
  opensWith: string | null;
  setOpensWith(id: string | null): void;
  /** The user's own trailer order (laugh ids); empty means the automatic order. */
  order: string[];
  moveMoment(id: string, delta: -1 | 1): void;
  resetOrder(): void;
  /** Words shown at the top of the trailer's first seconds. */
  hookWords: string;
  setHookWords(text: string): void;
  /** Seconds of the opening shot to show, or 0 for none. */
  shotSeconds: number;
  setShotSeconds(seconds: number): void;
  suggestion: HookSuggestion | null;
  suggesting: boolean;
  suggestError: string | null;
  /** Asks the desktop app's model for hook words and an opening moment. */
  suggestHook(): Promise<void>;
  /** The opening shot shared by every project, or null when none is saved. */
  opener: Opener | null;
  openerJob: { message: string; progress: number | null } | null;
  openerError: string | null;
  loadOpener(): Promise<void>;
  addOpener(file: File, startText: string, seconds: number): Promise<void>;
  removeOpener(): Promise<void>;
  /** How the trailer is cut, styled and mixed. Kept for every project. */
  polish: PolishSettings;
  setPolish(patch: Partial<PolishSettings>): void;
  /** The background song shared by every project, or null. */
  song: SavedSong | null;
  songError: string | null;
  loadSong(): Promise<void>;
  addSong(file: File): Promise<void>;
  removeSong(): Promise<void>;
  /** Photos shown after the opening shot, and one behind the end card. Kept for every project. */
  photos: SavedPhoto[];
  endPhoto: SavedPhoto | null;
  photoError: string | null;
  loadPhotos(): Promise<void>;
  addPhotos(files: File[]): Promise<void>;
  removePhoto(index: number): Promise<void>;
  setEndPhoto(file: File | null): Promise<void>;
  making: { message: string; progress: number | null } | null;
  trailerId: string | null;
  make(): Promise<void>;
  cancelMake(): void;
  run(): Promise<void>;
  cancel(): void;
  edits: Record<string, MomentEdit>;
  setEdit(id: string, edit: MomentEdit | null): void;
  /** Earlier cuts the length setting ignores (laugh id -> the cut as it was). A cut changed afterwards counts again. */
  setAside: Record<string, string>;
  shortenOwnCuts(): void;
  useOwnCuts(): void;
  /** The moment opened for editing on the timeline, if any. */
  editingId: string | null;
  /** The piece of the open moment selected on the timeline, by index. */
  selectedPiece: number | null;
  /** States of the open moment before each change, newest last (one drag is one entry). */
  history: MomentEdit[];
  /** Incremented to re-zoom and scroll to the open moment. */
  focusNonce: number;
  /** Choices for the open moment: what the trailer plays, and the user's own cut. */
  versions: { trailer: { start: number; end: number }[] | null; mine: { start: number; end: number }[] | null } | null;
  openMoment(id: string): void;
  closeMoment(): void;
  pickVersion(which: "trailer" | "mine"): void;
  selectPiece(index: number | null): void;
  /** Zooms and scrolls back to the open moment. */
  showMoment(): void;
  /** Records a state to undo back to; a drag calls it once, before its first change. */
  pushHistory(edit: MomentEdit): void;
  /** Records the saved edit (or `fallback`, the moment's default) and then saves `next`. */
  changeMoment(next: MomentEdit, fallback?: MomentEdit): void;
  undoMoment(): void;
  /** A short name for each moment, by laugh id. */
  titles: Record<string, string>;
  naming: { done: number; total: number } | null;
  /** Who made the names just asked for. */
  namedBy: string[];
  namingError: string | null;
  /** Names the moments that have none yet. Needs captions and the desktop app. */
  nameClips(): Promise<void>;
  /** Puts back what was saved for this project. `key` is recapKey() of its clips now. */
  restore(projectId: string, key: string): void;
  /** Cuts as they were before "Fit to 30 s", for its undo. */
  beforeFit: Record<string, MomentEdit> | null;
  /** Gives every picked moment its one length. */
  prepare(): void;
  fitAll(seconds: number): void;
  undoFit(): void;
  setOrder(ids: string[]): void;
}

let currentController: AbortController | null = null;
let runId = 0;
let makeController: AbortController | null = null;
let makeRunId = 0;
let beforeEdit: { id: string; edit: MomentEdit | undefined; shown: string } | null = null;

function trailerCutFor(s: RecapState, id: string): { start: number; end: number }[] | null {
  const project = useEditor.getState().project;
  const laughs = s.laughs ?? [];
  if (!project || s.polish.length <= 0 || !s.kept.includes(id)) return null;
  const duration = layoutClips(project.clips).reduce((max, l) => Math.max(max, l.end), 0);
  const extra = (s.opener && s.shotSeconds > 0 ? s.shotSeconds : 0) + s.photos.length * PHOTO_SECONDS + (s.polish.endCard ? END_CARD_SECONDS : 0);
  // As if this moment had no cut of its own.
  const cuts = { ...activeCuts(s.edits, s.setAside) };
  delete cuts[id];
  const fit = fitMoments(laughs.filter((l) => s.kept.includes(l.id)), cuts, project.cues ?? [], duration, s.polish.length, extra, openingId(laughs, s.kept, s.opensWith));
  return fit.edits[id]?.pieces.map((p) => ({ ...p })) ?? null;
}

function showInfo(s: RecapState) {
  const project = useEditor.getState().project;
  if (!project) return null;
  const duration = layoutClips(project.clips).reduce((max, l) => Math.max(max, l.end), 0);
  const extra = (s.opener && s.shotSeconds > 0 ? s.shotSeconds : 0) + s.photos.length * PHOTO_SECONDS + (s.polish.endCard ? END_CARD_SECONDS : 0);
  return { project, duration, extra, cues: project.cues ?? [] };
}

export const useRecap = create<RecapState>((set, get) => ({
  key: "",
  laughs: null,
  job: null,
  error: null,
  kept: [],
  beforeFit: null,
  toggleKeep: (id) => {
    const s = get();
    if (s.kept.includes(id)) {
      set({ kept: s.kept.filter((k) => k !== id), beforeFit: null });
      return;
    }
    const info = showInfo(s);
    const laugh = s.laughs?.find((l) => l.id === id);
    const edits = s.edits[id] || !info || !laugh ? s.edits : { ...s.edits, [id]: defaultEdit(laugh, info.cues, info.duration) };
    set({ kept: [...s.kept, id], edits, beforeFit: null });
  },
  prepare: () => {
    const s = get();
    const info = showInfo(s);
    if (!info || !s.laughs) return;
    const done = s.polish.length === 0 && Object.keys(s.setAside).length === 0 && s.kept.every((id) => s.edits[id]);
    if (done) return;
    const edits = oneLengthEach(s.laughs, s.kept, s.edits, s.setAside, info.cues, info.duration, s.polish.length, info.extra, openingId(s.laughs, s.kept, s.opensWith));
    const polish = { ...s.polish, length: 0 as const };
    savePolish(polish);
    set({ edits, setAside: {}, polish });
  },
  fitAll: (seconds) => {
    const s = get();
    const info = showInfo(s);
    if (!info || !s.laughs) return;
    const fit = fitTo(s.laughs, s.kept, info.cues, info.duration, seconds, info.extra, openingId(s.laughs, s.kept, s.opensWith));
    set({ beforeFit: s.edits, edits: { ...s.edits, ...fit.edits } });
  },
  undoFit: () => {
    const before = get().beforeFit;
    if (before) set({ edits: before, beforeFit: null });
  },
  setOrder: (ids) => set({ order: ids, opensWith: ids[0] ?? null }),
  names: {},
  setName: (index, name) => {
    set((s) => {
      const names = { ...s.names, [index]: name };
      const projectId = useEditor.getState().project?.id;
      if (projectId) {
        saveRecap(projectId, { names, closing: s.closing });
      }
      return { names };
    });
  },
  closing: "Like and follow for the next show",
  setClosing: (text) => {
    set((s) => {
      const projectId = useEditor.getState().project?.id;
      if (projectId) {
        saveRecap(projectId, { names: s.names, closing: text });
      }
      return { closing: text };
    });
  },
  keepOnly: (ids) => {
    set({ kept: ids });
  },
  opensWith: null,
  setOpensWith: (id) => {
    const s = get();
    const order = id && s.order.length ? [id, ...currentOrder(s.order, s.laughs ?? [], s.kept, s.opensWith).filter((other) => other !== id)] : s.order;
    set({ opensWith: id, order });
  },
  order: [],
  moveMoment: (id, delta) => {
    const s = get();
    const next = moveId(currentOrder(s.order, s.laughs ?? [], s.kept, s.opensWith), id, delta);
    // Whatever is first opens the trailer.
    set({ order: next, opensWith: next[0] ?? null });
  },
  resetOrder: () => set({ order: [], opensWith: null }),
  hookWords: "",
  setHookWords: (text) => {
    set((s) => {
      const projectId = useEditor.getState().project?.id;
      if (projectId) saveHook(projectId, { hookWords: text, shotSeconds: s.shotSeconds });
      return { hookWords: text };
    });
  },
  shotSeconds: DEFAULT_SHOT,
  setShotSeconds: (seconds) => {
    set((s) => {
      const projectId = useEditor.getState().project?.id;
      if (projectId) saveHook(projectId, { hookWords: s.hookWords, shotSeconds: seconds });
      return { shotSeconds: seconds };
    });
  },
  suggestion: null,
  suggesting: false,
  suggestError: null,
  suggestHook: async () => {
    const project = useEditor.getState().project;
    const ask = hookSuggester();
    const laughs = get().laughs ?? [];
    const kept = get().kept;
    if (!ask || !project || !laughs.length || !kept.length || get().suggesting) return;
    const cues = project.cues ?? [];
    if (!cues.length) {
      set({ suggestError: "Add captions in Subtitles first." });
      return;
    }

    const askA = hookAsk(laughs, kept, (laugh) => momentText(laugh, cues));
    if (!askA.moments.length) {
      set({ suggestError: "There are no words in your added moments to use." });
      return;
    }

    const myRunId = runId;
    set({ suggesting: true, suggestError: null });
    try {
      const reply = await ask(askA.moments);
      if (myRunId !== runId) return;
      const lines = (Array.isArray(reply.lines) ? reply.lines : [])
        .map((line) => (typeof line === "string" ? line.trim() : ""))
        .filter((line) => line.length > 0 && isCleanTitle(line));
      const why = typeof reply.why === "string" && isCleanTitle(reply.why) ? reply.why.trim() : "";
      if (!lines.length) {
        set({ suggesting: false, suggestError: "The suggestions could not be used. Try again." });
        return;
      }
      const openId =
        typeof reply.open === "number" && reply.open >= 0 && reply.open < askA.ids.length
          ? askA.ids[reply.open]
          : null;
      const by = typeof reply.by === "string" && reply.by.trim() ? reply.by : "DeepSeek";
      set({
        suggesting: false,
        suggestion: { lines, openId, why, by },
      });
    } catch (e) {
      if (myRunId !== runId) return;
      set({ suggesting: false, suggestError: plainError(e) });
    }
  },
  opener: null,
  openerJob: null,
  openerError: null,
  loadOpener: async () => {
    set({ opener: await loadSavedOpener() });
  },
  addOpener: async (file, startText, seconds) => {
    if (get().openerJob) return;
    const start = parseClock(startText);
    if (start === null) {
      set({ openerError: "Start at must be a time like 0:00." });
      return;
    }
    if (!Number.isFinite(seconds) || seconds < 0.5 || seconds > 10) {
      set({ openerError: "Seconds must be between 0.5 and 10." });
      return;
    }
    set({ openerJob: { message: "Opening the video", progress: null }, openerError: null });
    try {
      const cut = await whileBusy(() =>
        cutPieces(file, [{ start, seconds }], {
          onStatus: (message) => set({ openerJob: { message, progress: null } }),
          onProgress: (progress) => set({ openerJob: { message: "Cutting the opening shot", progress } }),
        }),
      );
      const opener: Opener = { name: file.name, blob: cut, seconds };
      await saveOpener(opener);
      set({ opener, openerJob: null });
    } catch (e) {
      set({ openerJob: null, openerError: e instanceof Error ? e.message : String(e) });
    }
  },
  removeOpener: async () => {
    await clearOpener();
    set({ opener: null, openerError: null });
  },
  polish: loadPolish(),
  setPolish: (patch) => {
    const polish = { ...get().polish, ...patch };
    savePolish(polish);
    set({ polish });
  },
  song: null,
  songError: null,
  loadSong: async () => {
    set({ song: await loadSavedSong() });
  },
  addSong: async (file) => {
    const song: SavedSong = { name: file.name, blob: file };
    try {
      await saveSong(song);
      set({ song, songError: null, polish: { ...get().polish, music: true } });
      savePolish(get().polish);
    } catch (e) {
      set({ songError: e instanceof Error ? e.message : String(e) });
    }
  },
  removeSong: async () => {
    await clearSong();
    set({ song: null, songError: null });
  },
  photos: [],
  endPhoto: null,
  photoError: null,
  loadPhotos: async () => {
    set({ photos: await loadSavedPhotos(), endPhoto: await loadEndPhoto() });
  },
  addPhotos: async (files) => {
    const photos = [...get().photos, ...files.map((f) => ({ name: f.name, blob: f as Blob }))].slice(0, MAX_PHOTOS);
    try {
      await savePhotos(photos);
      set({ photos, photoError: null });
    } catch (e) {
      set({ photoError: e instanceof Error ? e.message : String(e) });
    }
  },
  removePhoto: async (index) => {
    const photos = get().photos.filter((_, i) => i !== index);
    await savePhotos(photos);
    set({ photos, photoError: null });
  },
  setEndPhoto: async (file) => {
    const endPhoto = file ? { name: file.name, blob: file as Blob } : null;
    try {
      await saveEndPhoto(endPhoto);
      set({ endPhoto, photoError: null });
    } catch (e) {
      set({ photoError: e instanceof Error ? e.message : String(e) });
    }
  },
  making: null,
  trailerId: null,
  make: async () => {
    if (get().making || get().job || get().openerJob) return;
    const project = useEditor.getState().project;
    if (!project) return;
    const laughs = get().laughs ?? [];
    const kept = get().kept;
    const keptLaughs = laughs.filter((l) => kept.includes(l.id));
    if (keptLaughs.length === 0) return;

    const duration = layoutClips(project.clips).reduce((max, l) => Math.max(max, l.end), 0);
    const sets = findSets(project.cues ?? [], duration);
    const names = get().names;
    const closing = get().closing;
    const opener = get().opener;
    const edits = get().edits;
    const hookWords = get().hookWords.trim();
    const shotSeconds = get().shotSeconds;

    const polish = get().polish;
    const song = get().song;
    // The user's own cuts are only set aside when asked; they are never deleted.
    const cuts = polish.length > 0 ? activeCuts(edits, get().setAside) : edits;
    const photos = get().photos;
    const endPhoto = get().endPhoto;
    const extra = (opener && shotSeconds > 0 ? shotSeconds : 0) + photos.length * PHOTO_SECONDS + (polish.endCard ? END_CARD_SECONDS : 0);
    // A chosen length trims the moments, and drops the weakest when they cannot all fit.
    const fit = polish.length > 0
      ? fitMoments(keptLaughs, cuts, project.cues ?? [], duration, polish.length, extra, openingId(laughs, kept, get().opensWith))
      : null;
    const ids = fit ? fit.ids : kept;
    const custom = get().order;
    const ranges = custom.length
      ? orderedRanges(currentOrder(custom, laughs, ids, get().opensWith), laughs, fit ? { ...cuts, ...fit.edits } : edits, project.cues ?? [], duration)
      : trailerOrder(laughs, ids, fit ? { ...cuts, ...fit.edits } : edits, project.cues ?? [], duration, get().opensWith);

    const controller = new AbortController();
    makeController = controller;
    const myRunId = ++makeRunId;

    set({ making: { message: "Starting", progress: null }, error: null, trailerId: null });

    try {
      const result = await makeTrailer({
        source: project,
        laughs: keptLaughs.filter((l) => ids.includes(l.id)).map((l) => ({ start: l.start, end: l.end })),
        ranges,
        signal: controller.signal,
        onProgress: (message, progress) => {
          if (myRunId !== makeRunId) return;
          set({ making: { message, progress } });
        },
        nameAt: (t) => {
          const i = setAt(sets, t);
          return i < 0 ? "" : (names[i] ?? sets[i].name);
        },
        closing,
        opener: opener?.blob,
        openerSeconds: shotSeconds,
        hookWords,
        openingPhotos: photos.map((p) => p.blob),
        endPhoto: endPhoto?.blob,
        polish: {
          punchy: polish.punchy,
          evenVolume: polish.evenVolume,
          punchIn: polish.punchIn,
          endCard: polish.endCard,
          endDetails: polish.endDetails,
          titleStyle: polish.titleStyle,
          photosFirst: polish.photosFirst,
          endStyle: polish.endStyle,
          endLayout: polish.endLayout,
          music: polish.music && song ? song.blob : null,
        },
      });
      recordTrailer(project.id, result.id, Date.now());
      if (myRunId !== makeRunId) return;
      set({ trailerId: result.id, making: null });
    } catch (e) {
      if (myRunId !== makeRunId) return;
      if (e instanceof DOMException && e.name === "AbortError") {
        set({ making: null });
      } else {
        set({ error: e instanceof Error ? e.message : String(e), making: null });
      }
    } finally {
      if (myRunId === makeRunId) {
        makeController = null;
      }
    }
  },
  cancelMake: () => {
    makeController?.abort();
    makeRunId++;
    set({ making: null });
  },
  run: async () => {
    if (get().job) return;
    const project = useEditor.getState().project;
    if (!project || !project.clips.length) return;

    const key = recapKey(project.id, project.clips);
    const controller = new AbortController();
    currentController = controller;
    const myRunId = ++runId;

    const previous = loadSession(project.id);
    const saved = loadRecap(project.id);
    set({ key, job: { message: "Starting", progress: null }, error: null, laughs: null, kept: [], names: saved.names, closing: saved.closing ?? "Like and follow for the next show", trailerId: null, edits: {}, setAside: {}, titles: {}, naming: null, namedBy: [], namingError: null, editingId: null, selectedPiece: null, history: [], opensWith: null, hookWords: saved.hookWords, shotSeconds: saved.shotSeconds, suggestion: null, suggesting: false, suggestError: null, order: [] });

    try {
      const laughs = await findLaughs({
        clips: project.clips,
        signal: controller.signal,
        onProgress: (message, progress) => {
          if (myRunId !== runId) return;
          set({ job: { message, progress } });
        },
      });
      if (myRunId !== runId) return;
      const same = previous && previous.key === key ? previous : null;
      const ids = new Set(laughs.map((l) => l.id));
      set({
        laughs,
        job: null,
        kept: same ? same.kept.filter((id) => ids.has(id)) : [],
        edits: same ? Object.fromEntries(Object.entries(same.edits).filter(([id]) => ids.has(id))) : {},
        opensWith: same?.opensWith && ids.has(same.opensWith) ? same.opensWith : null,
        order: same?.order?.filter((id) => ids.has(id)) ?? [],
        setAside: same?.setAside ?? {},
      });
      // Start done: one moment from each comic, or the six biggest.
      if (!get().kept.length) {
        const info = showInfo(get());
        const sets = info ? findSets(info.cues, info.duration) : [];
        const best = sets.length ? oneEach(laughs, sets) : laughs.slice(0, 6).map((l) => l.id);
        for (const id of best) get().toggleKeep(id);
      }
      get().prepare();
      if (isOnWebsite()) {
        const savedTitles = loadRecap(project.id).titles;
        set({ titles: matchTitles(laughs, savedTitles) });
      } else {
        void get().nameClips();
      }
    } catch (e) {
      if (myRunId !== runId) return;
      if (e instanceof DOMException && e.name === "AbortError") {
        set({ job: null });
        get().restore(project.id, key);
      } else {
        set({ job: null });
        get().restore(project.id, key);
        set({ error: e instanceof Error ? e.message : String(e) });
      }
    } finally {
      if (myRunId === runId) {
        currentController = null;
      }
    }
  },
  cancel: () => {
    currentController?.abort();
    // The cancelled run may still report progress (its sound is still being read): ignore it from here.
    runId++;
    set({ job: null });
    const key = get().key;
    get().restore(key.split("|")[0], key);
  },
  restore: (projectId, key) => {
    const s = get();
    if (s.job || s.making) return;
    if (s.key === key && s.laughs) return;
    const session = loadSession(projectId);
    const match = session && session.key === key ? session : null;
    // The same video, changed since: keep what is in memory, the panel says it is out of date.
    if (!match && s.laughs && s.key.split("|")[0] === projectId) return;
    runId++;
    const saved = loadRecap(projectId);
    set({ key: match ? match.key : "", laughs: match ? match.laughs : null, kept: match ? match.kept : [], edits: match ? match.edits : {}, opensWith: match ? match.opensWith : null, names: saved.names, closing: saved.closing ?? "Like and follow for the next show", hookWords: saved.hookWords, shotSeconds: saved.shotSeconds, titles: match ? matchTitles(match.laughs, saved.titles) : {}, error: null, trailerId: null, naming: null, namedBy: [], namingError: null, editingId: null, selectedPiece: null, history: [], suggestion: null, suggesting: false, suggestError: null, order: match?.order ?? [], setAside: match?.setAside ?? {} });
    // Before this was per show, "Shorten them too" was one switch for everything: carry it over once.
    if (match && !match.setAside && !get().polish.keepMine) {
      const polish = { ...get().polish, keepMine: true };
      savePolish(polish);
      set({ polish, setAside: snapshotCuts(Object.keys(match.edits), match.edits) });
    }
  },
  titles: {},
  naming: null,
  namedBy: [],
  namingError: null,
  nameClips: async () => {
    const project = useEditor.getState().project;
    const laughs = get().laughs;
    const ask = namer();
    if (!ask || !project || !laughs?.length || get().naming) return;
    const cues = project.cues ?? [];
    if (!cues.length) return;

    // Names already made for this project are kept: only the rest are asked for.
    const titles = matchTitles(laughs, loadRecap(project.id).titles);
    const wanted = laughs
      .filter((l) => !titles[l.id])
      .map((laugh) => ({ laugh, text: momentText(laugh, cues) }))
      .filter((w) => w.text);
    set({ titles, namingError: null });
    if (!wanted.length) return;

    const myRunId = runId;
    set({ naming: { done: 0, total: wanted.length } });
    try {
      let done = 0;
      for (const group of batches(wanted, 10)) {
        const reply = await ask(group.map((w) => w.text));
        if (myRunId !== runId) return;
        const fresh: Record<string, string> = {};
        const keep: Record<string, string> = {};
        group.forEach(({ laugh }, i) => {
          const title = reply.titles[i];
          if (!title || !isCleanTitle(title)) return;
          fresh[laugh.id] = title;
          keep[titleKey(laugh)] = title;
        });
        saveTitles(project.id, keep);
        done += group.length;
        set((s) => ({
          titles: { ...s.titles, ...fresh },
          namedBy: s.namedBy.includes(reply.by) ? s.namedBy : [...s.namedBy, reply.by],
          naming: { done, total: wanted.length },
        }));
      }
      set({ naming: null });
    } catch (e) {
      if (myRunId !== runId) return;
      const why = plainError(e);
      set({ naming: null, namingError: why });
    }
  },
  edits: {},
  setAside: {},
  shortenOwnCuts: () => {
    const s = get();
    set({ setAside: { ...s.setAside, ...snapshotCuts(s.kept, s.edits) } });
  },
  useOwnCuts: () => set({ setAside: {} }),
  setEdit: (id, edit) => {
    set((s) => {
      const edits = { ...s.edits };
      if (edit === null) {
        delete edits[id];
      } else {
        edits[id] = edit;
      }
      return { edits };
    });
  },
  editingId: null,
  selectedPiece: null,
  history: [],
  focusNonce: 0,
  versions: null,
  openMoment: (id) => {
    if (get().editingId && get().editingId !== id) get().closeMoment();
    const s = get();
    const trailer = trailerCutFor(s, id);
    const own = s.edits[id];
    const mine = own ? own.pieces.map((p) => ({ ...p })) : null;
    const set_aside = own !== undefined && activeCuts(s.edits, s.setAside)[id] === undefined;
    // No cut of their own in use: show what the trailer plays, so that is what gets changed.
    const edits = trailer && (!own || set_aside) ? { ...s.edits, [id]: { pieces: trailer.map((p) => ({ ...p })) } } : s.edits;
    const shown = edits[id];
    beforeEdit = edits !== s.edits && shown ? { id, edit: own, shown: JSON.stringify(shown.pieces) } : null;
    set({ editingId: id, selectedPiece: null, history: [], edits, versions: { trailer, mine } });
  },
  closeMoment: () => {
    const s = get();
    const b = beforeEdit;
    beforeEdit = null;
    let edits = s.edits;
    // Opened on the trailer's version and left as it was: put back what was there.
    if (b && b.id === s.editingId && edits[b.id] && JSON.stringify(edits[b.id].pieces) === b.shown) {
      edits = { ...edits };
      if (b.edit) edits[b.id] = b.edit;
      else delete edits[b.id];
    }
    set({ editingId: null, selectedPiece: null, history: [], versions: null, edits });
  },
  pickVersion: (which) => {
    const s = get();
    const id = s.editingId;
    const pieces = s.versions?.[which];
    if (!id || !pieces) return;
    const current = s.edits[id];
    const setAside = { ...s.setAside };
    // Picking a version means using it, even if it was set aside before.
    delete setAside[id];
    set({ edits: { ...s.edits, [id]: { pieces: pieces.map((p) => ({ ...p })) } }, setAside, history: current ? [...s.history, current] : s.history });
  },
  selectPiece: (index) => {
    set({ selectedPiece: index });
  },
  showMoment: () => {
    set((s) => ({ focusNonce: s.focusNonce + 1 }));
  },
  pushHistory: (edit) => {
    set((s) => ({ history: [...s.history, edit] }));
  },
  changeMoment: (next, fallback) => {
    set((s) => {
      const id = s.editingId;
      if (!id) return {};
      const before = s.edits[id] ?? fallback;
      const edits = { ...s.edits, [id]: next };
      return before ? { edits, history: [...s.history, before] } : { edits };
    });
  },
  undoMoment: () => {
    set((s) => {
      const id = s.editingId;
      if (!id || !s.history.length) return {};
      const prev = s.history[s.history.length - 1];
      return { edits: { ...s.edits, [id]: prev }, history: s.history.slice(0, -1) };
    });
  },
}));

// Everything chosen is written down as it changes, so closing the app loses nothing.
useRecap.subscribe((s, prev) => {
  if (!s.laughs || !s.key) return;
  if (s.key === prev.key && s.laughs === prev.laughs && s.kept === prev.kept && s.edits === prev.edits && s.opensWith === prev.opensWith && s.order === prev.order && s.setAside === prev.setAside) return;
  saveSession(s.key.split("|")[0], { key: s.key, laughs: s.laughs, kept: s.kept, edits: s.edits, opensWith: s.opensWith, order: s.order, setAside: s.setAside });
});
