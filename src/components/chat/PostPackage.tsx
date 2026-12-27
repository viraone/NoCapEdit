"use client";
import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { usePackage } from "@/lib/coach/packageStore";
import { coachPrint } from "@/lib/coach/banner";
import { cleanHandle, tagLine, postText } from "@/lib/coach/tagging";
import { aiName, onWebsite } from "@/lib/chat/chatBridge";
import { isTikTok } from "@/lib/coach/audience";
import { VoiceRow } from "./VoiceRow";
import { voiceKey, withCredit } from "@/lib/coach/postVoice";

export function PostPackage() {
  const project = useEditor((s) => s.project);
  const openProjectId = project?.id ?? null;

  const projectId = usePackage((s) => s.projectId);
  const status = usePackage((s) => s.status);
  const written = usePackage((s) => s.written);
  const caption = usePackage((s) => s.caption);
  const hashtags = usePackage((s) => s.hashtags);
  const comment = usePackage((s) => s.comment);
  const sendReason = usePackage((s) => s.sendReason);
  const by = usePackage((s) => s.by);
  const note = usePackage((s) => s.note);
  const rows = usePackage((s) => s.rows);
  const print = usePackage((s) => s.print);
  const voice = usePackage((s) => s.voice);
  const writtenVoice = usePackage((s) => s.writtenVoice);
  const check = usePackage((s) => s.check);

  const [newName, setNewName] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    if (openProjectId) usePackage.getState().open(openProjectId);
  }, [openProjectId]);

  if (!project || project.clips.length === 0) return null;

  const view = projectId !== null && openProjectId !== projectId ? "idle" : status;
  if (projectId !== null && openProjectId !== projectId) {
    return <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2" data-package />;
  }

  const tiktok = isTikTok(project);
  const locked = tiktok && voice.speaker === null;
  const tags = tiktok ? "" : tagLine(rows);
  const finalText = postText(tiktok ? withCredit(caption, voice) : caption, tags, hashtags);
  const isStale = written && project && coachPrint(project) !== print && print !== "";
  const isVoiceStale = written && tiktok && voiceKey(voice) !== writtenVoice;
  const showCopied = copiedKey !== null && copiedKey === finalText + "|" + comment;
  const showCopyError = copyError !== null && copiedKey === finalText + "|" + comment;
  const sendInCaption = sendReason !== "" && caption.includes(sendReason);

  const handleCopy = async (text: string, key: string) => {
    if (!text) return;
    setCopyError(null);
    setCopiedKey(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
    } catch {
      setCopyError("Could not copy.");
      setCopiedKey(key);
    }
  };

  const handleAddSend = () => {
    if (sendInCaption) return;
    const next = caption ? `${caption}\n${sendReason}` : sendReason;
    usePackage.getState().set("caption", next);
  };

  const handleAddComic = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    usePackage.getState().addComic(trimmed);
    setNewName("");
  };

  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddComic();
    }
  };

  return (
    <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2 space-y-2" data-package>
      <div className="space-y-1">
        {tiktok && <VoiceRow project={project} />}
        <button
          type="button"
          data-package-run
          disabled={view === "asking" || locked}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => usePackage.getState().run()}
          className={
            locked
              ? "w-full rounded-xl border border-coach-line bg-sys-gray4 px-4 py-3 text-[15px] font-medium text-label-3 cursor-not-allowed"
              : "w-full rounded-xl bg-sys-blue px-4 py-3 text-[15px] font-medium text-white hover:bg-sys-blue/90 disabled:opacity-50"
          }
        >
          {view === "asking"
            ? "Writing..."
            : locked
              ? "Step 2 — Pick Step 1 above first"
              : written
                ? "Write again"
                : tiktok
                  ? "Step 2 — Write caption and hashtags"
                  : "Write the caption and hashtags"}
        </button>
        {tiktok && voice.speaker === null && (
          <p className="text-[13px] font-medium text-coach-warn" data-package-who data-package-who-hint>
            Say who is talking first.
          </p>
        )}
        <p className="text-[13px] text-label-3">
          {onWebsite()
            ? `Uses the video's words, sent to ${aiName()} with your key. Accounts are never written by the AI.`
            : "Uses the video's words: the Mac Studio, or DeepSeek if it does not answer. Accounts are never written by the AI."}
        </p>
      </div>

      {note && (
        <p data-package-note className="text-[13px] text-label-3">
          {note}
        </p>
      )}

      {(
        <div className="space-y-2">
          {by && (
            <p data-package-by className="text-[13px] text-label-3">
              Written by {by}
            </p>
          )}

          {written && check !== null && (
            <div data-package-check className="space-y-0.5 text-[13px] text-label-3">
              {!check.ran ? (
                <p>The second look did not run. Read it carefully.</p>
              ) : check.changes.length === 0 && check.warnings.length === 0 ? (
                <p>Second look: nothing to change.</p>
              ) : (
                <>
                  {check.changes.length > 0 && (
                    <>
                      <p>Second look changed this:</p>
                      {check.changes.map((c, i) => {
                        const label =
                          c.field === "caption"
                            ? "Caption"
                            : c.field === "firstComment"
                              ? "First comment"
                              : "Why send it";
                        return <p key={i}>{`${label} before: "${c.was}" (${c.why})`}</p>;
                      })}
                    </>
                  )}
                  {check.warnings.map((w, i) => (
                    <p key={i} data-package-warn>{`Still check: ${w}`}</p>
                  ))}
                </>
              )}
            </div>
          )}

          <div className="space-y-1">
            <textarea
              data-package-caption
              aria-label="Caption"
              value={caption}
              onChange={(e) => usePackage.getState().set("caption", e.target.value)}
              className="w-full rounded border border-sys-gray4 bg-sys-gray4 px-3 py-2.5 text-[14px] text-white focus:border-sys-blue focus:outline-none"
              rows={3}
            />
            <input
              data-package-hashtags
              aria-label="Hashtags"
              value={hashtags}
              onChange={(e) => usePackage.getState().set("hashtags", e.target.value)}
              className="w-full rounded border border-sys-gray4 bg-sys-gray4 px-3 py-2.5 text-[14px] text-white focus:border-sys-blue focus:outline-none"
            />
            <textarea
              data-package-comment
              aria-label="First comment"
              value={comment}
              onChange={(e) => usePackage.getState().set("comment", e.target.value)}
              className="w-full rounded border border-sys-gray4 bg-sys-gray4 px-3 py-2.5 text-[14px] text-white focus:border-sys-blue focus:outline-none"
              rows={2}
            />
          </div>

          {sendReason !== "" && (
            <div className="space-y-1">
              <p data-package-send className="text-[13px] text-label-3">
                Why someone would send it: {sendReason}
              </p>
              <button
                type="button"
                data-package-send-add
                disabled={sendInCaption}
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleAddSend}
                className="rounded-lg bg-sys-gray4 px-3.5 py-2.5 text-[14px] font-medium text-label-1 hover:bg-sys-gray4/80 disabled:opacity-50"
              >
                Add to the caption
              </button>
            </div>
          )}

          {!tiktok && (
            <div className="space-y-1">
              <p className="text-[14px] font-medium text-label-1">Tag the comics</p>
              <p className="text-[13px] text-label-3">Tick a box only when you have checked it is their account.</p>
              <div className="space-y-1">
                {rows.map((row, index) => (
                  <div key={index} data-tag-row={index} className="flex items-center gap-2">
                    <span className="w-24 truncate text-[14px] text-label-1">{row.name}</span>
                    <input
                      data-tag-handle
                      aria-label={`Instagram account of ${row.name}`}
                      placeholder="@account"
                      value={row.handle}
                      onChange={(e) => usePackage.getState().setHandle(index, e.target.value)}
                      className="flex-1 rounded border border-sys-gray4 bg-sys-gray4 px-3 py-2.5 text-[14px] text-white focus:border-sys-blue focus:outline-none"
                    />
                    <input
                      data-tag-ok
                      type="checkbox"
                      aria-label={`This is ${row.name}'s account`}
                      checked={row.confirmed}
                      disabled={cleanHandle(row.handle) === null}
                      onChange={(e) => usePackage.getState().setConfirmed(index, e.target.checked)}
                      className="h-4 w-4"
                    />
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  data-tag-name
                  aria-label="Comic's name"
                  placeholder="Add a comic"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={handleNameKeyDown}
                  className="flex-1 rounded border border-sys-gray4 bg-sys-gray4 px-3 py-2.5 text-[14px] text-white focus:border-sys-blue focus:outline-none"
                />
                <button
                  type="button"
                  data-tag-add
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleAddComic}
                  className="rounded-lg bg-sys-gray4 px-3.5 py-2.5 text-[14px] font-medium text-label-1 hover:bg-sys-gray4/80"
                >
                  Add
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1">
            <p className="text-[14px] font-medium text-label-1">Ready to copy</p>
            <pre
              data-package-final
              className="w-full rounded border border-sys-gray4 bg-sys-gray4 px-3 py-2.5 text-[14px] text-white whitespace-pre-wrap"
            >
              {finalText}
            </pre>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-package-copy
                disabled={!finalText}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleCopy(finalText, finalText + "|" + comment)}
                className="rounded-lg bg-sys-blue px-3.5 py-3 text-[14px] font-medium text-white hover:bg-sys-blue/90 disabled:opacity-50"
              >
                Copy post words
              </button>
              <button
                type="button"
                data-package-copy-comment
                disabled={!comment}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleCopy(comment, finalText + "|" + comment)}
                className="rounded-lg bg-sys-gray4 px-3.5 py-3 text-[14px] font-medium text-label-1 hover:bg-sys-gray4/80 disabled:opacity-50"
              >
                Copy first comment
              </button>
            </div>
            {showCopied && (
              <p data-package-copied className="text-[13px] text-green-400">
                Copied.
              </p>
            )}
            {showCopyError && (
              <p data-package-copied className="text-[13px] text-sys-red">
                {copyError}
              </p>
            )}
          </div>

          {isStale && (
            <p data-package-stale className="text-[13px] text-label-3">
              The video changed since this was written. Read it again before you post, or press Write again.
            </p>
          )}
          {isVoiceStale && (
            <p data-package-stale-voice className="text-[13px] text-label-3">
              Who is talking changed since this was written. Press Write again.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
