"use client";

import { useState, useEffect, useRef } from "react";
import { ChosenPicture } from "./PostPictureCard";
import {
  rickshawBridge,
  showCaption,
  showFriday,
  dateWarning,
  cleanHandle,
  comicHandles,
  Comic,
} from "@/lib/phone/rickshawPost";
import { handlesBridge } from "@/lib/phone/handleSuggest";

export default function RickshawButton({
  picture,
  takePicture,
  onFill,
}: {
  picture: ChosenPicture | null;
  takePicture: (() => Promise<ChosenPicture>) | null;
  onFill: (caption: string, handles: string[]) => void;
}) {
  const bridge = rickshawBridge();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [rows, setRows] = useState<Comic[] | null>(null);
  const [picUrl, setPicUrl] = useState<string | null>(null);
  const [date, setDate] = useState<{ month: number; day: number } | null>(null);
  const [guessed, setGuessed] = useState<string[]>([]);

  const onFillRef = useRef(onFill);
  const pictureRef = useRef(picture);
  const mountedRef = useRef(true);

  useEffect(() => {
    onFillRef.current = onFill;
    pictureRef.current = picture;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  if (!bridge) return null;

  const read = async () => {
    setError(null);
    setNote(null);
    setRows(null);
    setDate(null);
    setGuessed([]);
    setWorking(true);
    try {
      let pic = picture;
      if (!pic) {
        if (!takePicture) {
          setError("Choose the flyer picture first.");
          return;
        }
        pic = await takePicture();
      }
      if (!pic) {
        setError("Choose the flyer picture first.");
        return;
      }

      const reply = await bridge.read(pic.data);
      if (!reply.ok) {
        setError(reply.reason);
        return;
      }

      let comics = reply.comics;
      const filledNames: string[] = [];
      const hb = handlesBridge();
      if (hb) {
        try {
          const list = await hb.list();
          const people = list.people;
          comics = comics.map((c) => {
            if (c.handle !== "") return c;
            const nameLower = c.name.trim().toLowerCase();
            const matches = people.filter((p) => p.name.trim().toLowerCase() === nameLower);
            if (matches.length === 1) {
              filledNames.push(c.name);
              return { ...c, handle: matches[0].handle };
            }
            return c;
          });
          setGuessed(filledNames);
        } catch {
          // ignore failed call
        }
      }

      setRows(comics);
      setPicUrl(pic.url);
      setDate(reply.date);

      if (filledNames.length === 0 && mountedRef.current) {
        const latestPic = pictureRef.current;
        if (latestPic === null || latestPic.url === pic.url) {
          const friday = showFriday(new Date());
          const caption = showCaption(comics, friday);
          if (caption !== null) {
            onFillRef.current(caption, comicHandles(comics));
            let msg = "Caption filled in. Check it and Tag people.";
            const missing = comics.filter((r) => !cleanHandle(r.handle));
            if (missing.length > 0) {
              const names = missing.map((r) => r.name).join(", ");
              msg += ` No handle for ${names}, so the name is printed.`;
            }
            setNote(msg);
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setWorking(false);
    }
  };

  const updateRow = (index: number, field: keyof Comic, value: string) => {
    if (!rows) return;
    const newRows = rows.map((r, i) => (i === index ? { ...r, [field]: value } : r));
    setRows(newRows);
    setError(null);
    setNote(null);
    if (field === "handle") {
      const name = rows[index].name;
      setGuessed((prev) => prev.filter((n) => n !== name));
    }
  };

  const fill = async () => {
    if (!rows) return;
    const friday = showFriday(new Date());
    const caption = showCaption(rows, friday);
    if (!caption) return;

    setError(null);
    setNote(null);

    onFill(caption, comicHandles(rows));

    try {
      const savedRows = rows.map((r) => ({
        ...r,
        handle: cleanHandle(r.handle) ?? "",
      }));
      const res = await bridge.save(savedRows);
      
      let msg = "Caption filled in. Check it and Tag people.";
      const missing = rows.filter((r) => !cleanHandle(r.handle));
      if (missing.length > 0) {
        const names = missing.map((r) => r.name).join(", ");
        msg += ` No handle for ${names}, so the name is printed.`;
      }
      
      if (!res.ok) {
        msg += " The handles could not be saved.";
      }
      
      setNote(msg);
    } catch {
      setNote("Caption filled in. Check it and Tag people. The handles could not be saved.");
    }
  };

  const showRows = rows && picture?.url === picUrl;
  const warning = showRows ? dateWarning(date, showFriday(new Date())) : "";

  return (
    <>
      <button
        type="button"
        onClick={() => void read()}
        disabled={working}
        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-[12px] font-bold text-white transition enabled:hover:bg-white/15 disabled:opacity-45"
        data-reel-rickshaw
      >
        {working ? "Reading the flyer" : "rickshaw-friday_show-post"}
      </button>

      {error && <p className="rf-read-note rf-error">{error}</p>}

      {showRows && (
        <div className="mt-2 space-y-2">
          {rows.map((row, i) => {
            const h = cleanHandle(row.handle);
            const isValid = h !== null && h !== "";
            return (
              <div key={i} className="flex flex-col gap-1 rounded-lg bg-white/5 p-2">
                <div className="flex items-center justify-between text-[12px] text-white/80">
                  <span>{row.name}</span>
                  <span>{row.city}</span>
                </div>
                <div className="flex gap-2">
                  <select
                    value={row.billing}
                    onChange={(e) => updateRow(i, "billing", e.target.value)}
                    className="rounded bg-white/10 px-2 py-1 text-[12px] text-white"
                  >
                    <option value="headliner">Headliner</option>
                    <option value="feature">Feature</option>
                  </select>
                  <input
                    type="text"
                    value={row.handle}
                    onChange={(e) => updateRow(i, "handle", e.target.value)}
                    placeholder="Instagram name"
                    data-rickshaw-handle
                    className="flex-1 rounded bg-white/10 px-2 py-1 text-[12px] text-white placeholder:text-white/40"
                  />
                  {isValid && (
                    <a
                      href={`https://www.instagram.com/${h}/`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[12px] text-blue-400 hover:underline"
                    >
                      View
                    </a>
                  )}
                </div>
                {guessed.includes(row.name) && (
                  <p data-rickshaw-guessed className="text-[11px] text-yellow-500">
                    From the sign-up list. Check it is them.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showRows && warning && <p className="mt-2 text-[12px] text-yellow-500">{warning}</p>}

      {showRows && (
        <button
          type="button"
          onClick={() => void fill()}
          disabled={showCaption(rows, showFriday(new Date())) === null}
          className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-[12px] font-bold text-white transition enabled:hover:bg-white/15 disabled:opacity-45"
          data-rickshaw-fill
        >
          Fill caption
        </button>
      )}

      {showRows && showCaption(rows, showFriday(new Date())) === null && (
        <p className="mt-1 text-[11px] text-white/50">Pick exactly one headliner and check the handles.</p>
      )}

      {note && <p className="rf-read-note">{note}</p>}
    </>
  );
}
