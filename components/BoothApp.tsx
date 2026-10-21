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
  type DimensionsMode,
  type Exhibit,
  type InteractionMode,
  type MachinePose,
} from "@/lib/layout";
import { readViewTokenFromLocation } from "@/lib/share";
import { useLiveScene } from "@/hooks/useLiveScene";
import { CanvasScene, type GizmoMode } from "./scene/CanvasScene";
import type { RemotePoseTarget } from "./scene/RemotePoseLerp";
import {
  advanceHelpTour,
  nextHelpTourStep,
  type HelpTourAdvance,
  type HelpTourStepId,
} from "@/lib/help-tour";
import { ConfigPanel } from "./ConfigPanel";
import { HelpTour } from "./HelpTour";
import { ShareButton } from "./ShareButton";
import { ObjectContextMenu } from "./ObjectContextMenu";

const LOCK_DENIED_MESSAGE = "Upravuje někdo jiný";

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
      figurePose: prev.figurePose ?? item.figurePose,
      figureOutfit: prev.figureOutfit ?? item.figureOutfit,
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

  const [initial] = useState(loadState);
  const [items, setItems] = useState<Exhibit[]>(initial.items);
  const [boothShift, setBoothShift] = useState<BoothShift>(initial.boothShift);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<GizmoMode>("translate");
  const [interactionMode, setInteractionMode] = useState<InteractionMode>("idle");
  const [dimensionsMode, setDimensionsMode] = useState<DimensionsMode>("auto");
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [panelOpen, setPanelOpen] = useState(!readOnly);
  const [hovered, setHovered] = useState<string | null>(null);
  const [machines, setMachines] = useState<Record<string, MachinePose>>(defaultMachines);
  const [viewError, setViewError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [helpTourStep, setHelpTourStep] = useState<HelpTourStepId | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const helpTourStepRef = useRef<HelpTourStepId | null>(null);

  const itemsRef = useRef(items);
  const machinesRef = useRef(machines);
  const boothShiftRef = useRef(boothShift);
  const selectedRef = useRef(selected);

  useEffect(() => {
    itemsRef.current = items;
    machinesRef.current = machines;
    boothShiftRef.current = boothShift;
    selectedRef.current = selected;
    helpTourStepRef.current = helpTourStep;
  });

  const notifyHelpTour = useCallback((event: HelpTourAdvance) => {
    setHelpTourStep((current) => advanceHelpTour(current, event));
  }, []);

  const getSnapshot = useCallback(
    () => ({
      items: itemsRef.current,
      machines: machinesRef.current,
      boothShift: boothShiftRef.current,
    }),
    [],
  );

  const remoteTargets = useRef<Record<string, RemotePoseTarget>>({});

  const applyRemote = useCallback(
    (payload: { items: Exhibit[]; machines: Record<string, MachinePose>; boothShift: BoothShift }) => {
      const merged = mergeItems(payload.items);
      remoteTargets.current = {};
      for (const item of merged) {
        remoteTargets.current[item.id] = { x: item.x, z: item.z, rot: item.rot };
      }
      setItems(merged);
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

  const applyRemotePose = useCallback((pose: { itemId: string; x: number; z: number; rot?: number; machine?: unknown }) => {
    if (selectedRef.current === pose.itemId) return;
    const prev = remoteTargets.current[pose.itemId];
    remoteTargets.current[pose.itemId] = {
      x: pose.x,
      z: pose.z,
      rot: typeof pose.rot === "number" ? pose.rot : (prev?.rot ?? 0),
    };
    if (pose.machine && typeof pose.machine === "object") {
      setMachines((prevMachines) => ({
        ...prevMachines,
        [pose.itemId]: mergeMachinePose(pose.machine as Partial<MachinePose>),
      }));
    }
  }, []);

  const handleLockDenied = useCallback((itemId: string | undefined, message: string) => {
    setStatusError(message || LOCK_DENIED_MESSAGE);
    if (itemId && selectedRef.current === itemId) {
      setSelected(null);
      setContextMenu(null);
      setInteractionMode("idle");
    }
  }, []);

  const {
    scheduleCommit,
    pushNow,
    requestLock,
    releaseLock,
    sendPose,
    locks,
    clientId,
  } = useLiveScene({
    enabled: true,
    readOnly,
    viewToken,
    getSnapshot,
    applyRemote,
    onPose: applyRemotePose,
    onLockDenied: handleLockDenied,
  });

  const updateItem = useCallback(
    (id: string, patch: Partial<Exhibit>) => {
      if (readOnly) return;
      setItems((prev) => {
        const next = prev.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
        itemsRef.current = next;
        return next;
      });
      scheduleCommit();
    },
    [readOnly, scheduleCommit],
  );

  const lockedByOther = useCallback(
    (id: string) => Boolean(locks[id] && locks[id].clientId !== clientId),
    [clientId, locks],
  );

  const foreignLocks = useMemo(() => {
    const foreign: Record<string, true> = {};
    for (const [id, lock] of Object.entries(locks)) {
      if (lock.clientId !== clientId) foreign[id] = true;
    }
    return foreign;
  }, [clientId, locks]);

  const selectItem = useCallback(
    async (id: string | null) => {
      if (readOnly) return false;
      if (id && lockedByOther(id)) {
        setStatusError(LOCK_DENIED_MESSAGE);
        return false;
      }

      const previous = selectedRef.current;
      if (previous && previous !== id) releaseLock(previous);
      if (id) {
        const ok = await requestLock(id);
        if (!ok) {
          setStatusError(LOCK_DENIED_MESSAGE);
          return false;
        }
      }

      setStatusError(null);
      setSelected(id);
      return true;
    },
    [lockedByOther, readOnly, releaseLock, requestLock],
  );

  const clearInteraction = useCallback(() => {
    void selectItem(null);
    setContextMenu(null);
    setInteractionMode("idle");
  }, [selectItem]);

  const selectForMove = useCallback(
    async (id: string | null) => {
      const ok = await selectItem(id);
      if (!ok) return false;
      setContextMenu(null);
      setInteractionMode(id ? "move" : "idle");
      if (id) notifyHelpTour("selected");
      return true;
    },
    [notifyHelpTour, selectItem],
  );

  const openContextMenu = useCallback(
    (id: string, clientX: number, clientY: number) => {
      if (readOnly || id === BOOTH_GROUP_ID) return;
      void (async () => {
        const ok = await selectItem(id);
        if (!ok) return;
        setInteractionMode("move");
        setContextMenu({ id, clientX, clientY });
      })();
    },
    [readOnly, selectItem],
  );

  const showLockDenied = useCallback(() => {
    setStatusError(LOCK_DENIED_MESSAGE);
  }, []);

  useEffect(() => {
    if (!statusError) return;
    const timer = window.setTimeout(() => setStatusError(null), 2000);
    return () => window.clearTimeout(timer);
  }, [statusError]);

  useEffect(
    () => () => {
      const id = selectedRef.current;
      if (id) releaseLock(id);
    },
    [releaseLock],
  );

  useEffect(() => {
    if (readOnly) return;
    const payload: SavedState = { items, boothShift };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [items, boothShift, readOnly]);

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

  const nudgeRaf = useRef<number | null>(null);
  const nudge = useCallback((dx: number, dz: number, dRot: number) => {
    if (readOnly || !selected) return;
    if (selected === BOOTH_GROUP_ID) {
      const next = { x: round2(boothShiftRef.current.x + dx), z: round2(boothShiftRef.current.z + dz) };
      boothShiftRef.current = next;
      setBoothShift(next);
      scheduleCommit();
      if (dx !== 0 || dz !== 0 || dRot !== 0) notifyHelpTour("moved");
      return;
    }
    if (lockedByOther(selected)) {
      setStatusError(LOCK_DENIED_MESSAGE);
      return;
    }
    const item = itemsRef.current.find((entry) => entry.id === selected);
    if (!item) return;
    const next = { ...item, x: round2(item.x + dx), z: round2(item.z + dz), rot: normDeg(item.rot + dRot) };
    const nextItems = itemsRef.current.map((entry) => (entry.id === selected ? next : entry));
    itemsRef.current = nextItems;
    delete remoteTargets.current[selected];
    // Live: jen cíl po zastavení + commit (ne stream FPS). Lokálně max 1× / frame.
    sendPose({ itemId: selected, x: next.x, z: next.z, rot: next.rot, machine: machinesRef.current[selected] });
    scheduleCommit();
    if (dx !== 0 || dz !== 0 || dRot !== 0) notifyHelpTour("moved");
    if (nudgeRaf.current != null) return;
    nudgeRaf.current = window.requestAnimationFrame(() => {
      nudgeRaf.current = null;
      setItems(itemsRef.current);
    });
  }, [lockedByOther, notifyHelpTour, readOnly, scheduleCommit, selected, sendPose]);

  const setPose = useCallback((id: string, patch: Partial<MachinePose>) => {
    if (readOnly) return;
    if (lockedByOther(id)) {
      setStatusError(LOCK_DENIED_MESSAGE);
      return;
    }
    const nextMachine = mergeMachinePose({ ...(machinesRef.current[id] ?? DEFAULT_MACHINE), ...patch });
    const nextMachines = { ...machinesRef.current, [id]: nextMachine };
    machinesRef.current = nextMachines;
    setMachines(nextMachines);
    const item = itemsRef.current.find((entry) => entry.id === id);
    if (item) sendPose({ itemId: id, x: item.x, z: item.z, rot: item.rot, machine: nextMachine });
    scheduleCommit();
  }, [lockedByOther, readOnly, scheduleCommit, sendPose]);

  useEffect(() => {
    if (helpTourStep === "save") setConfigOpen(true);
  }, [helpTourStep]);

  useEffect(() => {
    if (readOnly) return;
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (event.key === "Escape" && helpTourStepRef.current) {
        event.preventDefault();
        setHelpTourStep(null);
        return;
      }

      const step = event.shiftKey ? 0.25 : 0.05;
      const turn = event.shiftKey ? 15 : 5;
      const id = selectedRef.current;
      if (!id) return;

      if (id === BOOTH_GROUP_ID) {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          nudge(-step, 0, 0);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          nudge(step, 0, 0);
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          nudge(0, -step, 0);
        } else if (event.key === "ArrowDown") {
          event.preventDefault();
          nudge(0, step, 0);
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

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        nudge(-step, 0, 0);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        nudge(step, 0, 0);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        nudge(0, -step, 0);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        nudge(0, step, 0);
      } else if (event.key === "q" || event.key === "Q") {
        nudge(0, 0, -turn);
      } else if (event.key === "e" || event.key === "E") {
        nudge(0, 0, turn);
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
  }, [readOnly, clearInteraction, nudge]);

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
          dimensionsMode={dimensionsMode}
          onSelect={clearInteraction}
          onSelectObject={selectForMove}
          onSelectLocked={showLockDenied}
          onHover={setHovered}
          onContextMenu={openContextMenu}
          onMode={setMode}
          onNudge={nudge}
          foreignLocks={foreignLocks}
          remoteTargets={remoteTargets}
        />
      </div>

      {!readOnly && contextMenu && contextMenu.id !== BOOTH_GROUP_ID && (() => {
        const menuItem = items.find((entry) => entry.id === contextMenu.id);
        if (!menuItem) return null;
        return (
          <ObjectContextMenu
            menu={contextMenu}
            item={menuItem}
            pose={machines[menuItem.id] ?? DEFAULT_MACHINE}
            onPose={setPose}
            onDimensions={(patch) => updateItem(menuItem.id, patch)}
            onAppearance={(appearanceId) => updateItem(menuItem.id, { appearanceId })}
            onItemPatch={(patch) => updateItem(menuItem.id, patch)}
            onClose={() => setContextMenu(null)}
          />
        );
      })()}

      {readOnly && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center px-3">
          <div className="rounded-full border border-amber-300/40 bg-[#1a1408]/75 px-3 py-1.5 text-xs font-medium text-amber-100 shadow-lg backdrop-blur-md">
            Pouze prohlížení · úpravy jsou vypnuté
          </div>
        </div>
      )}

      {!readOnly && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-30 flex justify-center px-2 sm:px-3">
          <div className="pointer-events-auto flex max-w-[100vw] flex-wrap items-center justify-center gap-1 rounded-2xl border border-white/20 bg-[#12151a]/70 px-1.5 py-1.5 text-sm text-[#e8eaed] shadow-xl backdrop-blur-md md:max-w-none md:flex-nowrap md:rounded-full md:py-1 md:text-xs">
            <ConfigPanel
              items={items}
              machines={machines}
              open={configOpen}
              onOpenChange={setConfigOpen}
              tourHighlight={helpTourStep === "save"}
              onSaved={() => notifyHelpTour("saved")}
              onLoad={({ items: nextItems, machines: nextMachines }) => {
                setItems(nextItems);
                setMachines({
                  ...defaultMachines(),
                  goupil: mergeMachinePose(nextMachines.goupil),
                  foton: mergeMachinePose(nextMachines.foton),
                  counter: mergeMachinePose(nextMachines.counter),
                });
                selectForMove(null);
                window.setTimeout(() => void pushNow({ replaceAll: true }), 0);
              }}
            />
            <ShareButton />
            <button
              type="button"
              data-on={!!helpTourStep}
              title="Nápověda k ovládání"
              className="min-h-11 rounded-full px-3.5 py-2.5 hover:bg-white/10 data-[on=true]:bg-[#1574d4]/45 md:min-h-0 md:px-3 md:py-1.5"
              onClick={() => setHelpTourStep((prev) => (prev ? null : "view"))}
            >
              Nápověda
            </button>
            <button
              type="button"
              data-on={boothSelected}
              className="min-h-11 rounded-full px-3.5 py-2.5 hover:bg-white/10 data-[on=true]:bg-[#1574d4]/45 md:min-h-0 md:px-3 md:py-1.5"
              onClick={() => selectForMove(boothSelected ? null : BOOTH_GROUP_ID)}
            >
              Celá expozice
            </button>
            <span className="mx-0.5 hidden h-4 w-px bg-white/20 sm:inline-block" aria-hidden />
            <button
              type="button"
              data-on={dimensionsMode === "all"}
              className="min-h-11 rounded-full px-3.5 py-2.5 hover:bg-white/10 data-[on=true]:bg-[#1574d4]/45 md:min-h-0 md:px-3 md:py-1.5"
              onClick={() => setDimensionsMode("all")}
              title="Zobrazit kóty všech objektů"
            >
              Kóty vše
            </button>
            <button
              type="button"
              data-on={dimensionsMode === "off"}
              className="min-h-11 rounded-full px-3.5 py-2.5 hover:bg-white/10 data-[on=true]:bg-[#1574d4]/45 md:min-h-0 md:px-3 md:py-1.5"
              onClick={() => setDimensionsMode((m) => (m === "off" ? "auto" : "off"))}
              title={dimensionsMode === "off" ? "Zapnout kóty (auto při výběru)" : "Skrýt všechny kóty"}
            >
              {dimensionsMode === "off" ? "Kóty auto" : "Skrýt kóty"}
            </button>
          </div>
        </div>
      )}

      {selectedItem && !readOnly && !contextMenu ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 z-30 flex justify-center px-3 md:hidden">
          <button
            type="button"
            className="pointer-events-auto min-h-12 rounded-full border border-white/25 bg-[#1574d4]/90 px-5 py-3 text-sm font-semibold text-white shadow-xl backdrop-blur-md"
            onClick={() => {
              const cx = typeof window !== "undefined" ? window.innerWidth / 2 : 0;
              const cy = typeof window !== "undefined" ? window.innerHeight - 80 : 0;
              openContextMenu(selectedItem.id, cx, cy);
            }}
          >
            Upravit · {selectedItem.name}
          </button>
        </div>
      ) : null}

      {panelOpen && !readOnly ? (
        <aside className="absolute inset-x-0 bottom-0 z-20 flex h-auto max-h-[46vh] flex-col overflow-hidden rounded-t-2xl border border-white/20 bg-[#12151a]/75 text-[#e8eaed] shadow-2xl backdrop-blur-md md:inset-x-auto md:bottom-auto md:left-3 md:top-3 md:max-h-[min(92vh,calc(100%-1.5rem))] md:w-[280px] md:rounded-2xl md:bg-[#12151a]/45">
          <header className="flex shrink-0 items-start justify-between gap-2 border-b border-white/10 px-3 py-3">
            <div>
              <div className="text-[11px] font-semibold tracking-[0.14em] text-[#7eb6f0]">CONTSYSTEM</div>
              <h1 className="text-base font-semibold leading-tight">Stánek 05 · Hala 4C</h1>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="min-h-11 rounded-lg px-3 py-2 text-sm text-[#d5dbe2] hover:bg-white/10 md:min-h-0 md:px-2 md:py-1 md:text-xs"
            >
              Skrýt
            </button>
          </header>
          <ul className="overflow-y-auto overscroll-contain px-2 py-2">
            <li>
              <button
                type="button"
                onClick={() => selectForMove(BOOTH_GROUP_ID)}
                data-on={boothSelected}
                className="mb-1 flex min-h-12 w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left hover:bg-white/10 data-[on=true]:bg-[#1574d4]/35 md:min-h-0 md:px-2 md:py-1.5"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-medium">Celá expozice</span>
                <span className="shrink-0 text-[10px] text-white/45">skupina</span>
              </button>
            </li>
            {items.map((item) => {
              const active = item.id === selected;
              const isHovered = item.id === hovered;
              const isForeignLocked = !!foreignLocks[item.id];
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => selectForMove(item.id)}
                    onPointerEnter={() => setHovered(item.id)}
                    onPointerLeave={() => setHovered(null)}
                    title={isForeignLocked ? LOCK_DENIED_MESSAGE : undefined}
                    data-on={active}
                    data-hover={isHovered && !active}
                    data-locked={isForeignLocked}
                    className="flex min-h-12 w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left hover:bg-white/10 data-[locked=true]:bg-orange-500/20 data-[locked=true]:text-orange-100 data-[on=true]:bg-[#1574d4]/35 data-[hover=true]:bg-[#ffcc00]/20 md:min-h-0 md:px-2 md:py-1.5"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm">{item.name}</span>
                    {isForeignLocked && <span className="shrink-0 text-[10px] text-orange-200">zamčeno</span>}
                    <span
                      role="checkbox"
                      aria-checked={!hidden[item.id]}
                      onClick={(event) => {
                        event.stopPropagation();
                        setHidden((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
                      }}
                      className="min-h-10 shrink-0 rounded px-2 py-2 text-[12px] text-[#c5ccd3] hover:text-white md:min-h-0 md:px-0 md:py-0 md:text-[11px]"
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
          className="absolute left-3 top-[4.75rem] z-20 min-h-11 rounded-full border border-white/20 bg-[#12151a]/55 px-4 py-2.5 text-sm text-white shadow-lg backdrop-blur-md hover:bg-[#12151a]/70 md:left-3 md:top-3 md:min-h-0 md:px-3 md:py-1.5"
        >
          Seznam
        </button>
      ) : null}

      {helpTourStep && !readOnly ? (
        <HelpTour
          stepId={helpTourStep}
          onNext={() => {
            if (helpTourStep === "view") notifyHelpTour("next");
            else {
              const next = nextHelpTourStep(helpTourStep);
              if (next) setHelpTourStep(next);
            }
          }}
          onSkip={() => {
            const next = nextHelpTourStep(helpTourStep);
            setHelpTourStep(next ?? "done");
          }}
          onClose={() => setHelpTourStep(null)}
        />
      ) : null}

      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-[min(92vw,560px)] rounded-xl border border-white/15 bg-[#12151a]/55 px-3 py-2 text-center text-[11px] leading-relaxed text-white/75 shadow-lg backdrop-blur-md data-[error=true]:border-orange-300/50 data-[error=true]:bg-orange-950/70" data-error={!!statusError}>
          {statusError ? (
            <span className="font-semibold text-orange-100">{statusError}</span>
          ) : readOnly ? (
            <>Scéna se aktualizuje živě · úpravy jsou vypnuté</>
          ) : boothSelected && interactionMode === "move" ? (
            <>
              <span className="md:hidden">
                <span className="text-white/90">Celá expozice</span> — táhni plochou stánku · Esc = zrušit
              </span>
              <span className="hidden md:inline">
                <span className="text-white/90">Celá expozice</span> — táhni plochou / šipkami posuneš celý stánek ·{" "}
                <span className="text-white/90">Esc</span> = zrušit
              </span>
            </>
          ) : interactionMode === "move" ? (
            <>
              <span className="md:hidden">
                <span className="text-white/90">Táhni</span> šipkami = posun ·{" "}
                <span className="text-white/90">Upravit</span> / dlouhý stisk = menu
              </span>
              <span className="hidden md:inline">
                <span className="text-white/90">Táhni</span> = posun ·{" "}
                <span className="text-white/90">oblouky</span> = otočení ·{" "}
                <span className="text-white/90">pravý</span> = menu ·{" "}
                <span className="text-white/90">Esc</span> = zrušit
              </span>
            </>
          ) : (
            <>
              <span className="md:hidden">
                <span className="text-white/90">1 prst</span> = otáčení ·{" "}
                <span className="text-white/90">2 prsty</span> = posun ·{" "}
                <span className="text-white/90">štípnutí</span> = zoom
              </span>
              <span className="hidden md:inline">
                <span className="text-white/90">Levé</span> = posun pohledu ·{" "}
                <span className="text-white/90">kolečko</span> = zoom ·{" "}
                <span className="text-white/90">prostřední</span> = otáčení ·{" "}
                <span className="text-white/90">pravý</span> = menu
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
