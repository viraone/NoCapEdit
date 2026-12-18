import { useDropOff, cutPrint } from "@/lib/edit/dropOffStore";
import { useEditor } from "@/store/editorStore";

export function DropOffLayer(props: {
  pxPerSec: number;
  duration: number;
  top: number;
  height: number;
}) {
  const { drops, print } = useDropOff();
  const project = useEditor((s) => s.project);

  if (!project || drops.length === 0 || print !== cutPrint(project)) {
    return null;
  }

  return (
    <>
      {drops.map((d, i) => (
        <div
          key={i}
          data-drop-mark
          className="absolute z-20 pointer-events-none rounded-sm border-2 border-amber-400 bg-amber-400/30"
          style={{
            left: d.from * props.pxPerSec,
            width: (d.to - d.from) * props.pxPerSec,
            top: props.top,
            height: props.height,
          }}
        >
          <span className="bg-amber-400 px-1 text-[10px] font-bold text-black">−{d.lost}</span>
        </div>
      ))}
    </>
  );
}
