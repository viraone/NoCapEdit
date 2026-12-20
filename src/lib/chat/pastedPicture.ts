import { create } from "zustand";

/** What a paste event carries (the browser's DataTransfer has this shape). */
export type PasteData = {
  files?: ArrayLike<File>;
  items?: ArrayLike<{ kind: string; type: string; getAsFile(): File | null }>;
} | null | undefined;

/** The first picture in a paste, or null when the paste holds none (plain text, a video, nothing). */
export function imageFromPaste(data: PasteData): File | null {
  if (!data) {
    return null;
  }

  const files = data.files;
  if (files) {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file && file.type.startsWith("image/")) {
        return file;
      }
    }
  }

  const items = data.items;
  if (items) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item && item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          return file;
        }
      }
    }
  }

  return null;
}

export const usePastedPicture = create<{
  /** Pasted and showing above the message box, not sent yet. */
  file: File | null;
  /** The picture that went with the last message, and the project it was sent in. */
  sent: { file: File; projectId: string } | null;
  put: (file: File) => void;
  /** The ✕ on the strip: forgets the one not sent yet. `sent` stays. */
  clear: () => void;
  /** A message is being sent in this project: returns the picture that goes with it, or null. */
  sendWith: (projectId: string) => File | null;
  /** For "add it to my video": the picture not sent yet, else the one last sent in this project; forgets both. */
  take: (projectId?: string) => File | null;
  /** The chat was cleared: forgets both. */
  forget: () => void;
}>((set, get) => ({
  file: null,
  sent: null,
  put: (file) => set({ file }),
  clear: () => set({ file: null }),
  sendWith: (projectId) => {
    const state = get();
    if (state.file !== null) {
      set({ sent: { file: state.file, projectId }, file: null });
    }
    const sent = get().sent;
    if (sent !== null) {
      if (sent.projectId === projectId) {
        return sent.file;
      }
      set({ sent: null });
      return null;
    }
    return null;
  },
  take: (projectId) => {
    const state = get();
    const sent = state.sent && state.sent.projectId === projectId ? state.sent.file : null;
    const result = state.file ?? sent;
    set({ file: null, sent: null });
    return result;
  },
  forget: () => set({ file: null, sent: null }),
}));

/** A line for the chat's facts, so the model knows a pasted picture is waiting. "" when none. */
export function pastedFacts(waiting: boolean): string {
  if (!waiting) {
    return "";
  }
  return "\nPICTURE: the user's newest message comes with a picture they pasted into the chat (often a screenshot of this app). Look at it and answer what they ask about it. Do NOT use add_picture unless they ask to put the picture on the video; if they do, add_picture uses this picture and no file window opens.\n";
}
