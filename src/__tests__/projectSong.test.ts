import { describe, expect, it } from "vitest";
import { projectMusicName, songFromFileName } from "@/lib/phone/projectSong";

describe("songFromFileName", () => {
  it("reads artist and title from a plain file name", () => {
    expect(songFromFileName("Ann Band - Blue Door.mp3")).toEqual({ title: "Blue Door", artist: "Ann Band" });
  });

  it("drops official / original / audio tags", () => {
    expect(songFromFileName("Ann Band - Blue Door (ORIGINAL DEMO).mp3")).toEqual({ title: "Blue Door", artist: "Ann Band" });
    expect(songFromFileName("Ann Band - Blue Door [Official Audio].m4a")).toEqual({ title: "Blue Door", artist: "Ann Band" });
  });

  it("keeps remix and feat tags", () => {
    expect(songFromFileName("Ann Band - Blue Door (Remix).mp3")).toEqual({ title: "Blue Door (Remix)", artist: "Ann Band" });
    expect(songFromFileName("Ann Band - Blue Door (feat. Bo).mp3")).toEqual({ title: "Blue Door (feat. Bo)", artist: "Ann Band" });
  });

  it("returns null when the name does not read clearly", () => {
    expect(songFromFileName("Blue Door.mp3")).toBeNull();
    expect(songFromFileName("A - B - C.mp3")).toBeNull();
    expect(songFromFileName("01 - Blue Door.mp3")).toBeNull();
    expect(songFromFileName("")).toBeNull();
    expect(songFromFileName(null)).toBeNull();
  });
});

describe("projectMusicName", () => {
  it("returns null when there is no music", () => {
    expect(projectMusicName(null)).toBeNull();
    expect(projectMusicName({})).toBeNull();
    expect(projectMusicName({ music: null })).toBeNull();
    expect(projectMusicName({ music: { name: "Blue Door", volume: 0 } })).toBeNull();
  });

  it("returns the name when music plays", () => {
    expect(projectMusicName({ music: { name: "Blue Door", volume: 0.5 } })).toBe("Blue Door");
  });
});
