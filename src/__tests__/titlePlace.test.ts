import { describe, it, expect, vi, beforeEach } from "vitest";
import { createProject, createTextOverlay } from "@/lib/models/project";
import { clearTitleY, clearOverlayY, addTitleAt } from "@/lib/coach/titlePlace";
import { checkTitleCover, titleBox } from "@/lib/coach/titleCoverCheck";

vi.mock("@/lib/coach/titleCoverCheck", () => ({
  checkTitleCover: vi.fn(),
  titleBox: vi.fn(),
}));

describe("clearTitleY", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns a height whose box does not overlap the face when covered", async () => {
    const project = createProject();
    const urls = {};
    
    // Mock checkTitleCover to return covered with a face
    const face = { x: 0.3, y: 0.25, w: 0.4, h: 0.2 };
    vi.mocked(checkTitleCover).mockResolvedValue({
      kind: "covered",
      at: 0,
      share: 0.5,
      faces: [face],
    });

    // Mock titleBox to return a box based on the overlay y
    // The spec says: titleBox mock returns {x:0.2, y: ov.y-0.05, w:0.6, h:0.1}
    vi.mocked(titleBox).mockImplementation((_, ov) => {
      return {
        x: 0.2,
        y: ov.y - 0.05,
        w: 0.6,
        h: 0.1,
      };
    });

    const add = (draft: typeof project) => {
      const title = createTextOverlay("title", 0, 5);
      title.y = 0.32;
      draft.overlays.push(title);
    };

    const result = await clearTitleY(project, urls, add);

    expect(result).not.toBeNull();
    if (result !== null) {
      // Verify that the resulting box does not overlap the face
      // Resulting box: x:0.2, y:result-0.05, w:0.6, h:0.1
      // Face: x:0.3, y:0.25, w:0.4, h:0.2
      
      const boxY = result - 0.05;
      const boxH = 0.1;
      const boxBottom = boxY + boxH;
      
      const faceY = face.y;
      const faceH = face.h;
      const faceBottom = faceY + faceH;

      // Check vertical overlap
      const overlapsVertically = boxY < faceBottom && boxBottom > faceY;
      
      // Check horizontal overlap
      const boxX = 0.2;
      const boxW = 0.6;
      const boxRight = boxX + boxW;
      
      const faceX = face.x;
      const faceW = face.w;
      const faceRight = faceX + faceW;
      
      const overlapsHorizontally = boxX < faceRight && boxRight > faceX;

      expect(overlapsVertically && overlapsHorizontally).toBe(false);
    }
  });

  it("returns null when kind is clear", async () => {
    const project = createProject();
    const urls = {};
    
    vi.mocked(checkTitleCover).mockResolvedValue({ kind: "clear", at: 0, share: 0, faces: [] });

    const add = (draft: typeof project) => {
      const title = createTextOverlay("title", 0, 5);
      draft.overlays.push(title);
    };

    const result = await clearTitleY(project, urls, add);
    expect(result).toBeNull();
  });

  it("returns null when checkTitleCover rejects", async () => {
    const project = createProject();
    const urls = {};
    
    vi.mocked(checkTitleCover).mockRejectedValue(new Error("fail"));

    const add = (draft: typeof project) => {
      const title = createTextOverlay("title", 0, 5);
      draft.overlays.push(title);
    };

    const result = await clearTitleY(project, urls, add);
    expect(result).toBeNull();
  });

  it("returns null when checkTitleCover never resolves and timeout occurs", async () => {
    const project = createProject();
    const urls = {};
    
    vi.mocked(checkTitleCover).mockImplementation(() => new Promise(() => {}));

    const add = (draft: typeof project) => {
      const title = createTextOverlay("title", 0, 5);
      draft.overlays.push(title);
    };

    const result = await clearTitleY(project, urls, add, 10);
    expect(result).toBeNull();
  });
});

describe("clearOverlayY", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns a height whose box does not overlap the face when covered", async () => {
    const project = createProject();
    const urls = {};

    const face = { x: 0.3, y: 0.25, w: 0.4, h: 0.2 };
    vi.mocked(checkTitleCover).mockResolvedValue({
      kind: "covered",
      at: 0,
      share: 0.5,
      faces: [face],
    });

    vi.mocked(titleBox).mockImplementation((_, ov) => {
      return {
        x: 0.2,
        y: ov.y - 0.05,
        w: 0.6,
        h: 0.1,
      };
    });

    const overlay = createTextOverlay("title", 0, 3);
    overlay.y = 0.32;
    project.overlays.push(overlay);

    const result = await clearOverlayY(project, urls, overlay);

    expect(result).not.toBeNull();
    if (result !== null) {
      const boxY = result - 0.05;
      const boxH = 0.1;
      const boxBottom = boxY + boxH;

      const faceY = face.y;
      const faceH = face.h;
      const faceBottom = faceY + faceH;

      const overlapsVertically = boxY < faceBottom && boxBottom > faceY;

      const boxX = 0.2;
      const boxW = 0.6;
      const boxRight = boxX + boxW;

      const faceX = face.x;
      const faceW = face.w;
      const faceRight = faceX + faceW;

      const overlapsHorizontally = boxX < faceRight && boxRight > faceX;

      expect(overlapsVertically && overlapsHorizontally).toBe(false);
    }
  });

  it("returns null when kind is clear", async () => {
    const project = createProject();
    const urls = {};

    vi.mocked(checkTitleCover).mockResolvedValue({ kind: "clear", at: 0, share: 0, faces: [] });

    const overlay = createTextOverlay("title", 0, 3);
    project.overlays.push(overlay);

    const result = await clearOverlayY(project, urls, overlay);
    expect(result).toBeNull();
  });

  it("returns null when kind is noFace", async () => {
    const project = createProject();
    const urls = {};

    vi.mocked(checkTitleCover).mockResolvedValue({ kind: "noFace", at: 0, share: 0, faces: [] });

    const overlay = createTextOverlay("title", 0, 3);
    project.overlays.push(overlay);

    const result = await clearOverlayY(project, urls, overlay);
    expect(result).toBeNull();
  });

  it("returns null when checkTitleCover returns null", async () => {
    const project = createProject();
    const urls = {};

    vi.mocked(checkTitleCover).mockResolvedValue(null);

    const overlay = createTextOverlay("title", 0, 3);
    project.overlays.push(overlay);

    const result = await clearOverlayY(project, urls, overlay);
    expect(result).toBeNull();
  });

  it("returns null when checkTitleCover never resolves and timeout occurs", async () => {
    const project = createProject();
    const urls = {};

    vi.mocked(checkTitleCover).mockImplementation(() => new Promise(() => {}));

    const overlay = createTextOverlay("title", 0, 3);
    project.overlays.push(overlay);

    const result = await clearOverlayY(project, urls, overlay, 10);
    expect(result).toBeNull();
  });

  it("returns null when checkTitleCover rejects", async () => {
    const project = createProject();
    const urls = {};

    vi.mocked(checkTitleCover).mockRejectedValue(new Error("fail"));

    const overlay = createTextOverlay("title", 0, 3);
    project.overlays.push(overlay);

    const result = await clearOverlayY(project, urls, overlay);
    expect(result).toBeNull();
  });
});

describe("addTitleAt", () => {
  it("moves only the overlay add created", () => {
    const project = createProject();
    const existingTitle = createTextOverlay("title", 0, 5);
    existingTitle.y = 0.5;
    project.overlays.push(existingTitle);

    const add = (draft: typeof project) => {
      const newTitle = createTextOverlay("title", 0, 5);
      newTitle.y = 0.1;
      draft.overlays.push(newTitle);
    };

    const newY = 0.8;
    addTitleAt(project, add, newY);

    expect(project.overlays.length).toBe(2);
    
    const newTitle = project.overlays.find((o) => o.id !== existingTitle.id);
    expect(newTitle).toBeDefined();
    expect(newTitle?.y).toBe(newY);
    
    expect(existingTitle.y).toBe(0.5);
  });
});
