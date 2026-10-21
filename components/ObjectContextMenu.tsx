"use client";

import { BOOTH_GROUP_ID, type ContextMenuState } from "@/lib/layout";

type Props = {
  menu: ContextMenuState;
  onMove: () => void;
  onDimensions: () => void;
  onAppearance: () => void;
  onClose: () => void;
};

export function ObjectContextMenu({ menu, onMove, onDimensions, onAppearance, onClose }: Props) {
  const booth = menu.id === BOOTH_GROUP_ID;
  const left = Math.min(menu.clientX, typeof window !== "undefined" ? window.innerWidth - 180 : menu.clientX);
  const top = Math.min(menu.clientY, typeof window !== "undefined" ? window.innerHeight - 160 : menu.clientY);

  return (
    <div className="fixed inset-0 z-50" onPointerDown={onClose} onContextMenu={(event) => event.preventDefault()}>
      <div
        role="menu"
        className="absolute min-w-[160px] overflow-hidden rounded-xl border border-white/20 bg-[#0c121c]/96 py-1 text-sm text-white shadow-2xl backdrop-blur-md"
        style={{ left, top }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <MenuItem label="Přesunout" onClick={onMove} />
        {!booth && (
          <>
            <MenuItem label="Rozměry" onClick={onDimensions} />
            <MenuItem label="Vzhled" onClick={onAppearance} />
          </>
        )}
      </div>
    </div>
  );
}

function MenuItem({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      className="block w-full px-3 py-2 text-left hover:bg-white/10"
      onClick={onClick}
    >
      {label}
    </button>
  );
}
