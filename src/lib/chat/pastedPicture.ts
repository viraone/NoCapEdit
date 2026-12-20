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
  file: File | null;
  put: (file: File) => void;
  clear: () => void;
  take: () => File | null;
}>((set, get) => ({
  file: null,
  put: (file) => set({ file }),
  clear: () => set({ file: null }),
  take: () => {
    const file = get().file;
    set({ file: null });
    return file;
  },
}));

/** A line for the chat's facts, so the model knows a pasted picture is waiting. "" when none. */
export function pastedFacts(waiting: boolean): string {
  if (!waiting) {
    return "";
  }
  return "\nPASTED PICTURE: the user pasted a picture into the chat and it is waiting. When they say where it goes (or just to add it), use add_picture: it uses the pasted picture, no file window opens.\n";
}
