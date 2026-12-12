"use client";

import { useEffect, useRef, useState } from "react";
import { scheduleBridge, type ScheduleDraft, type ScheduledItem } from "@/lib/schedule/scheduleBridge";
import { startFields, readLastPost, saveLastPost, postProblem, postWanted } from "@/lib/schedule/postForm";
import { whenText } from "@/lib/schedule/scheduleForm";
import { Thumb, clean } from "./ScheduleParts";
import { SongSuggestions } from "./SongSuggestions";
import { PostReview } from "./PostReview";
import { Button } from "@/components/ui/Button";
import { goButtonClass } from "@/components/phone/dialogParts";
import { SilentPostWarning } from "@/components/phone/SilentPostWarning";

export function PostFlow({ changing, onBack, onDone }: { changing: ScheduledItem | null; onBack: () => void; onDone: () => void }) {
  const api = scheduleBridge();
  const [draft, setDraft] = useState<ScheduleDraft | null>(null);
  const [fields, setFields] = useState(() => startFields(changing, readLastPost(), Date.now()));
  const [startingCaption] = useState(() => readLastPost().caption);
  const [reviewNow, setReviewNow] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const draftRef = useRef<ScheduleDraft | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      const d = draftRef.current;
      if (d && !inFlightRef.current) void scheduleBridge()?.discard(d.draftId);
    };
  }, []);

  const pick = async () => {
    if (!api) return;
    setBusy("pick");
    setError(null);
    try {
      const picked = await api.pick();
      if (!picked) return;
      if (picked.source !== "picture") {
        void api.discard(picked.draftId);
        setError("A post needs a picture (JPG, PNG or WebP), not a video.");
        return;
      }
      if (draftRef.current) {
        void api.discard(draftRef.current.draftId);
      }
      draftRef.current = picked;
      setDraft(picked);
    } catch (e) {
      setError(clean(e, "The file window could not be opened."));
    } finally {
      setBusy(null);
    }
  };

  const review = () => {
    if (!changing && !draft) {
      setError("Pick the flyer first.");
      return;
    }
    const problem = postProblem(fields, Date.now());
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setReviewNow(Date.now());
  };

  const schedule = async () => {
    if (busy || !api) return;
    setBusy("schedule");
    inFlightRef.current = true;
    try {
      const result = changing
        ? await api.change(changing.id, postWanted(fields))
        : await api.add(draftRef.current!.draftId, postWanted(fields));
      if (!result.ok) {
        setError(result.why);
        setReviewNow(null);
      } else {
        saveLastPost({ caption: fields.caption.trim(), location: fields.location.trim() });
        draftRef.current = null;
        onDone();
      }
    } catch (e) {
      setError(clean(e, "The app did not answer."));
    } finally {
      inFlightRef.current = false;
      setBusy(null);
    }
  };

  const inputClass = "w-full rounded-xl border border-white/15 bg-black/30 p-2 text-sm text-white";

  return (
    <>
      <div className="min-h-0 overflow-y-auto p-3">
        <div className="space-y-2.5">
          {reviewNow === null ? (
            <>
              <p className="rf-read-note">A flyer post to your feed. NoCap Edit posts it at the time you set, with Facebook and Threads switched off.</p>
              {changing ? (
                <div className="flex items-center gap-2">
                  <Thumb src={changing.thumb} name={changing.name} />
                  <p className="rf-read-note">To use another picture, remove this post and schedule a new one.</p>
                </div>
              ) : (
                <>
                  <button type="button" data-post-pick className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 py-2.5 text-sm font-semibold text-white/90 hover:bg-white/5 disabled:opacity-50" onClick={pick} disabled={!!busy}>
                    {draft ? "Pick another" : "Pick the flyer"}
                  </button>
                  {draft && (
                    <div className="flex items-center gap-2">
                      <Thumb src={draft.thumb} name={draft.name} />
                      <p className="rf-read-note">{draft.name}</p>
                    </div>
                  )}
                </>
              )}
              <label className="block space-y-1">
                <span className="rf-read-note">When</span>
                <input type="datetime-local" data-post-time className={inputClass} value={fields.atText} onChange={(e) => setFields({ ...fields, atText: e.target.value })} />
              </label>
              <label className="block space-y-1">
                <span className="rf-read-note">Caption</span>
                <textarea rows={8} data-post-caption className={inputClass} value={fields.caption} onChange={(e) => setFields({ ...fields, caption: e.target.value })} />
                <p className="rf-read-note">Plain keyboard characters only, no emoji.</p>
                {!changing && startingCaption && <p className="rf-read-note">Filled in from your last post: change what is new this week.</p>}
              </label>
              <label className="block space-y-1">
                <span className="rf-read-note">Location</span>
                <input data-post-location className={inputClass} value={fields.location} onChange={(e) => setFields({ ...fields, location: e.target.value })} />
              </label>
              <label className="block space-y-1">
                <span className="rf-read-note">Song</span>
                <input data-post-song className={inputClass} value={fields.musicTitle} onChange={(e) => setFields({ ...fields, musicTitle: e.target.value })} />
              </label>
              <label className="block space-y-1">
                <span className="rf-read-note">Artist</span>
                <input data-post-artist className={inputClass} value={fields.musicArtist} onChange={(e) => setFields({ ...fields, musicArtist: e.target.value })} />
              </label>
              <SilentPostWarning song={fields.musicTitle} artist={fields.musicArtist} />
              <SongSuggestions artist={fields.musicArtist} song={fields.musicTitle} onPick={(s) => setFields({ ...fields, musicTitle: s.title, musicArtist: s.artist })} />
            </>
          ) : (
            <PostReview
              thumb={changing?.thumb ?? draft?.thumb ?? ""}
              name={changing?.name ?? draft?.name ?? ""}
              when={whenText(postWanted(fields).at, reviewNow)}
              caption={fields.caption.trim()}
              location={fields.location.trim()}
              music={postWanted(fields).options.music}
              maybePosted={changing?.maybePosted ?? false}
            />
          )}
        </div>
      </div>
      <div className="shrink-0 space-y-2.5 border-t border-white/10 bg-black/20 p-3">
        {error && <p className="rf-read-note rf-warn" data-post-error>{error}</p>}
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="md" data-post-back disabled={!!busy} onClick={() => (reviewNow !== null ? setReviewNow(null) : onBack())}>
            Back
          </Button>
          {reviewNow === null ? (
            <button type="button" data-post-review className={goButtonClass} onClick={review} disabled={!!busy}>
              Review
            </button>
          ) : (
            <button type="button" data-post-confirm className={goButtonClass} onClick={schedule} disabled={!!busy}>
              {changing?.maybePosted ? "Schedule anyway" : "Schedule"}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
