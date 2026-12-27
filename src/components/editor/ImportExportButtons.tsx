"use client";
import { useRef } from "react";
import { Upload, Share } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { useImportClips } from "@/components/panels/useImportClips";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/utils/cx";

/** Stacked "Import clips" and "Export video" buttons placed directly under the Projects button. */
export function ImportExportButtons({ className }: { className?: string }) {
  const setTool = useEditor((s) => s.setTool);
  const { onFiles, busy } = useImportClips();
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className={cx("flex shrink-0 flex-col items-stretch gap-1.5", className)} data-import-export-stack>
      <input
        ref={fileRef}
        type="file"
        accept="video/*,image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      <Button variant="secondary" size="bar" onClick={() => fileRef.current?.click()} disabled={busy} data-import-clips>
        <Upload size={17} /> Import clips
      </Button>
      <Button variant="primary" size="bar" onClick={() => setTool("export")} data-export-video>
        <Share size={17} /> Export video
      </Button>
    </div>
  );
}
