import { describe, it, expect } from "vitest";
import { matchReel } from "@/lib/coach/matchReel";
import { createProject, createTextOverlay } from "@/lib/models/project";
import type { VideoProject, MusicTrack } from "@/lib/models/project";

function makeMusic(volume: number, assetId = "music-1"): MusicTrack {
  return {
    assetId,
    name: "Song",
    duration: 30,
    volume,
    fadeIn: 0,
    fadeOut: 0,
    startOffset: 0,
    loop: false,
  };
}

function makeProject(overrides: Partial<VideoProject> = {}): VideoProject {
  return createProject(overrides);
}

describe("matchReel", () => {
  it("returns [] when nothing differs", () => {
    const draft = makeProject();
    const source = makeProject();
    expect(matchReel(draft, source)).toEqual([]);
  });

  it("copies caption style when it differs", () => {
    const draft = makeProject();
    const source = makeProject();
    source.subtitleStyle.presetId = "bold";
    source.subtitleStyle.textColor = "#ff0000";
    const changes = matchReel(draft, source);
    expect(changes).toEqual(["Caption style"]);
    expect(draft.subtitleStyle.presetId).toBe("bold");
    expect(draft.subtitleStyle.textColor).toBe("#ff0000");
    // deep copy: mutating draft must not affect source
    draft.subtitleStyle.presetId = "changed";
    expect(source.subtitleStyle.presetId).toBe("bold");
  });

  it("second call returns [] after caption style copied", () => {
    const draft = makeProject();
    const source = makeProject();
    source.subtitleStyle.presetId = "bold";
    expect(matchReel(draft, source)).toEqual(["Caption style"]);
    expect(matchReel(draft, source)).toEqual([]);
  });

  it("copies title font fields from first matching source text overlay", () => {
    const draftTitle = createTextOverlay("title", 0, 5);
    draftTitle.fontFamily = "inter";
    draftTitle.color = "#000000";
    draftTitle.background = null;
    draftTitle.bold = false;
    draftTitle.italic = false;
    draftTitle.text = "Draft title";
    draftTitle.fontSize = 0.05;
    draftTitle.x = 0.5;
    draftTitle.y = 0.22;

    const sourceTitle = createTextOverlay("title", 1, 6);
    sourceTitle.fontFamily = "bangers";
    sourceTitle.color = "#ff0000";
    sourceTitle.background = "#00ff00";
    sourceTitle.bold = true;
    sourceTitle.italic = true;
    sourceTitle.text = "Source title";
    sourceTitle.fontSize = 0.08;
    sourceTitle.x = 0.1;
    sourceTitle.y = 0.9;

    const draft = makeProject({ overlays: [draftTitle] });
    const source = makeProject({ overlays: [sourceTitle] });

    const changes = matchReel(draft, source);
    expect(changes).toEqual(["Title fonts and colours"]);

    const d = draft.overlays[0] as typeof draftTitle;
    expect(d.fontFamily).toBe("bangers");
    expect(d.color).toBe("#ff0000");
    expect(d.background).toBe("#00ff00");
    expect(d.bold).toBe(true);
    expect(d.italic).toBe(true);
    // untouched fields
    expect(d.text).toBe("Draft title");
    expect(d.fontSize).toBe(0.05);
    expect(d.x).toBe(0.5);
    expect(d.y).toBe(0.22);
    expect(d.start).toBe(0);
    expect(d.end).toBe(5);
    expect(d.id).toBe(draftTitle.id);
  });

  it("picks the source overlay with the smallest start for the variant", () => {
    const draftTitle = createTextOverlay("title", 0, 5);
    draftTitle.fontFamily = "inter";

    const late = createTextOverlay("title", 10, 15);
    late.fontFamily = "playfair";
    const early = createTextOverlay("title", 2, 7);
    early.fontFamily = "bebas";

    const draft = makeProject({ overlays: [draftTitle] });
    const source = makeProject({ overlays: [late, early] });

    matchReel(draft, source);
    expect((draft.overlays[0] as typeof draftTitle).fontFamily).toBe("bebas");
  });

  it("matches banner variant separately from title", () => {
    const draftBanner = createTextOverlay("banner", 0, 5);
    draftBanner.fontFamily = "inter";
    const sourceTitle = createTextOverlay("title", 0, 5);
    sourceTitle.fontFamily = "bangers";
    const sourceBanner = createTextOverlay("banner", 0, 5);
    sourceBanner.fontFamily = "marker";

    const draft = makeProject({ overlays: [draftBanner] });
    const source = makeProject({ overlays: [sourceTitle, sourceBanner] });

    matchReel(draft, source);
    expect((draft.overlays[0] as typeof draftBanner).fontFamily).toBe("marker");
  });

  it("does not add title entry when no field really changed", () => {
    const draftTitle = createTextOverlay("title", 0, 5);
    const sourceTitle = createTextOverlay("title", 1, 6);
    // same font fields by default
    const draft = makeProject({ overlays: [draftTitle] });
    const source = makeProject({ overlays: [sourceTitle] });
    expect(matchReel(draft, source)).toEqual([]);
  });

  it("second call returns [] after titles copied", () => {
    const draftTitle = createTextOverlay("title", 0, 5);
    draftTitle.fontFamily = "inter";
    const sourceTitle = createTextOverlay("title", 0, 5);
    sourceTitle.fontFamily = "bangers";
    const draft = makeProject({ overlays: [draftTitle] });
    const source = makeProject({ overlays: [sourceTitle] });
    expect(matchReel(draft, source)).toEqual(["Title fonts and colours"]);
    expect(matchReel(draft, source)).toEqual([]);
  });

  it("copies music volume and reports percent", () => {
    const draft = makeProject({ music: makeMusic(0.4) });
    const source = makeProject({ music: makeMusic(0.25) });
    const changes = matchReel(draft, source);
    expect(changes).toEqual(["Music level (25%)"]);
    expect(draft.music!.volume).toBe(0.25);
    // song identity unchanged
    expect(draft.music!.assetId).toBe("music-1");
    expect(draft.music!.name).toBe("Song");
  });

  it("does not change music when one side is null", () => {
    const draft = makeProject({ music: makeMusic(0.4) });
    const source = makeProject({ music: null });
    expect(matchReel(draft, source)).toEqual([]);
    expect(draft.music!.volume).toBe(0.4);
  });

  it("does not change music when volumes equal", () => {
    const draft = makeProject({ music: makeMusic(0.4) });
    const source = makeProject({ music: makeMusic(0.4, "other") });
    expect(matchReel(draft, source)).toEqual([]);
    expect(draft.music!.assetId).toBe("music-1");
  });

  it("second call returns [] after music copied", () => {
    const draft = makeProject({ music: makeMusic(0.4) });
    const source = makeProject({ music: makeMusic(0.25) });
    expect(matchReel(draft, source)).toEqual(["Music level (25%)"]);
    expect(matchReel(draft, source)).toEqual([]);
  });

  it("reports all three changes in order", () => {
    const draftTitle = createTextOverlay("title", 0, 5);
    draftTitle.fontFamily = "inter";
    const sourceTitle = createTextOverlay("title", 0, 5);
    sourceTitle.fontFamily = "bangers";
    const draft = makeProject({ overlays: [draftTitle], music: makeMusic(0.4) });
    const source = makeProject({ overlays: [sourceTitle], music: makeMusic(0.25) });
    source.subtitleStyle.presetId = "bold";
    const changes = matchReel(draft, source);
    expect(changes).toEqual(["Caption style", "Title fonts and colours", "Music level (25%)"]);
  });

  it("never changes source", () => {
    const draft = makeProject();
    const source = makeProject();
    source.subtitleStyle.presetId = "bold";
    const before = JSON.stringify(source);
    matchReel(draft, source);
    expect(JSON.stringify(source)).toBe(before);
  });

  it("leaves non-text overlays and clips untouched", () => {
    const draft = makeProject();
    const source = makeProject();
    source.subtitleStyle.presetId = "bold";
    const changes = matchReel(draft, source);
    expect(changes).toEqual(["Caption style"]);
    expect(draft.clips).toEqual([]);
    expect(draft.overlays).toEqual([]);
  });
});
