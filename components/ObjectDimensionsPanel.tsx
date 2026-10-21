"use client";

import type { Exhibit } from "@/lib/layout";

type Props = {
  item: Exhibit;
  onChange: (patch: Partial<Pick<Exhibit, "w" | "d" | "h">>) => void;
  onClose: () => void;
};

function mToMm(meters: number) {
  return Math.round(meters * 1000);
}

function mmToM(mm: number) {
  return Math.max(1, mm) / 1000;
}

export function ObjectDimensionsPanel({ item, onChange, onClose }: Props) {
  return (
    <div className="pointer-events-auto absolute right-3 top-14 z-40 w-[220px] rounded-2xl border border-white/20 bg-[#0c121c]/94 p-3 text-white shadow-xl backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold tracking-wide text-[#7eb6f0]">Rozměry</div>
          <div className="truncate text-sm font-semibold">{item.name}</div>
        </div>
        <button type="button" className="rounded px-1.5 py-0.5 text-xs text-white/60 hover:bg-white/10" onClick={onClose}>
          ✕
        </button>
      </div>
      <p className="mt-1 text-[10px] text-white/45">Obálka modelu v mm (X šířka, Y výška, Z hloubka)</p>
      <div className="mt-3 space-y-2">
        <DimField
          label="X"
          valueMm={mToMm(item.w)}
          onCommit={(mm) => onChange({ w: mmToM(mm) })}
        />
        <DimField
          label="Y"
          valueMm={mToMm(item.h)}
          onCommit={(mm) => onChange({ h: mmToM(mm) })}
        />
        <DimField
          label="Z"
          valueMm={mToMm(item.d)}
          onCommit={(mm) => onChange({ d: mmToM(mm) })}
        />
      </div>
    </div>
  );
}

function DimField({
  label,
  valueMm,
  onCommit,
}: {
  label: string;
  valueMm: number;
  onCommit: (mm: number) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="w-4 font-semibold text-[#7eb6f0]">{label}</span>
      <input
        type="number"
        min={1}
        step={1}
        defaultValue={valueMm}
        key={valueMm}
        className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-right tabular-nums outline-none focus:border-[#1574d4]/60"
        onBlur={(event) => {
          const n = Number(event.target.value);
          if (!Number.isFinite(n)) {
            event.target.value = String(valueMm);
            return;
          }
          onCommit(Math.round(n));
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") (event.target as HTMLInputElement).blur();
        }}
      />
      <span className="w-6 text-white/40">mm</span>
    </label>
  );
}
