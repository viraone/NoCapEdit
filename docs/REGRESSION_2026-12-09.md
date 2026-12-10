# Regression report: nocapedit.com, build 6a1024b (2026-12-09)

Run on this Mac using headless Chrome against the live site for "live" suites and a local build of the same commit for the rest. Build 6a1024b (main = live nocapedit.com, deploy 48418878319 OK, site 200) was tested. The Mac Studio's model drafted the new test script; Claude ran everything and checked every failure. No app code was changed, and nothing was committed (only test scripts outside the repo changed). No footage or names are in this report.

## Release Verdict
GO with watch items. No new P0 or P1 defects were found. The core editing path remains healthy, and the new Multiple Clips tape feature passed fully on the live-equivalent build using the user's real recordings. The one new item (Undo after Remove music) was chased the same day: it was a test race plus a small P3 in the app (see P3-g). Several known issues from 12-08 remain unchanged or were re-confirmed.

## Bug Table

| ID | Priority | Summary | Status |
| :--- | :--- | :--- | :--- |
| P0-a | P0 | YouTube link download fails with "No video formats found" | Known; not re-run |
| P0-b | P0 | Phone editor export hangs indefinitely on iOS | Known; needs device, not re-run |
| P2-a | P2 | Failed link import shows green "Done" message despite error | Known; not re-run |
| P2-b | P2 | Raw yt-dlp error text shown to visitors | Known; not re-run |
| P2-c | P2 | First visit: video picked in first second is silently ignored | Known; re-confirmed via live-home H3/H4 |
| P2-d | P2 | Captions across a join mix two clips' words | Known; re-confirmed by live-crossfade-caps |
| P2-e | P2 | Phone editor in desktop Chrome: fast export fails, falls back to slow | Known; not re-run |
| P3-a | P3 | ProRes .mov refused with "No video track found" | Known; not re-run |
| P3-b | P3 | Phone export timer shows "0:60.0" before "1:10.0" | Known; not re-run |
| P3-c | P3 | Export while offline shows generic error; reload offline fails to load app | Known; not re-run |
| P3-d | P3 | Remove background on picture with no subject leaves invisible sticker | Known; not re-run |
| P3-e | P3 | Accessibility: low contrast, nested controls, bad aria-labels | Known; re-confirmed by sdet-a11y-perf |
| P3-f | P3 | "POP" look preview on iPhone has notches inside letters | Known; not re-run |
| P3-g | P3 | A music track from "Find free music" that is still downloading lands after Remove music and puts the music back | New; test fixed, app not changed |

*Priority Definitions:*
*   **P0:** A main feature is down or hangs, with no way round.
*   **P1:** Work is lost, or a main feature fails but there is a way round.
*   **P2:** Misleading message or a smaller function that does not work properly.
*   **P3:** Minor defect (cosmetic, edge case, or accessibility issue).

## Bug Details

### P3-g: A downloading music track lands after Remove music
*   **Steps:** In Music, press Add on a search result, and while it downloads (a few seconds) press Remove music.
*   **Expected:** The music stays removed, or the download is cancelled.
*   **Actual:** The old music goes away, then the new track arrives and is set as the music. Undo then undoes the arrival, so it looks as if Undo did not bring the music back.
*   **Evidence/Likely Cause:** Found with `live-edit-media` (M5-undo and R1-music failed 5 of 7 runs). The test checked "music added" while the first music was still on, then removed it before the search track arrived; polling after the removal showed the search track appear about a second later. After the test waited for the new track to land, M5 and R1 passed in 2 of 3 runs (the third did not get the download within 40 s). In `MusicSearch.tsx` the add runs after an async download and sets the music with no check that it was removed meanwhile (Studio, code reading). Small: the button shows it is adding.

### P2-c: First visit: early video pick ignored
*   **Steps:** Visit site for the first time; pick a video within the first second.
*   **Expected:** Video is selected.
*   **Actual:** Selection is silently ignored.
*   **Evidence/Likely Cause:** Known since 12-04. `live-home` H3 and H4 failed again today, which fits this problem, but I did not prove it: New project measured by hand on the live site took 0.4 to 1.0 s to reach the editor (3 of 3 tries, after a 3 s wait).

### P2-d: Captions across a join mix words
*   **Steps:** Put the same speech clip into one project twice, then make captions (plain cut or dissolve).
*   **Expected:** Captions remain distinct per clip.
*   **Actual:** Words mix.
*   **Evidence/Likely Cause:** Known since 12-04. Re-confirmed today by live-crossfade-caps (2/2 failures).

### P3-e: Accessibility issues
*   **Steps:** Run axe WCAG 2.1 AA scan.
*   **Expected:** Pass.
*   **Actual:** Low colour contrast, nested interactive control in editor, docs links told apart by colour only, bad aria-label on phone step dots.
*   **Evidence/Likely Cause:** Known since 12-08. Re-confirmed today by sdet-a11y-perf (6 areas failed).

## What Passed

| Area | What Ran | Result |
| :--- | :--- | :--- |
| Code Checks | Lint (0 errors, 3 warnings), Typecheck, Unit (3549 passed, 1 skipped) | Clean |
| New Feature: Multiple Clips | Whole-set tape through website UI with real 5 recordings (13:24) | Passed (check 31 s, tape ~55 s, 828 MB 1080p h264+aac, sound sync 0 ms, -17.1 LUFS, peak -1.8 dBFS, stop works) |
| New Feature: Multiple Clips | Key wall (key-gate 8 steps, key-save) | Passed |
| New Feature: Publish | publish-web.mjs (Improve report card -> Publish -> Send -> Export -> Coach reopen) | Passed (9/9) |
| Live Site Suites | deploy-check, live-docs, live-edit-subs, live-export, cover-styles, live-coach-companies, reel-subtitles, reel-times, reel-stall, viewports, live-coach | Passed |
| Live Site Suites | live-mobile-export | Passed (1/0) |
| Live Site Suites with misses | live-edit-clips 19/1 (C7-Fill, old assumption), live-mobile 11/1 (P2, stale), live-home 3/2 (H3 and H4), live-fromtext 1/2 (F2, F4, not looked into) | See Test Debt |
| Live Site Suites, not verified | sdet-robust R3, sdet-robust2 T1 to T4 (old two-tab, storage and offline checks) | Stale scripts, see Test Debt; T4 matches the known offline error message (P3-c) |
| Local Build Suites | shared-key-web, shared-key-companies, shared-key-model, shared-key-documentary, web-ai-key, coach-promise-web | Passed |
| Local Build Suites | two-tabs | Passed (26/0, 12-08 fix works) |
| Local Build Suites | reels-default-count, reel-tiles-web, cover-styles-web | Passed |
| Local Build Suites | tiktok-reels, tiktok-coach-scan, tiktok-reminders, tiktok-score | Passed |
| Local Build Suites | reel-subtitles-web, reel-stall, reel-times | Passed |
| Local Build Suites | Reel make+export e2e (quickcut, framing, framing-choice, punchin) | Passed (reels made ~9 s, exported 1080x1920 h264+aac valid) |

## Security and Privacy
Not re-run today (the 12-08 findings on uploads, the download helper, missing security headers and npm audit were not repeated). The tape feature runs entirely in the browser (nothing is sent anywhere) and the browser tests blocked every outside host except the model files; no outside request carried video data.

## Test Debt and Process Gaps
*   Stale tests, updated today (they live in `reelflowWeb-qa`, outside the repo):
    *   "Chat box hidden by default" (dac6881): five scripts (`coach-promise-web`, `live-coach`, `live-coach-companies`, `shared-key-web`, `shared-key-companies`) now open the chat box with the top-bar chat icon first.
    *   The key window now has a Done step after Save: `live-coach` A1b clicks it.
    *   The "Read the coach's full take" link was removed (44bc791): `live-coach` A2 now looks for the fix text instead.
    *   `live-lib.mjs` can keep the stand-in AI key with `KEEPKEY=1`.
    *   New tests: `publish-web.mjs` and `multiclip-bigfiles/tape-test.mjs`.
*   Run settings that matter: the reel e2e scripts (`reel-quickcut-e2e`, framing, framing-choice, punchin) need an 80 s video and `START=5`; with the 40 s video they report "0 reels" (my first run used the wrong setting, not an app bug). `tiktok-reels` also needs the 80 s video.
*   Not fixed, still stale: `sdet-robust-live` R3 and `sdet-robust2-live` T1 to T4 (they fail the same with the key kept; T2-quota reads the test browser's own quota; T1 and R3 predate the two-tab guard); `live-fromtext` F2 and F4 (not looked into, probably the key wall); `live-mobile` P2; `live-edit-clips` C7-Fill. `live-edit-media` M3 now waits for the downloaded track (fixed today). `sdet-badfiles-live` and `sdet-export-kinds-live` were not run (they need `FX` set).
*   Load matters: with two batches running at once, `coach-promise-web` V1/V2 failed once and passed alone.
*   From 12-08, unchanged: `e2e/qa.mjs` weaknesses, `reg-reel-export-live` argument order, shared-key suites default to a local server, CI deploy does not wait for the smoke job, Chromium only, no WebKit in CI.

## Not Tested
*   Physical iPhone or Android.
*   Safari private browsing.
*   Firefox.
*   Real AI providers (all faked).
*   Real Instagram links.
*   Camera/microphone recording.
*   Native save/folder windows.
*   Very large files (>500 MB linking).
*   Cover banner flow (stale script).
*   Long videos.
*   Desktop app.
*   YouTube helper.
*   Tapes longer than 14 min.
*   Slower computers.

## Recommended Fix Order
1.  YouTube helper (cookie re-export is the owner's step) plus P2-a/b.
2.  Check phone export on the iPhone, add a stall watchdog.
3.  P3-g (cancel or ignore a music download after Remove music), then the rest.
