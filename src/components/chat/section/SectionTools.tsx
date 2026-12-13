"use client";

export function SectionTools(props: {
  canDelete: boolean; snap: boolean; zoomed: boolean;
  onSplit: () => void; onDelete: () => void;
  onZoomStart: () => void; onZoomEnd: () => void; onZoomIn: () => void; onZoomOut: () => void; onZoomWhole: () => void;
  onPlayEnd: () => void; onSnap: (on: boolean) => void;
}) {
  const btn = "rounded-md bg-sys-gray4 px-2.5 py-1 text-[12px] text-white hover:bg-sys-gray3 disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-2">
        <button type="button" data-testid="tool-split" className={btn} onClick={props.onSplit}>Split (S)</button>
        <button type="button" data-testid="tool-delete" className={btn} onClick={props.onDelete} disabled={!props.canDelete}>Delete part (⌫)</button>
        <button type="button" data-testid="tool-play-end" className={btn} onClick={props.onPlayEnd}>▶ Play end</button>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" data-testid="zoom-start" className={btn} onClick={props.onZoomStart}>Zoom start</button>
        <button type="button" data-testid="zoom-end" className={btn} onClick={props.onZoomEnd}>Zoom end</button>
        <button type="button" data-testid="zoom-out" className={btn} onClick={props.onZoomOut} title="Zoom out">−</button>
        <button type="button" data-testid="zoom-in" className={btn} onClick={props.onZoomIn} title="Zoom in">+</button>
        <button type="button" data-testid="zoom-whole" className={btn} onClick={props.onZoomWhole} disabled={!props.zoomed}>Whole</button>
        <label className="text-[12px] text-label-2">
          <input
            type="checkbox"
            data-testid="tool-snap"
            checked={props.snap}
            onChange={(e) => props.onSnap(e.target.checked)}
          />
          {" "}Snap to pauses
        </label>
      </div>
    </div>
  );
}
