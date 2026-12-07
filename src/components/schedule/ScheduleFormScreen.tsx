"use client";

import { useState } from "react";
import { AtSign, CalendarClock, Link2, Music, Star, Type } from "lucide-react";
import { Field, Input } from "@/components/ui/Field";
import { typeableNote } from "@/lib/phone/reelChoices";
import type { StorySlot } from "@/lib/phone/phoneBridge";
import type { ScheduledItem } from "@/lib/schedule/scheduleBridge";
import { scheduleBridge } from "@/lib/schedule/scheduleBridge";
import { readRecent } from "@/lib/schedule/recent";
import { shouldWarnBakedMusic } from "@/lib/phone/bakedMusic";
import { Card, SwitchRow, segment, segmentRow } from "@/components/phone/dialogParts";
import { SongPreview } from "./SongPreview";
import { StoryPreview } from "./StoryPreview";
import { UsualBar } from "./UsualBar";
import { SongSuggestions } from "./SongSuggestions";
import { RecentChips } from "./RecentChips";
import { HighlightPicker } from "./HighlightPicker";
import { quickTimes } from "@/lib/schedule/dashboard";
import { CANNOT_TYPE, SlotPicker, Thumb, smallAction } from "./ScheduleParts";
import { ExtraTimes } from "./ExtraTimes";
import { FoldSection } from "./FoldSection";
import { fromLocalInput, toLocalInput } from "@/lib/schedule/scheduleForm";
import { FlyerCard } from "./FlyerCard";
import type { Flyer } from "@/lib/schedule/flyer";

export interface ScheduleFormScreenProps {
  busy: string | null;
  changing: ScheduledItem | null;
  thumb: string;
  name: string;
  isPicture: boolean;
  atText: string;
  setAtText: (v: string) => void;
  extraAt: string[];
  setExtraAt: (v: string[]) => void;
  linkUrl: string;
  setLinkUrl: (v: string) => void;
  linkLabel: string;
  setLinkLabel: (v: string) => void;
  linkAt: StorySlot;
  setLinkAt: (v: StorySlot) => void;
  linkPos: { x: number; y: number } | null;
  setLinkPos: (v: { x: number; y: number } | null) => void;
  overlay: string;
  setOverlay: (v: string) => void;
  overlayAt: StorySlot;
  setOverlayAt: (v: StorySlot) => void;
  musicTitle: string;
  setMusicTitle: (v: string) => void;
  musicArtist: string;
  setMusicArtist: (v: string) => void;
  mute: boolean;
  setMute: (v: boolean) => void;
  audience: "story" | "close";
  setAudience: (v: "story" | "close") => void;
  highlight: string;
  setHighlight: (v: string) => void;
  mentionText: string;
  setMentionText: (v: string) => void;
  repeat: boolean;
  setRepeat: (v: boolean | ((prev: boolean) => boolean)) => void;
  wantsSong: boolean;
  halfSong: boolean;
  bakedSong: string | null;
  flyer: Flyer | null;
  setFlyer: (flyer: Flyer | null) => void;
  flyerId: string;
}

export function ScheduleFormScreen(props: ScheduleFormScreenProps) {
  const {
    busy,
    changing,
    thumb,
    name,
    isPicture,
    atText,
    setAtText,
    extraAt,
    setExtraAt,
    linkUrl,
    setLinkUrl,
    linkLabel,
    setLinkLabel,
    linkAt,
    setLinkAt,
    linkPos,
    setLinkPos,
    overlay,
    setOverlay,
    overlayAt,
    setOverlayAt,
    musicTitle,
    setMusicTitle,
    musicArtist,
    setMusicArtist,
    mute,
    setMute,
    audience,
    setAudience,
    highlight,
    setHighlight,
    mentionText,
    setMentionText,
    repeat,
    setRepeat,
    wantsSong,
    halfSong,
    bakedSong,
    flyer,
    setFlyer,
    flyerId,
  } = props;

  const recent = useState(() => readRecent())[0];
  const api = scheduleBridge();

  return (
    <fieldset disabled={!!busy} className="space-y-2.5 disabled:opacity-60">
      {changing && changing.status === "scheduled" && (
        <p className="rf-read-note rounded-2xl border border-sys-blue/40 bg-sys-blue/10 p-3" data-schedule-hold-note>This Story is on hold while you change it. It will not post until you leave this screen.</p>
      )}
      <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-3">
        <Thumb src={thumb} name={name} size="h-16 w-16" />
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-semibold text-white" title={name}>
            {name}
          </span>
          <span className="rf-read-face block text-[12px] text-white/55">
            {isPicture ? "Picture" : "Video"} · {changing ? "Changing what is scheduled" : "New Story"}
          </span>
        </span>
      </div>

      <UsualBar
        current={{ linkUrl, linkLabel, linkAt, mentionText, highlight }}
        onUse={(u) => {
          setLinkUrl(u.linkUrl);
          setLinkLabel(u.linkLabel);
          setLinkAt(u.linkAt);
          setMentionText(u.mentionText);
          setHighlight(u.highlight);
        }}
      />

      {api && flyerId !== "" && (
        <FlyerCard
          key={flyerId}
          api={api}
          id={flyerId}
          flyer={flyer}
          onFlyer={setFlyer}
          onTime={(at) => setAtText(toLocalInput(at))}
          onWords={setLinkLabel}
        />
      )}

      <Card icon={<CalendarClock size={16} />} tone="bg-sys-blue/15 text-sys-blue">
        <Field label="Day and time" hint="The app posts it at this time. Keep the Mac awake.">
          <Input type="datetime-local" value={atText} onChange={(e) => setAtText(e.target.value)} data-schedule-at />
        </Field>
        <div className="mt-2 flex gap-1.5">
          {["+1 hour", "+1 day", "+1 week"].map((label, i) => (
            <button
              key={label}
              type="button"
              className={smallAction}
              data-schedule-quick={label}
              onClick={() => {
                const base = fromLocalInput(atText) ?? Date.now();
                setAtText(toLocalInput(quickTimes(base)[i].at));
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </Card>

      {!changing && <ExtraTimes base={atText} values={extraAt} onChange={setExtraAt} />}

      <FoldSection name="link" label="Link sticker" used={!!(linkUrl.trim() || linkLabel.trim())}>
        <Card icon={<Link2 size={16} />} tone="bg-sys-blue/15 text-sys-blue">
          <Field label="Link sticker" hint="Optional. A web address people can tap.">
            <Input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="example.com/tickets" maxLength={200} data-schedule-link />
          </Field>
          <Field
            label="Sticker words"
            hint={typeableNote(linkLabel) ? CANNOT_TYPE : linkPos ? "Placed where you dragged it." : "Shown in place of the address."}
            right={<SlotPicker value={linkAt} onChange={(v) => { setLinkAt(v); setLinkPos(null); }} name="link" />}
          >
            <Input value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} placeholder="SIGN UP NOW" maxLength={60} data-schedule-link-label />
          </Field>
          <RecentChips name="words" items={recent.words} onPick={(i) => setLinkLabel(recent.words[i])} />
        </Card>
      </FoldSection>

      <FoldSection name="mentions" label="Mentions" used={!!mentionText.trim()}>
        <Card icon={<AtSign size={16} />} tone="bg-sys-blue/15 text-sys-blue">
          <Field label="Mentions" hint="Mentioned after it is posted, so their names do not show on the Story. Clear the box to mention nobody.">
            <Input value={mentionText} onChange={(e) => setMentionText(e.target.value)} placeholder="@username @username" maxLength={650} data-schedule-mentions />
          </Field>
        </Card>
      </FoldSection>

      <FoldSection name="text" label="Text on the picture" used={!!overlay.trim()}>
        <Card icon={<Type size={16} />} tone="bg-sys-purple/15 text-sys-purple">
          <Field label="Text on the picture" hint={typeableNote(overlay) ? CANNOT_TYPE : "Optional. Typed with Instagram's Text tool."} right={<SlotPicker value={overlayAt} onChange={setOverlayAt} name="overlay" />}>
            <Input value={overlay} onChange={(e) => setOverlay(e.target.value)} placeholder="Friday night open mic" maxLength={200} data-schedule-overlay />
          </Field>
        </Card>
      </FoldSection>

      <StoryPreview thumb={thumb} name={name} linkUrl={linkUrl} linkLabel={linkLabel} linkAt={linkAt} overlay={overlay} overlayAt={overlayAt} linkPos={linkPos} onLinkMove={setLinkPos} />

      <FoldSection name="music" label="Music from Instagram" used={!!(musicTitle.trim() || musicArtist.trim())}>
        <Card icon={<Music size={16} />} tone="bg-sys-pink/15 text-sys-pink">
          <RecentChips
            name="song"
            items={recent.songs.map((s) => `${s.title} · ${s.artist}`)}
            onPick={(i) => {
              const s = recent.songs[i];
              if (s) {
                setMusicTitle(s.title);
                setMusicArtist(s.artist);
              }
            }}
          />
          <Field label="Music from Instagram" hint="Optional. Instagram often silences a well-known song that is part of the video, so name it here and it is added with Instagram's own Music button.">
            <Input value={musicTitle} onChange={(e) => setMusicTitle(e.target.value)} placeholder="Song, e.g. Timber" maxLength={80} data-schedule-song />
          </Field>
          <Field label="Artist" hint={halfSong ? "Type both the song and the artist." : wantsSong ? "Picked only if Instagram has exactly this song by this artist. If not, nothing is shared and you pick it in the phone panel." : "One artist is enough, e.g. Pitbull."}>
            <Input value={musicArtist} onChange={(e) => {
              setMusicArtist(e.target.value);
              // Emptying the artist starts the song over. (Not when the box was already empty.)
              if (musicArtist.trim() && !e.target.value.trim()) setMusicTitle("");
            }} placeholder="Artist, e.g. Pitbull" maxLength={80} data-schedule-artist />
          </Field>
          <SongSuggestions artist={musicArtist} song={musicTitle} onPick={(s) => { setMusicTitle(s.title); setMusicArtist(s.artist); }} />
          <SongPreview key={`${musicTitle}|${musicArtist}`} title={musicTitle} artist={musicArtist} />
        </Card>
      </FoldSection>

      <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.035] p-3">
        {!isPicture && (
          <SwitchRow
            data={{ "data-schedule-check": "mute" }}
            checked={mute || wantsSong}
            onChange={setMute}
            disabled={wantsSong}
            label="Mute the video's sound"
            hint={wantsSong ? "On, because Instagram's song plays in place of the video's own sound." : "For a clip whose own sound you do not want."}
          />
        )}
        {shouldWarnBakedMusic(bakedSong, !!(musicTitle.trim() || musicArtist.trim()), mute) ? (
          <p data-schedule-baked className="text-xs text-amber-300">This video has “{bakedSong}” in its sound. Instagram may post a well-known song silent: name it in the song boxes, or mute.</p>
        ) : null}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-white">Share to</span>
          <span className={segmentRow}>
            <button type="button" aria-pressed={audience === "story"} onClick={() => setAudience("story")} data-schedule-audience="story" className={segment(audience === "story")}>
              Your story
            </button>
            <button type="button" aria-pressed={audience === "close"} onClick={() => setAudience("close")} data-schedule-audience="close" className={segment(audience === "close")}>
              Close Friends
            </button>
          </span>
        </div>
        <SwitchRow
          data={{ "data-schedule-repeat": "" }}
          checked={repeat}
          onChange={() => setRepeat((v) => !v)}
          label="Repeat weekly"
          hint="After it is shared, next week's copy waits for your OK. It never posts by itself. Same picture, so not for flyers with a date."
        />
      </div>

      <FoldSection name="highlight" label="Add to a Highlight" used={!!highlight.trim()}>
        <Card icon={<Star size={16} />} tone="bg-sys-orange/15 text-sys-orange">
          <Field label="Highlight name" hint={highlight.trim() ? "After it is posted, the Story is added to the Highlight with exactly this name." : "Type the exact name of one of your Highlights. With no name it is not added."}>
            <Input value={highlight} onChange={(e) => setHighlight(e.target.value)} placeholder="Name of the Highlight" maxLength={60} data-schedule-highlight />
          </Field>
          {api && <HighlightPicker api={api} value={highlight} onPick={setHighlight} />}
        </Card>
      </FoldSection>
    </fieldset>
  );
}
