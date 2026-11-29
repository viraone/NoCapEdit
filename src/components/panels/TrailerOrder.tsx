"use client";
import { ChevronUp, ChevronDown } from "lucide-react";
import { useRecap } from "@/lib/recap/recapStore";
import { currentOrder } from "@/lib/recap/order";
import { setAt, type PerformerSet } from "@/lib/recap/performers";

export function TrailerOrder({ sets }: { sets: PerformerSet[] }) {
  const laughs = useRecap((s) => s.laughs);
  const kept = useRecap((s) => s.kept);
  const order = useRecap((s) => s.order);
  const opensWith = useRecap((s) => s.opensWith);
  const titles = useRecap((s) => s.titles);
  const names = useRecap((s) => s.names);
  const moveMoment = useRecap((s) => s.moveMoment);
  const resetOrder = useRecap((s) => s.resetOrder);

  const ids = currentOrder(order, laughs ?? [], kept, opensWith);
  if (ids.length < 2) return null;

  return (
    <div data-recap-order className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[15px] font-semibold text-white">Trailer order</p>
        {order.length > 0 && (
          <button
            type="button"
            data-recap-order-reset
            className="text-[14px] text-label-2 underline"
            onClick={resetOrder}
          >
            Back to automatic
          </button>
        )}
      </div>
      {ids.map((id, idx) => {
        const laugh = laughs?.find((l) => l.id === id);
        if (!laugh) return null;
        const i = setAt(sets, laugh.start);
        const performer = i >= 0 ? (names[i] ?? sets[i].name) : "";
        const title = titles[id] ?? "";
        const main =
          performer ||
          title ||
          `Laugh at ${Math.floor(laugh.start / 60)}:${String(Math.floor(laugh.start % 60)).padStart(2, "0")}`;
        // The time in the show tells apart two moments with the same name.
        const at = `${Math.floor(laugh.start / 60)}:${String(Math.floor(laugh.start % 60)).padStart(2, "0")}`;
        const sub = performer && title ? `${title} · ${at}` : performer || title ? at : "";
        const isFirst = idx === 0;
        const isLast = idx === ids.length - 1;
        return (
          <div
            key={id}
            data-recap-order-row
            className="flex items-center gap-2 rounded-lg border border-sys-gray4 bg-sys-gray5 px-2 py-1.5"
          >
            <span className="w-5 shrink-0 text-center text-[15px] font-bold text-white">
              {idx + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] text-white">{main}</span>
              {sub && <span className="block truncate text-[14px] text-label-2">{sub}</span>}
            </span>
            <button
              type="button"
              data-recap-move-up
              aria-label={`Move ${main} earlier`}
              disabled={isFirst}
              onClick={() => moveMoment(id, -1)}
              className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[8px] border border-sys-gray4 text-white disabled:opacity-30"
            >
              <ChevronUp size={18} />
            </button>
            <button
              type="button"
              data-recap-move-down
              aria-label={`Move ${main} later`}
              disabled={isLast}
              onClick={() => moveMoment(id, 1)}
              className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[8px] border border-sys-gray4 text-white disabled:opacity-30"
            >
              <ChevronDown size={18} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
