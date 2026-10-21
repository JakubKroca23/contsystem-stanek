"use client";

import { DEFAULT_APPEARANCE_ID, type Exhibit } from "@/lib/layout";

type Props = {
  item: Exhibit;
  onChange: (appearanceId: string) => void;
  onClose: () => void;
};

export function ObjectAppearancePanel({ item, onChange, onClose }: Props) {
  const current = item.appearanceId ?? DEFAULT_APPEARANCE_ID;

  return (
    <div className="pointer-events-auto absolute right-3 top-14 z-40 w-[220px] rounded-2xl border border-white/20 bg-[#0c121c]/94 p-3 text-white shadow-xl backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold tracking-wide text-[#7eb6f0]">Vzhled</div>
          <div className="truncate text-sm font-semibold">{item.name}</div>
        </div>
        <button type="button" className="rounded px-1.5 py-0.5 text-xs text-white/60 hover:bg-white/10" onClick={onClose}>
          ✕
        </button>
      </div>
      <p className="mt-1 text-[10px] text-white/45">Další varianty doplníme později</p>
      <fieldset className="mt-3 space-y-1">
        <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/10">
          <input
            type="radio"
            name="appearance"
            checked={current === DEFAULT_APPEARANCE_ID}
            onChange={() => onChange(DEFAULT_APPEARANCE_ID)}
          />
          <span className="text-sm">Výchozí</span>
        </label>
      </fieldset>
    </div>
  );
}
