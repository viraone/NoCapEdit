"use client";

import { useRef, useState } from "react";
import { ImageIcon } from "lucide-react";
import { Card } from "./dialogParts";
import { cropNote, fitPicture } from "@/lib/phone/postPicture";
import type { Still } from "@/lib/phone/projectStill";

export interface ChosenPicture {
  data: Uint8Array;
  name: string;
  width: number;
  height: number;
  url: string;
  stillFits?: () => boolean;
}

export function PostPictureCard({ picture, onChange, projectStill }: { picture: ChosenPicture | null; onChange: (picture: ChosenPicture | null) => void; projectStill?: () => Promise<Still> }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevUrlRef = useRef<string | null>(null);

  const pick = () => {
    setError(null);
    inputRef.current?.click();
  };

  const loadFile = async (file: File, stillFits?: () => boolean) => {
    setBusy(true);
    setError(null);
    try {
      const bitmap = await createImageBitmap(file);
      const size = fitPicture(bitmap.width, bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      if (!blob) throw new Error("no blob");
      const data = new Uint8Array(await blob.arrayBuffer());
      const url = URL.createObjectURL(blob);
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
      prevUrlRef.current = url;
      onChange({ data, name: file.name, width: size.width, height: size.height, url, ...(stillFits ? { stillFits } : {}) });
    } catch {
      if (prevUrlRef.current) {
        URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = null;
      }
      onChange(null);
      setError("That picture could not be read.");
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await loadFile(file);
  };

  const takeFromProject = async () => {
    if (!projectStill) return;
    setBusy(true);
    setError(null);
    try {
      const still = await projectStill();
      await loadFile(still.file, still.stillFits);
    } catch (e) {
      onChange(null);
      setError(e instanceof Error ? e.message : "The picture could not be taken from the project.");
      setBusy(false);
    }
  };

  const note = picture ? cropNote(picture.width, picture.height) : "";

  return (
    <Card icon={<ImageIcon size={16} />} tone="bg-sys-blue/15 text-sys-blue">
      <h4 className="text-[13px] font-semibold text-white">Picture</h4>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void onFile(e)} data-post-picture-input />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={pick}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-[12px] font-semibold normal-case text-white transition enabled:hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {picture ? "Change picture" : "Choose picture"}
        </button>
        {projectStill && (
          <button
            type="button"
            onClick={() => void takeFromProject()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-[12px] font-semibold normal-case text-white transition enabled:hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-45"
            data-post-from-project
          >
            Use this project
          </button>
        )}
      </div>
      {error && <p className="rf-read-note rf-error">{error}</p>}
      {picture ? (
        <div className="space-y-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picture.url} alt="The picture to post" className="max-h-48 w-full rounded-xl object-contain" data-post-picture />
          <p className="rf-read-face text-[12px] text-white/55">
            {picture.name} · {picture.width} × {picture.height}
          </p>
          {note && <p className="rf-read-note rf-warn">{note}</p>}
        </div>
      ) : (
        <p className="rf-read-face text-[12px] leading-snug text-white/55">
          Your flyer, as a JPEG, PNG or WebP. It is posted to the feed as a still picture, not a Reel.
          {projectStill && " Or use this project: the frame the playhead is on becomes a still picture, with no motion or sound."}
        </p>
      )}
    </Card>
  );
}
