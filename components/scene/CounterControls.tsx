"use client";

import type { MachinePose } from "@/lib/layout";

const OPTIONS: { key: keyof MachinePose; label: string }[] = [
  { key: "counterPens", label: "Stojánek s propiskami" },
  { key: "counterBrochures", label: "Prospekty" },
  { key: "counterCards", label: "Vizitky" },
  { key: "counterCandy", label: "Mísa s bonbony" },
];

export function CounterControlsPanel({
  itemId,
  name,
  pose,
  footprintWarn,
  onPose,
}: {
  itemId: string;
  name: string;
  pose: MachinePose;
  footprintWarn?: boolean;
  onPose: (id: string, patch: Partial<MachinePose>) => void;
}) {
  return (
    <div className="w-[260px] rounded-2xl border border-white/20 bg-[#0c121c]/92 p-3 text-white shadow-xl backdrop-blur-md">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/90">Pult</div>
      <div className="mt-0.5 truncate text-[14px] font-semibold tracking-tight">{name}</div>
      <p className="mt-1 text-[11px] text-white/60">Táhni modelem pro posun · oblouky pro otočení</p>
      {footprintWarn && <p className="mt-2 text-xs font-medium text-[#f0b429]">Půdorys přesahuje plochu.</p>}

      <div className="mt-3 border-t border-white/10 pt-3">
        <div className="mb-2 text-[11px] font-semibold text-white/80">Vybavení desky</div>
        <ul className="space-y-1.5">
          {OPTIONS.map(({ key, label }) => {
            const on = Boolean(pose[key]);
            return (
              <li key={key}>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 text-[13px] hover:bg-white/10">
                  <input
                    type="checkbox"
                    className="size-3.5 accent-sky-400"
                    checked={on}
                    onChange={() => onPose(itemId, { [key]: !on })}
                    onPointerDown={(event) => event.stopPropagation()}
                  />
                  <span>{label}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
