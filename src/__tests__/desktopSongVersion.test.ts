import { describe, expect, it } from "vitest";
import { barNames, pickTrack } from "../../desktop/lib/songPick.mjs";
import { versionTrack } from "../../desktop/lib/songVersion.mjs";

const row = (d: string) => ({ desc: `Select track ${d}`, id: "row", text: "", cls: "", clickable: true, x: 0, y: 0, w: 1, h: 1 });
// What Instagram listed on the emulator, 2026-12-14.
const DMX = ["Party Up (Up in Here) [Re-Recorded / Remastered] by DMX,explicit,4:57", "Party Up (Up In Here) (Re-Recorded - Slowed + Reverb) by DMX,5:46",
  "Party Up (Up in Here) [Re-Recorded] by DMX,4:56", "Party Up (Up In Here) (Re-Recorded - Sped Up) by DMX,explicit,4:08",
  "Party Up (GTA Remix) (feat. YG) by Destructo,explicit,4:19", "X Gon' Give It To Ya by DMX,explicit,3:39"].map(row);
const EAGLES = ["Hotel California (2013 Remaster) by Eagles,6:31", "Hotel California by The Golden Eagles Instrumental Band,5:38",
  "Hotel California (Live On MTV, 1994) by Eagles,7:12", "Hotel California (Live) [1999 Remaster] (Live; 1999 Remaster) by Eagles,7:00",
  "Hotel California (Dance Version) by The Eagles Real Tribute Band,4:08"].map(row);
const PAC = ["I Get Around (feat. Shock G, Money B) by 2Pac,explicit,4:18", "I Get Around (Album Version (Edited)) by 2Pac,4:17",
  "I Get Around (Remix) [feat. Digital Underground] by 2Pac,explicit,6:03", "I Get Around (Remastered 2012) by The Beach Boys,2:12"].map(row);

describe("a song Instagram lists only with a version label", () => {
  it("picks the clean re-recorded Party Up, never the slowed or sped up one", () => {
    const found = pickTrack(DMX, "Party Up (Up in Here)", "DMX", true);
    expect(found.count).toBe(1);
    expect(found.row?.desc).toBe("Select track Party Up (Up in Here) [Re-Recorded] by DMX,4:56");
  });
  it("picks the remaster of Hotel California, never a live one or a tribute band", () => {
    expect(pickTrack(EAGLES, "Hotel California", "Eagles", true).row?.desc).toBe("Select track Hotel California (2013 Remaster) by Eagles,6:31");
  });
  it("picks 2Pac's album version, not the remix or another band's song", () => {
    expect(pickTrack(PAC, "I Get Around", "2Pac", true).row?.desc).toBe("Select track I Get Around (Album Version (Edited)) by 2Pac,4:17");
  });
  it("is for Stories only: without the last resort nothing is picked", () => {
    expect(pickTrack(DMX, "Party Up (Up in Here)", "DMX").count).toBe(0);
  });
  it("an exact row still wins over a labelled one", () => {
    const rows = [row("Hotel California (2013 Remaster) by Eagles,6:31"), row("Hotel California by Eagles,6:30")];
    expect(pickTrack(rows, "Hotel California", "Eagles", true).row?.desc).toBe("Select track Hotel California by Eagles,6:30");
  });
  it("takes an explicit version only when there is no clean one", () => {
    const rows = [row("Song (Remastered) by A,explicit,3:00")];
    expect(pickTrack(rows, "Song", "A", true).row).toBe(rows[0]);
  });
  it("refuses other labels, other artists, extra artists and longer titles", () => {
    for (const d of ["Song (Live) by A,3:00", "Song (Remix) by A,3:00", "Song (Karaoke Version) by A,3:00", "Song (Acoustic) by A,3:00",
      "Song (Remastered) by B,3:00", "Song (Remastered) by A, B,3:00", "Song Two (Remastered) by A,3:00", "Songs (Remastered) by A,3:00",
      "Song (Part 2) by A,3:00", "Song by A,3:00"]) expect(versionTrack(`Select track ${d}`, "Song", "A"), d).toBeNull();
  });
  it("accepts the usual labels", () => {
    for (const l of ["(Remastered)", "(2013 Remaster)", "(Remastered 2012)", "[Re-Recorded]", "(Single Version)", "(Radio Edit)", "(Album Version (Edited))", "(Mono)", "- Remastered"])
      expect(versionTrack(`Select track Song ${l} by A,3:00`, "Song", "A") !== null, l).toBe(l !== "- Remastered");
  });
  it("the player bar must name the very row that was tapped", () => {
    const tapped = "Select track Party Up (Up in Here) [Re-Recorded] by DMX,4:56";
    expect(barNames(tapped, tapped, "Party Up (Up in Here)", "DMX")).toEqual({ title: "Party Up (Up in Here) [Re-Recorded]", artist: "DMX" });
    expect(barNames(tapped, DMX[0].desc, "Party Up (Up in Here)", "DMX")).toBeNull();
    expect(barNames(tapped, DMX[4].desc, "Party Up (Up in Here)", "DMX")).toBeNull();
  });
});
