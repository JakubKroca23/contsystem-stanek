"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BOOTH_GROUP_ID,
  DEFAULT_APPEARANCE_ID,
  DEFAULT_BOOTH_SHIFT,
  DEFAULT_LAYOUT,
  DEFAULT_MACHINE,
  STORAGE_KEY,
  STORAGE_KEY_LEGACY,
  isExhibit,
  mergeMachinePose,
  normDeg,
  round2,
  type BoothShift,
  type ContextMenuState,
  type Exhibit,
  type InteractionMode,
  type MachinePose,
} from "@/lib/layout";
import { readViewTokenFromLocation } from "@/lib/share";
import { useLiveScene } from "@/hooks/useLiveScene";
import { CanvasScene, type GizmoMode } from "./scene/CanvasScene";
import { ConfigPanel } from "./ConfigPanel";
import { ShareButton } from "./ShareButton";
import { ObjectContextMenu } from "./ObjectContextMenu";
import { ObjectDimensionsPanel } from "./ObjectDimensionsPanel";
import { ObjectAppearancePanel } from "./ObjectAppearancePanel";

type SavedState = {
  items: Exhibit[];
  boothShift: BoothShift;
};

function mergeItems(saved: Exhibit[]): Exhibit[] {
  const byId = new Map(saved.map((item) => [item.id, item]));
  return DEFAULT_LAYOUT.map((item) => {
    const prev = byId.get(item.id);
    if (!prev) return item;
    return {
      ...item,
      x: prev.x,
      z: prev.z,
      rot: prev.rot,
      w: typeof prev.w === "number" ? prev.w : item.w,
      d: typeof prev.d === "number" ? prev.d : item.d,
      h: typeof prev.h === "number" ? prev.h : item.h,
      appearanceId: prev.appearanceId ?? item.appearanceId ?? DEFAULT_APPEARANCE_ID,
    };
  });
}

function defaultMachines(): Record<string, MachinePose> {
  return {
    goupil: mergeMachinePose(),
    foton: mergeMachinePose(),
    counter: mergeMachinePose(),
  };
}

function loadState(): SavedState {
  if (typeof window === "undefined") {
    return { items: DEFAULT_LAYOUT, boothShift: { ...DEFAULT_BOOTH_SHIFT } };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(STORAGE_KEY_LEGACY);
    if (!raw) return { items: DEFAULT_LAYOUT, boothShift: { ...DEFAULT_BOOTH_SHIFT } };
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.every(isExhibit)) {
      return { items: mergeItems(parsed), boothShift: { ...DEFAULT_BOOTH_SHIFT } };
    }
    if (parsed && typeof parsed === "object") {
      const obj = parsed as Partial<SavedState>;
      const items = Array.isArray(obj.items) && obj.items.every(isExhibit) ? mergeItems(obj.items) : DEFAULT_LAYOUT;
      const sx = obj.boothShift?.x;
      const sz = obj.boothShift?.z;
      const boothShift: BoothShift = {
        x: typeof sx === "number" ? sx : DEFAULT_BOOTH_SHIFT.x,
        z: typeof sz === "number" ? sz : DEFAULT_BOOTH_SHIFT.z,
      };
      return { items, boothShift };
    }
  } catch {
    /* ignore */
  }
  return { items: DEFAULT_LAYOUT, boothShift: { ...DEFAULT_BOOTH_SHIFT } };
}

export default function BoothApp() {
  const viewToken = useMemo(() => readViewTokenFromLocation(), []);
  const readOnly = !!viewToken;

  const initial = useRef(loadState());
  const [items, setItems] = useState<Exhibit[]>(initial.current.items);
  const [boothShift, setBoothShift] = useState<BoothShift>(initial.current.boothShift);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<GizmoMode>("translate");
  const [interactionMode, setInteractionMode] = useState<InteractionMode>("idle");
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [panelOpen, setPanelOpen] = useState(!readOnly);
  const [hovered, setHovered] = useState<string | null>(null);
  const [machines, setMachines] = useState<Record<string, MachinePose>>(defaultMachines);
  const [viewError, setViewError] = useState<string | null>(null);

  const clearInteraction = useCallback(() => {
    setSelected(null);
    setContextMenu(null);
    setInteractionMode("idle");
  }, []);

  const selectOnly = useCallback((id: string | null) => {
    setSelected(id);
    setContextMenu(null);
    setInteractionMode("idle");
  }, []);

  const openContextMenu = useCallback((id: string, clientX: number, clientY: number) => {
    if (readOnly) return;
    setSelected(id);
    setContextMenu({ id, clientX, clientY });
    setInteractionMode("idle");
  }, [readOnly]);

  const updateItem = useCallback((id: string, patch: Partial<Exhibit>) => {
    if (readOnly) return;
    setItems((prev) => prev.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  }, [readOnly]);

  const itemsRef = useRef(items);
  const machinesRef = useRef(machines);
  const boothShiftRef = useRef(boothShift);
  const selectedRef = useRef(selected);

  useEffect(() => {
    itemsRef.current = items;
    machinesRef.current = machines;
    boothShiftRef.current = boothShift;
    selectedRef.current = selected;
  });

  const getSnapshot = useCallback(
    () => ({
      items: itemsRef.current,
      machines: machinesRef.current,
      boothShift: boothShiftRef.current,
    }),
    [],
  );

  const applyRemote = useCallback(
    (payload: { items: Exhibit[]; machines: Record<string, MachinePose>; boothShift: BoothShift }) => {
      setItems(mergeItems(payload.items));
      setBoothShift(payload.boothShift);
      setMachines({
        ...defaultMachines(),
        ...Object.fromEntries(
          Object.entries(payload.machines).map(([id, pose]) => [id, mergeMachinePose(pose)]),
        ),
      });
      setViewError(null);
    },
    [],
  );

  const { schedulePush, pushNow } = useLiveScene({
    enabled: true,
    readOnly,
    viewToken,
    getSnapshot,
    applyRemote,
  });

  useEffect(() => {
    if (readOnly) return;
    const payload: SavedState = { items, boothShift };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [items, boothShift, readOnly]);

  useEffect(() => {
    if (readOnly) return;
    schedulePush();
  }, [items, machines, boothShift, readOnly, schedulePush]);

  useEffect(() => {
    if (!viewToken) return;
    // ověření tokenu — když state endpoint 403
    void (async () => {
      try {
        const { apiUrl } = await import("@/lib/base-path");
        const res = await fetch(apiUrl(`/api/live/state?view=${encodeURIComponent(viewToken)}`));
        if (res.status === 403) setViewError("Tento odkaz ke sdílení už neplatí.");
      } catch {
        /* live hook také řeší */
      }
    })();
  }, [viewToken]);

  const nudge = (dx: number, dz: number, dRot: number) => {
    if (readOnly || !selected) return;
    if (selected === BOOTH_GROUP_ID) {
      setBoothShift((prev) => ({ x: round2(prev.x + dx), z: round2(prev.z + dz) }));
      return;
    }
    setItems((prev) =>
      prev.map((entry) =>
        entry.id === selected
          ? { ...entry, x: round2(entry.x + dx), z: round2(entry.z + dz), rot: normDeg(entry.rot + dRot) }
          : entry,
      ),
    );
  };

  const setPose = (id: string, patch: Partial<MachinePose>) => {
    if (readOnly) return;
    setMachines((prev) => ({ ...prev, [id]: mergeMachinePose({ ...(prev[id] ?? DEFAULT_MACHINE), ...patch }) }));
  };

  useEffect(() => {
    if (readOnly) return;
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const step = event.shiftKey ? 0.25 : 0.05;
      const turn = event.shiftKey ? 15 : 5;
      const id = selectedRef.current;
      if (!id) return;

      if (id === BOOTH_GROUP_ID) {
        const moveBooth = (dx: number, dz: number) => {
          setBoothShift((prev) => ({ x: round2(prev.x + dx), z: round2(prev.z + dz) }));
        };
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          moveBooth(-step, 0);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          moveBooth(step, 0);
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          moveBooth(0, -step);
        } else if (event.key === "ArrowDown") {
          event.preventDefault();
          moveBooth(0, step);
        } else if (event.key === "Escape") {
          clearInteraction();
        } else if (event.key === "g" || event.key === "G") {
          setMode("translate");
          setInteractionMode("move");
          setContextMenu(null);
        } else if (event.key === "h" || event.key === "H") {
          setPanelOpen((open) => !open);
        }
        return;
      }

      const item = itemsRef.current.find((entry) => entry.id === id);
      const move = (dx: number, dz: number, dRot: number) => {
        if (!item) return;
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? { ...entry, x: round2(entry.x + dx), z: round2(entry.z + dz), rot: normDeg(entry.rot + dRot) }
              : entry,
          ),
        );
      };
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        move(-step, 0, 0);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        move(step, 0, 0);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        move(0, -step, 0);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        move(0, step, 0);
      } else if (event.key === "q" || event.key === "Q") {
        move(0, 0, -turn);
      } else if (event.key === "e" || event.key === "E") {
        move(0, 0, turn);
      } else if (event.key === "Escape") {
        clearInteraction();
      } else if (event.key === "g" || event.key === "G") {
        setMode("translate");
        setInteractionMode("move");
        setContextMenu(null);
      } else if (event.key === "r" || event.key === "R") {
        setMode("rotate");
        setInteractionMode("move");
        setContextMenu(null);
      } else if (event.key === "h" || event.key === "H") {
        setPanelOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly, clearInteraction]);

  const resetLayout = () => {
    if (readOnly) return;
    setItems(DEFAULT_LAYOUT);
    setBoothShift({ ...DEFAULT_BOOTH_SHIFT });
    setHidden({});
    setMachines(defaultMachines());
    setSelected("goupil");
    setContextMenu(null);
    setInteractionMode("idle");
    window.setTimeout(() => void pushNow(), 0);
  };

  const boothSelected = selected === BOOTH_GROUP_ID;
  const selectedItem = selected && selected !== BOOTH_GROUP_ID ? items.find((entry) => entry.id === selected) : undefined;

  if (viewError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#c5ccd3] px-4 text-center text-[#1a1d22]">
        <div className="max-w-md rounded-2xl border border-black/10 bg-white/80 p-6 shadow-xl backdrop-blur">
          <div className="text-sm font-semibold tracking-wide text-[#1574d4]">CONTSYSTEM</div>
          <h1 className="mt-2 text-xl font-semibold">Odkaz není platný</h1>
          <p className="mt-2 text-sm text-black/60">{viewError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-screen w-full bg-[#c5ccd3]">
      <div className="absolute inset-0">
        <CanvasScene
          items={items}
          boothShift={boothShift}
          machines={machines}
          hidden={hidden}
          selected={selected}
          hovered={hovered}
          mode={mode}
          readOnly={readOnly}
          interactionMode={interactionMode}
          onSelect={clearInteraction}
          onHover={setHovered}
          onContextMenu={openContextMenu}
          onMode={setMode}
          onNudge={nudge}
          onPose={setPose}
        />
      </div>

      {!readOnly && contextMenu && (
        <ObjectContextMenu
          menu={contextMenu}
          onMove={() => {
            setInteractionMode("move");
            setContextMenu(null);
          }}
          onDimensions={() => {
            setInteractionMode("dimensions");
            setContextMenu(null);
          }}
          onAppearance={() => {
            setInteractionMode("appearance");
            setContextMenu(null);
          }}
          onClose={() => setContextMenu(null)}
        />
      )}

      {!readOnly && interactionMode === "dimensions" && selectedItem && (
        <ObjectDimensionsPanel
          item={selectedItem}
          onChange={(patch) => updateItem(selectedItem.id, patch)}
          onClose={() => setInteractionMode("idle")}
        />
      )}

      {!readOnly && interactionMode === "appearance" && selectedItem && (
        <ObjectAppearancePanel
          item={selectedItem}
          onChange={(appearanceId) => updateItem(selectedItem.id, { appearanceId })}
          onClose={() => setInteractionMode("idle")}
        />
      )}

      {readOnly && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center px-3">
          <div className="rounded-full border border-amber-300/40 bg-[#1a1408]/75 px-3 py-1.5 text-xs font-medium text-amber-100 shadow-lg backdrop-blur-md">
            Pouze prohlížení · úpravy jsou vypnuté
          </div>
        </div>
      )}

      {!readOnly && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-30 flex justify-center px-3">
          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/20 bg-[#12151a]/55 px-1.5 py-1 text-xs text-[#e8eaed] shadow-xl backdrop-blur-md">
            <ConfigPanel
              items={items}
              machines={machines}
              onLoad={({ items: nextItems, machines: nextMachines }) => {
                setItems(nextItems);
                setMachines({
                  ...defaultMachines(),
                  goupil: mergeMachinePose(nextMachines.goupil),
                  foton: mergeMachinePose(nextMachines.foton),
                  counter: mergeMachinePose(nextMachines.counter),
                });
                selectOnly(null);
                window.setTimeout(() => void pushNow(), 0);
              }}
            />
            <ShareButton />
            <button
              type="button"
              data-on={boothSelected}
              className="rounded-full px-3 py-1.5 hover:bg-white/10 data-[on=true]:bg-[#1574d4]/45"
              onClick={() => selectOnly(boothSelected ? null : BOOTH_GROUP_ID)}
            >
              Celá expozice
            </button>
            <button type="button" className="rounded-full px-3 py-1.5 hover:bg-white/10" onClick={resetLayout}>
              Obnovit
            </button>
          </div>
        </div>
      )}

      {panelOpen && !readOnly ? (
        <aside className="absolute inset-x-0 bottom-0 z-20 flex h-auto max-h-[42vh] flex-col overflow-hidden rounded-t-2xl border border-white/20 bg-[#12151a]/45 text-[#e8eaed] shadow-2xl backdrop-blur-md md:inset-x-auto md:bottom-auto md:left-3 md:top-3 md:max-h-[min(92vh,calc(100%-1.5rem))] md:w-[280px] md:rounded-2xl">
          <header className="flex shrink-0 items-start justify-between gap-2 border-b border-white/10 px-3 py-3">
            <div>
              <div className="text-[11px] font-semibold tracking-[0.14em] text-[#7eb6f0]">CONTSYSTEM</div>
              <h1 className="text-base font-semibold leading-tight">Stánek 05 · Hala 4C</h1>
            </div>
            <button type="button" onClick={() => setPanelOpen(false)} className="rounded px-2 py-1 text-xs text-[#d5dbe2] hover:bg-white/10">
              Skrýt
            </button>
          </header>
          <ul className="overflow-y-auto px-2 py-2">
            <li>
              <button
                type="button"
                onClick={() => selectOnly(BOOTH_GROUP_ID)}
                data-on={boothSelected}
                className="mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/10 data-[on=true]:bg-[#1574d4]/35"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-medium">Celá expozice</span>
                <span className="shrink-0 text-[10px] text-white/45">skupina</span>
              </button>
            </li>
            {items.map((item) => {
              const active = item.id === selected;
              const isHovered = item.id === hovered;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => selectOnly(item.id)}
                    onPointerEnter={() => setHovered(item.id)}
                    onPointerLeave={() => setHovered(null)}
                    data-on={active}
                    data-hover={isHovered && !active}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/10 data-[on=true]:bg-[#1574d4]/35 data-[hover=true]:bg-[#ffcc00]/20"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm">{item.name}</span>
                    <span
                      role="checkbox"
                      aria-checked={!hidden[item.id]}
                      onClick={(event) => {
                        event.stopPropagation();
                        setHidden((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
                      }}
                      className="shrink-0 text-[11px] text-[#c5ccd3] hover:text-white"
                    >
                      {hidden[item.id] ? "zobrazit" : "skrýt"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      ) : !readOnly ? (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="absolute left-3 top-3 z-20 rounded-full border border-white/20 bg-[#12151a]/45 px-3 py-1.5 text-sm text-white shadow-lg backdrop-blur-md hover:bg-[#12151a]/60"
        >
          Seznam
        </button>
      ) : null}

      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3">
        <div className="max-w-[min(92vw,560px)] rounded-xl border border-white/15 bg-[#12151a]/50 px-3 py-2 text-center text-[11px] leading-relaxed text-white/75 shadow-lg backdrop-blur-md">
          {readOnly ? (
            <>Scéna se aktualizuje živě · úpravy jsou vypnuté</>
          ) : boothSelected && interactionMode === "move" ? (
            <>
              <span className="text-white/90">Celá expozice</span> — táhni plochou / šipkami posuneš celý stánek ·{" "}
              <span className="text-white/90">Esc</span> = zrušit
            </>
          ) : interactionMode === "move" ? (
            <>
              <span className="text-white/90">Táhni</span> objektem = posun ·{" "}
              <span className="text-white/90">oblouky</span> = otočení ·{" "}
              <span className="text-white/90">šipky / Q E</span> = jemný pohyb ·{" "}
              <span className="text-white/90">Esc</span> = zrušit
            </>
          ) : (
            <>
              <span className="text-white/90">Pravý klik</span> = menu (přesunout / rozměry / vzhled) ·{" "}
              <span className="text-white/90">levé</span> = posun kamery ·{" "}
              <span className="text-white/90">kolečko</span> = otáčení · scroll = zoom ·{" "}
              <span className="text-white/90">Esc</span> = zrušit
            </>
          )}
        </div>
      </div>
    </div>
  );
}
