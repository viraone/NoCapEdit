# Hook rules (stand-up reels)

Agreed 2026-12-10. **Built: rules 1, 2, 3 and the face part of 4.** The others, and the
"something odd" half of rule 4, are not built yet.

Rule 4 measures the face in the finished picture at 0, 0.5 and 1 s on the user's own
computer. It passes when the face model's box is at least 17.5% of the picture's height
(about 22% from hairline to chin, picked from example crops). Only the face model counts
here, never the body-shape model, and the AI no longer judges it. Its fix button zooms
the first 3 s until the face is about 20%, with the face in the upper middle; this
replaces any face tracking on that stretch. With no face found there is no button.

Rule 3 looks at the finished picture at 0 to 3 s, finds the face on the user's own computer
(MediaPipe) and compares it with the title's rectangle. More than a tenth of the face
covered fails, so the face estimate has a little room. With no face found, the rule is
left out. It asks the face model first, then the face model on enlarged pieces of the
picture (for small or dim faces), and the body-shape model only after that, which can
mistake a microphone or a sign for a head. Its fix button only moves the title up or down, never over the captions.

Rule 2 counts any text title (not captions); back-to-back titles count as one. Its fix
button keeps your own title and only holds it longer.

Rule 1 reads the captions only: a first word in lowercase (when other captions use
capitals), a leading "..." or a filler word fails. It cannot catch a mid-sentence start
on a capitalised word such as a name. It has no fix button yet.

The hook's job is to stop the scroll in the first seconds and make people stay.

**The one rule for rules:** only things the app can measure the same way every time
change the score. Anything the AI judges is advice.

## Rules that change the score

| # | Rule | Pass | In the app today | Basis |
|---|------|------|------------------|-------|
| 1 | The video starts at the start of a sentence | No mid-phrase or filler start | New | Our judgement |
| 2 | A title is up from the start | On at 0.0 s, stays at least 3 s | Advice only | Study |
| 3 | The title does not cover the face | No overlap | New | Our judgement |
| 4 | Something to see | A big face by 1 s (measured size), or you confirm something odd is on screen | Face size measured; "something odd" not built | Our judgement |
| 5a | Words on screen | By 0.5 s | Scored | Keep |
| 5b | Someone is talking | By 1.5 s | Scored | Keep |
| 5c | The sound is strong | At least the video's average | Scored | Keep |

The app also fails an opening that holds still for more than 1.5 s, and counts a laugh
in the first 6 s in its favour. Both stay as they are.

## Advice only (never changes the score)

| # | Rule |
|---|------|
| 6 | The first line states the problem, not the setup; suggest a better line to start on |
| 7 | The title is first person and names one specific thing |
| 8 | The face is lit and turned toward the camera |
| 9 | The cover has one or two huge words |

## Where each rule goes

| What | File | Shows in |
|------|------|----------|
| This list, in plain words | `docs/HOOK_RULES.md` | Not in the app |
| Numbers and scoring (1-5) | `src/lib/coach/hookRules.ts` (new) | Why each check, Fix these first |
| What the AI is told (6-8) | `desktop/lib/hookCoach.mjs` | How your opening compares |
| The "Why?" text, marked study or our judgement | `src/lib/coach/hookEvidence.ts` | Why each check |
| Cover words (9) | Cover picker | Publish |

No new boxes on screen. TikTok checks are separate and do not change.

## The study

"Aubrium study of 500+ viral stand-up reels, Oct 2026", as quoted in
`hookEvidence.ts` (not checked again here). Reels with a separate title reached about
26 times the creator's follower count, against about 20 times for spoken-only hooks.

## Still to decide

- A button that fixes a mid-sentence start.
- How you confirm "something odd is on screen".
- What the score is out of once the new rules count.
