// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  BANNER_ID,
  coachPrint,
  bannerProblem,
  bannerEnd,
  putBanner,
  currentBanner,
  bannerLines,
} from "@/lib/coach/banner";
import type { VideoProject, Overlay, Clip, TextOverlay } from "@/lib/models/project";

function makeProject(overlays: Overlay[] = [], clips: Clip[] = []): VideoProject {
  return {
    id: "test-project",
    version: 1,
    name: "Test",
    createdAt: 0,
    updatedAt: 0,
    formatId: "9:16",
    clips,
    cues: [],
    overlays,
    voiceovers: [],
    music: null,
    subtitleStyle: {
      presetId: "clean",
      sizeScale: 1,
      y: 0.72,
      x: 0.5,
      accentColor: null,
      textColor: null,
      highlight: true,
      uppercase: null,
      maxWidth: 0.86,
      speakerColors: false,
      emoji: null,
    },
    captions: {
      visible: true,
      showTranslated: false,
      sourceLanguage: "en",
      targetLanguage: "es",
    },
    safeZone: "none",
  } as unknown as VideoProject;
}

describe("coach banner", () => {
  it("putBanner twice leaves exactly one coach banner and keeps other overlays", () => {
    const otherOverlay: Overlay = {
      id: "other-1",
      kind: "text",
      variant: "title",
      text: "Title",
      start: 0,
      end: 10,
      x: 0.5,
      y: 0.5,
      fontSize: 0.05,
      fontFamily: "inter",
      color: "#fff",
      background: null,
      bold: false,
      italic: false,
      align: "center",
      opacity: 1,
      rotation: 0,
      maxWidth: 0.8,
    };
    const project = makeProject([otherOverlay]);
    putBanner(project, "First", false, 10);
    putBanner(project, "Second", false, 10);
    
    const banners = project.overlays.filter(o => o.id.startsWith(BANNER_ID)) as TextOverlay[];
    expect(banners.length).toBe(1);
    expect(banners[0].text).toBe("Second");
    
    const others = project.overlays.filter(o => !o.id.startsWith(BANNER_ID));
    expect(others.length).toBe(1);
    expect(others[0].id).toBe("other-1");
  });

  it("bannerEnd returns 5 for 52s video when not whole", () => {
    expect(bannerEnd(52, false)).toBe(5);
  });

  it("bannerEnd returns 3 for 3s video when not whole", () => {
    expect(bannerEnd(3, false)).toBe(3);
  });

  it("bannerProblem returns error for empty string", () => {
    expect(bannerProblem("")).toBe("The banner has no words.");
  });

  it("bannerProblem returns error for 41 letters", () => {
    const longText = "a".repeat(41);
    expect(bannerProblem(longText)).toBe("The banner is too long.");
  });

  it("bannerProblem returns error for emoji", () => {
    expect(bannerProblem("hi 😀")).toBe("Use plain keyboard characters only.");
  });

  it("bannerProblem returns null for clean title", () => {
    expect(bannerProblem("6 COMICS. 52 SECONDS.")).toBeNull();
  });

  it("coachPrint changes after putBanner", () => {
    const project = makeProject();
    const print1 = coachPrint(project);
    putBanner(project, "Hello", false, 10);
    const print2 = coachPrint(project);
    expect(print1).not.toBe(print2);
  });

  it("coachPrint changes after changing a clip's zoom", () => {
    const clip: Clip = {
      id: "clip-1",
      assetId: "asset-1",
      name: "Clip",
      duration: 10,
      width: 1080,
      height: 1920,
      hasAudio: true,
      inPoint: 0,
      outPoint: 10,
      speed: 1,
      preservePitch: true,
      zoom: 1,
      pan: { x: 0, y: 0 },
      volume: 1,
      background: "#000",
      transition: { type: "none", duration: 0.5 },
    };
    const project = makeProject([], [clip]);
    const print1 = coachPrint(project);
    project.clips[0].zoom = 1.5;
    const print2 = coachPrint(project);
    expect(print1).not.toBe(print2);
  });

  it("currentBanner returns null when no banner", () => {
    const project = makeProject();
    expect(currentBanner(project)).toBeNull();
  });

  it("currentBanner returns text and whole status", () => {
    const project = makeProject();
    putBanner(project, "Test Banner", false, 10);
    const banner = currentBanner(project);
    expect(banner).not.toBeNull();
    expect(banner?.text).toBe("Test Banner");
    expect(banner?.whole).toBe(false); // end is 5, 5 > 5.05 is false
    expect(banner?.spot).toBe("chest");
    
    putBanner(project, "Whole Banner", true, 10);
    const bannerWhole = currentBanner(project);
    expect(bannerWhole?.text).toBe("Whole Banner");
    expect(bannerWhole?.whole).toBe(true); // end is 10, 10 > 5.05 is true
    expect(bannerWhole?.spot).toBe("chest");
  });

  it("bannerLines splits long text optimally", () => {
    expect(bannerLines("Don't date girls named Jordan")).toBe("Don't date girls\nnamed Jordan");
    expect(bannerLines("Wait for the psychopathy line")).toBe("Wait for the\npsychopathy line");
    expect(bannerLines("  Short   hook ")).toBe("Short hook");
  });

  it("putBanner default is variant title, y 0.32", () => {
    const project = makeProject();
    putBanner(project, "Test", false, 10);
    const overlay = project.overlays.find((o) => o.id.startsWith(BANNER_ID)) as TextOverlay;
    expect(overlay.variant).toBe("title");
    expect(overlay.y).toBe(0.32);
  });

  it("putBanner spot top gives y 0.19", () => {
    const project = makeProject();
    putBanner(project, "Test", false, 10, "top");
    const overlay = project.overlays.find((o) => o.id.startsWith(BANNER_ID)) as TextOverlay;
    expect(overlay.y).toBe(0.19);
  });

  it("currentBanner gives original one-line text and spot", () => {
    const project = makeProject();
    putBanner(project, "Don't date girls named Jordan", false, 10);
    const banner = currentBanner(project);
    expect(banner?.text).toBe("Don't date girls named Jordan");
    expect(banner?.spot).toBe("chest");
  });

  it("currentBanner spot is null after setting overlay y to 0.5", () => {
    const project = makeProject();
    putBanner(project, "Test", false, 10);
    const overlay = project.overlays.find((o) => o.id.startsWith(BANNER_ID)) as TextOverlay;
    overlay.y = 0.5;
    const banner = currentBanner(project);
    expect(banner).not.toBeNull();
    expect(banner?.spot).toBeNull();
  });
});

describe("coachPrint and the coach in use", () => {
  it("A project that is not TikTok: JSON.parse(coachPrint(p)) is an array of length 7.", () => {
    const project = makeProject();
    const parsed = JSON.parse(coachPrint(project));
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed.length).toBe(7);
  });

  it("The same project with reel: { platform: \"tiktok\" }: the parsed array has length 8 and its last item is \"tiktok\".", () => {
    const project = makeProject();
    const tiktokProject = { ...project, reel: { platform: "tiktok" } } as unknown as VideoProject;
    const parsed = JSON.parse(coachPrint(tiktokProject));
    expect(parsed.length).toBe(8);
    expect(parsed[7]).toBe("tiktok");
  });

  it("The two prints above are different strings, and the first 7 items of both parsed arrays are deeply equal.", () => {
    const project = makeProject();
    const tiktokProject = { ...project, reel: { platform: "tiktok" } } as unknown as VideoProject;
    
    const print1 = coachPrint(project);
    const print2 = coachPrint(tiktokProject);
    
    expect(print1).not.toBe(print2);
    
    const parsed1 = JSON.parse(print1);
    const parsed2 = JSON.parse(print2);
    
    expect(parsed1.slice(0, 7)).toEqual(parsed2.slice(0, 7));
  });

  it("A project with formatId \"tiktok\" (no reel): the parsed array's last item is \"tiktok\".", () => {
    const project = makeProject();
    const tiktokProject = { ...project, formatId: "tiktok" } as unknown as VideoProject;
    const parsed = JSON.parse(coachPrint(tiktokProject));
    expect(parsed[parsed.length - 1]).toBe("tiktok");
  });
});
