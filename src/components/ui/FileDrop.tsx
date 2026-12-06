"use client";
import { useRef, useState, type ReactNode } from "react";
import { cx } from "@/lib/utils/cx";
import { canLinkFiles, type HandleLike } from "@/lib/storage/assetHandle";

type FileDropProps = {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[], handles?: (HandleLike | undefined)[]) => void | Promise<void>;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  linkable?: boolean;
};

function isElectron(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent.includes("Electron");
}

function filterFiles(files: File[], accept: string): File[] {
  if (!accept) return files;
  const patterns = accept.split(",").map((s) => s.trim()).filter(Boolean);
  if (!patterns.length) return files;
  return files.filter((f) =>
    patterns.some((p) => {
      if (p.startsWith(".")) return f.name.toLowerCase().endsWith(p.toLowerCase());
      if (p.endsWith("/*")) return f.type.startsWith(p.slice(0, -1));
      return f.type === p;
    }),
  );
}

export function FileDrop({ accept, multiple, onFiles, children, className, disabled, linkable }: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const useLinking = !!linkable && canLinkFiles(window) && !isElectron();

  const openPicker = async () => {
    const picker = (window as unknown as { showOpenFilePicker: (o: object) => Promise<HandleLike[]> }).showOpenFilePicker;
    try {
      const handles = await picker.call(window, {
        multiple: !!multiple,
        types: [{ description: "Video or image", accept: { "video/*": [], "image/*": [] } }],
      });
      const files: File[] = [];
      const outHandles: (HandleLike | undefined)[] = [];
      for (const h of handles) {
        try {
          const file = await h.getFile();
          files.push(file);
          outHandles.push(h);
        } catch {
          // skip handles that fail to yield a file
        }
      }
      const filtered = filterFiles(files, accept);
      const filteredHandles = filtered.map((f) => outHandles[files.indexOf(f)]);
      if (filtered.length) onFiles(filtered, filteredHandles);
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      inputRef.current?.click();
    }
  };

  const openInput = () => inputRef.current?.click();

  const handleClick = () => {
    if (disabled) return;
    if (useLinking) void openPicker();
    else openInput();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    // Owns Space itself: stop it from also toggling playback (EditorShell's global shortcut).
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) {
      if (useLinking) void openPicker();
      else openInput();
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (disabled) return;

    const legacy = Array.from(e.dataTransfer.files);

    if (useLinking) {
      const items = Array.from(e.dataTransfer.items);
      const lookups = items
        .filter((item) => item.kind === "file")
        .map((item) => {
          const fn = (item as { getAsFileSystemHandle?: () => Promise<HandleLike | null> }).getAsFileSystemHandle;
          return typeof fn === "function" ? fn.call(item) : Promise.resolve(null);
        });

      try {
        const resolved = await Promise.all(lookups);
        const files: File[] = [];
        const handles: (HandleLike | undefined)[] = [];
        let ok = true;
        for (const h of resolved) {
          if (!h || (h as { kind?: string }).kind !== "file") {
            ok = false;
            break;
          }
          const file = await h.getFile();
          files.push(file);
          handles.push(h);
        }
        if (ok && files.length) {
          const filtered = filterFiles(files, accept);
          const filteredHandles = filtered.map((f) => handles[files.indexOf(f)]);
          if (filtered.length) onFiles(filtered, filteredHandles);
          return;
        }
      } catch {
        // fall through to legacy path
      }

      if (legacy.length) onFiles(multiple ? legacy : legacy.slice(0, 1));
      return;
    }

    if (legacy.length) onFiles(multiple ? legacy : legacy.slice(0, 1));
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => void handleDrop(e)}
      className={cx(
        "cursor-pointer rounded-xl border border-dashed px-4 py-5 text-center transition-colors",
        over ? "border-sys-blue bg-sys-blue/10" : "border-sys-gray3 hover:border-sys-gray2 hover:bg-sys-gray5/60",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      {children}
    </div>
  );
}
