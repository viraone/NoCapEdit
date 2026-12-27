"use client"

import type { VideoProject } from "@/lib/models/project"
import { seenFor, usePackage } from "@/lib/coach/packageStore"
import { useCoach } from "@/lib/coach/coachStore"

export function VoiceRow({ project }: { project: VideoProject }) {
  const voice = usePackage((s) => s.voice)
  const setVoice = usePackage((s) => s.setVoice)
  useCoach((s) => s.watched)
  useCoach((s) => s.watchedPrint)
  const seen = seenFor(project)

  const gotOptions = [
    { value: "nothing", label: "Nothing" },
    { value: "product", label: "A free product" },
    { value: "money", label: "Money" },
  ] as const

  return (
    <div data-voice-row className="space-y-2">
      <div>
        <label className="text-[13px] font-semibold text-white">
          Step 1 — Who is talking?
          {voice.speaker === null && (
            <span className="text-coach-warn font-medium ml-1">(pick one first)</span>
          )}
        </label>
        <div className="flex gap-4">
          <label className="text-[12px] text-label-1">
            <input
              type="radio"
              name="voice-speaker"
              value="me"
              checked={voice.speaker === "me"}
              onChange={() => setVoice({ speaker: "me" })}
              onKeyDown={(e) => e.stopPropagation()}
              data-voice-me
            />
            Me or my store
          </label>
          <label className="text-[12px] text-label-1">
            <input
              type="radio"
              name="voice-speaker"
              value="review"
              checked={voice.speaker === "review"}
              onChange={() => setVoice({ speaker: "review" })}
              onKeyDown={(e) => e.stopPropagation()}
              data-voice-review
            />
            Someone else&apos;s review
          </label>
        </div>
      </div>

      {voice.speaker === "review" && (
        <div>
          <label className="text-[12px] text-label-1">Name to credit:</label>
          <input
            type="text"
            value={voice.name}
            onChange={(e) => setVoice({ name: e.target.value })}
            onKeyDown={(e) => e.stopPropagation()}
            maxLength={40}
            data-voice-name
            className="w-full rounded border border-sys-gray4 bg-sys-gray4 px-2 py-1 text-[12px] text-white focus:border-sys-blue focus:outline-none"
          />
        </div>
      )}

      {voice.speaker === "review" && (
        <div>
          <label className="text-[12px] text-label-1">They got:</label>
          <div className="flex gap-4">
            {gotOptions.map((opt) => (
              <label key={opt.value} className="text-[12px] text-label-1">
                <input
                  type="radio"
                  name="voice-got"
                  value={opt.value}
                  checked={voice.got === opt.value}
                  onChange={() => setVoice({ got: opt.value })}
                  onKeyDown={(e) => e.stopPropagation()}
                  data-voice-got={opt.value}
                />
                {opt.label}
              </label>
            ))}
          </div>
        </div>
      )}

      <div>
        <label className="text-[12px] text-label-1">Product spelled (optional):</label>
        <input
          type="text"
          value={voice.brand}
          onChange={(e) => setVoice({ brand: e.target.value })}
          onKeyDown={(e) => e.stopPropagation()}
          maxLength={60}
          placeholder="Your product&apos;s name"
          data-voice-brand
          className="w-full rounded border border-sys-gray4 bg-sys-gray4 px-2 py-1 text-[12px] text-white focus:border-sys-blue focus:outline-none"
        />
      </div>

      <p data-voice-seen className="text-[10px] text-label-3">
        {seen
          ? "The writer also gets what the coach saw in the pictures."
          : "The coach has not watched this version, so the writer gets words only. Measure again to add the pictures."}
      </p>
    </div>
  )
}
