import { describe, expect, it } from "vitest";
import { sameTrack, findTrack, splitFeatured, songQuery } from "../../desktop/lib/phone.mjs";

const node = (id: string, desc: string, y: number) => ({ text: "", desc, id, cls: "View", clickable: true, x: 540, y, w: 1080, h: 161 });

describe("sameTrack", () => {
  it("matches exact title and artist", () => {
    expect(sameTrack("Select track Timber by Pitbull, Kesha,3:24", "Timber", "Pitbull")).toEqual({ title: "Timber", artist: "Pitbull, Kesha" });
  });

  it("matches case-insensitive", () => {
    expect(sameTrack("Select track Timber by Pitbull, Kesha,3:24", "timber", "KESHA")).not.toBeNull();
  });

  it("matches full artist string", () => {
    expect(sameTrack("Select track Timber by Pitbull, Kesha,3:24", "Timber", "Pitbull, Kesha")).not.toBeNull();
  });

  it("matches player bar (no length)", () => {
    expect(sameTrack("Select track Timber by Pitbull, Kesha", "Timber", "Pitbull")).not.toBeNull();
  });

  it("matches explicit marker", () => {
    expect(sameTrack("Select track Time of Our Lives by Pitbull, Ne-Yo,explicit,3:49", "Time of Our Lives", "Ne-Yo")).toEqual({ title: "Time of Our Lives", artist: "Pitbull, Ne-Yo" });
  });

  it("rejects different artist", () => {
    expect(sameTrack("Select track Timber (Pitbull Tribute) by Iron Reich,3:03", "Timber", "Pitbull")).toBeNull();
  });

  it("rejects different artist 2", () => {
    expect(sameTrack("Select track Timber by The Jagged Edges,4:55", "Timber", "Pitbull")).toBeNull();
  });

  it("rejects partial artist name", () => {
    expect(sameTrack("Select track Timber by Pitbull, Kesha,3:24", "Timber", "Pit")).toBeNull();
  });

  it("handles title with 'by'", () => {
    expect(sameTrack("Select track Stand by Me by Ben E. King,2:57", "Stand by Me", "Ben E. King")).toEqual({ title: "Stand by Me", artist: "Ben E. King" });
  });

  it("handles accents", () => {
    expect(sameTrack("Select track Déjà Vu by Beyoncé,4:00", "Deja Vu", "beyonce")).not.toBeNull();
  });

  it("handles curly quotes", () => {
    expect(sameTrack("Select track Don’t Stop the Party (feat. TJR) by Pitbull,3:26", "Don't Stop the Party (feat. TJR)", "Pitbull")).not.toBeNull();
  });

  it("rejects wrong prefix", () => {
    expect(sameTrack("Save Timber by Pitbull, Kesha", "Timber", "Pitbull")).toBeNull();
  });

  it("rejects empty title", () => {
    expect(sameTrack("Select track Timber by Pitbull, Kesha,3:24", "", "Pitbull")).toBeNull();
  });

  it("rejects empty artist", () => {
    expect(sameTrack("Select track Timber by Pitbull, Kesha,3:24", "Timber", "")).toBeNull();
  });
});

describe("findTrack", () => {
  it("finds single match", () => {
    const nodes = [
      node("track_container", "Select track Timber by Pitbull, Kesha,3:24", 834),
      node("track_container", "Select track Time of Our Lives by Pitbull, Ne-Yo,explicit,3:49", 995),
      node("audio_browser_track_6_1", "Select track Timber by The Jagged Edges,4:55", 1800),
      node("", "Save Timber by Pitbull, Kesha", 2000),
    ];
    const res = findTrack(nodes, "Timber", "Pitbull");
    expect(res.count).toBe(1);
    expect(res.row?.y).toBe(834);
    expect(res.seen).toHaveLength(3);
    expect(res.seen[0]).toBe("Timber by Pitbull, Kesha,3:24");
  });

  it("returns null for multiple matches", () => {
    const nodes = [
      node("track_container", "Select track Timber by Pitbull, Kesha,3:24", 834),
      node("track_container", "Select track Timber by Pitbull, Kesha,3:24", 995),
    ];
    const res = findTrack(nodes, "Timber", "Pitbull");
    expect(res.count).toBe(2);
    expect(res.row).toBeNull();
  });

  it("returns null for no match", () => {
    const nodes = [
      node("track_container", "Select track Timber by Pitbull, Kesha,3:24", 834),
    ];
    const res = findTrack(nodes, "Fireball", "Pitbull");
    expect(res.count).toBe(0);
    expect(res.row).toBeNull();
  });

  it("ignores audio_bar_select_tap_target", () => {
    const nodes = [
      node("audio_bar_select_tap_target", "Select track Timber by Pitbull, Kesha", 100),
    ];
    const res = findTrack(nodes, "Timber", "Pitbull");
    expect(res.count).toBe(0);
    expect(res.seen).toEqual([]);
  });
});

describe("splitFeatured", () => {
  it("splits feat. with comma", () => {
    expect(splitFeatured("One Dance (feat. WizKid, Kyla)")).toEqual({ base: "One Dance", featured: ["WizKid", "Kyla"] });
  });

  it("splits feat. with ampersand", () => {
    expect(splitFeatured("One Dance (feat. Wizkid & Kyla)").featured).toEqual(["Wizkid", "Kyla"]);
  });

  it("leaves non-featured brackets alone", () => {
    expect(splitFeatured("Hotline Bling [Karaoke Version]")).toEqual({ base: "Hotline Bling [Karaoke Version]", featured: [] });
  });
});

describe("songQuery", () => {
  it("strips featured and fits within max", () => {
    expect(songQuery("Hold On, We're Going Home (feat. Majid Jordan)", "Drake")).toBe("Hold On, We're Going Home Drake");
  });

  it("returns simple title + artist", () => {
    expect(songQuery("Hotline Bling", "Drake")).toBe("Hotline Bling Drake");
  });

  it("truncates long titles while keeping artist suffix", () => {
    const long = songQuery("A very long song title that keeps going on and on forever", "Drake");
    expect(long.length).toBeLessThanOrEqual(40);
    expect(long.endsWith(" Drake")).toBe(true);
  });
});

describe("sameTrack loose feat matching", () => {
  it("matches when feat is in artist list instead of title", () => {
    expect(sameTrack("select track Hold On, We're Going Home by Drake, Majid Jordan,3:47", "Hold On, We're Going Home (feat. Majid Jordan)", "Drake")).not.toBeNull();
  });

  it("matches when feat names are written differently", () => {
    expect(sameTrack("select track One Dance (feat. WizKid, Kyla) by Drake,2:53", "One Dance (feat. Wizkid & Kyla)", "Drake")).not.toBeNull();
  });

  it("rejects when title has no feat but row does", () => {
    expect(sameTrack("select track One Dance (feat. WizKid, Kyla) by Drake,2:53", "One Dance", "Drake")).toBeNull();
  });

  it("rejects when feat names differ", () => {
    expect(sameTrack("select track Song (feat. B) by Drake,3:00", "Song (feat. A)", "Drake")).toBeNull();
  });

  it("rejects when title has feat but row does not", () => {
    expect(sameTrack("select track Song by Drake,3:00", "Song (feat. A)", "Drake")).toBeNull();
  });

  it("rejects when artist does not match", () => {
    expect(sameTrack("select track Hold On, We're Going Home (feat. HALO) by Hanno, LEØN, J R,3:01", "Hold On, We're Going Home", "Drake")).toBeNull();
  });
});

describe("findTrack explicit disambiguation", () => {
  it("picks non-explicit when explicit and clean rows match same song", () => {
    const nodes = [
      node("row", "select track In My Feelings by Drake,explicit,3:37", 100),
      node("row", "select track In My Feelings by Drake,3:37", 200),
    ];
    const res = findTrack(nodes, "In My Feelings", "Drake");
    expect(res.count).toBe(1);
    expect(res.row?.desc).toBe("select track In My Feelings by Drake,3:37");
  });

  it("returns null when two clean rows match same song", () => {
    const nodes = [
      node("row", "select track In My Feelings by Drake,3:37", 100),
      node("row", "select track In My Feelings by Drake,3:40", 200),
    ];
    const res = findTrack(nodes, "In My Feelings", "Drake");
    expect(res.row).toBeNull();
    expect(res.count).toBe(2);
  });

  it("picks single explicit row alone", () => {
    const nodes = [
      node("row", "select track In My Feelings by Drake,explicit,3:37", 100),
    ];
    const res = findTrack(nodes, "In My Feelings", "Drake");
    expect(res.count).toBe(1);
    expect(res.row?.desc).toBe("select track In My Feelings by Drake,explicit,3:37");
  });

  it("returns null when explicit and different-artist rows match", () => {
    const nodes = [
      node("row", "select track Song by Drake,explicit,3:00", 100),
      node("row", "select track Song by Drake, Future,3:00", 200),
    ];
    const res = findTrack(nodes, "Song", "Drake");
    expect(res.row).toBeNull();
    expect(res.count).toBe(2);
  });

  it("prefers exact match over loose when both match", () => {
    const nodes = [
      node("row", "select track Song (feat. A) by Drake,3:00", 100),
      node("row", "select track Song by Drake, A,3:00", 200),
    ];
    const res = findTrack(nodes, "Song (feat. A)", "Drake");
    expect(res.count).toBe(1);
    expect(res.row?.desc).toBe("select track Song (feat. A) by Drake,3:00");
  });
});
