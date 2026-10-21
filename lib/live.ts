import { eq } from "drizzle-orm";
import {
  BOOTH_GROUP_ID,
  DEFAULT_BOOTH_SHIFT,
  DEFAULT_LAYOUT,
  isExhibit,
  mergeMachinePose,
  type BoothShift,
  type Exhibit,
  type MachinePose,
} from "@/lib/layout";
import type { LiveScenePayload, LiveSceneState } from "@/lib/live-types";
import { getDb } from "@/lib/db/client";
import { liveScene } from "@/lib/db/schema";

const LIVE_ID = "default";

type Listener = (state: LiveSceneState) => void;

type BoothLiveBridge = {
  getLiveState: typeof getLiveState;
  isValidViewToken: typeof isValidViewToken;
  subscribeLive: typeof subscribeLive;
  publicLiveState: typeof publicLiveState;
  putLiveState: typeof putLiveState;
};

declare global {
  // eslint-disable-next-line no-var
  var __liveListeners: Set<Listener> | undefined;
  // eslint-disable-next-line no-var
  var __boothLive: BoothLiveBridge | undefined;
}

function listeners() {
  if (!globalThis.__liveListeners) globalThis.__liveListeners = new Set();
  return globalThis.__liveListeners;
}

function parseItems(raw: string): Exhibit[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || !parsed.every(isExhibit)) return DEFAULT_LAYOUT.map((i) => ({ ...i }));
    const byId = new Map(parsed.map((item) => [item.id, item]));
    return DEFAULT_LAYOUT.map((item) => {
      const saved = byId.get(item.id);
      if (!saved) return { ...item };
      return { ...item, x: saved.x, z: saved.z, rot: saved.rot, w: saved.w, d: saved.d, h: saved.h };
    });
  } catch {
    return DEFAULT_LAYOUT.map((i) => ({ ...i }));
  }
}

function parseMachines(raw: string): Record<string, MachinePose> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return { goupil: mergeMachinePose(), foton: mergeMachinePose(), counter: mergeMachinePose() };
    }
    const out: Record<string, MachinePose> = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== "object") continue;
      out[id] = mergeMachinePose(value as Partial<MachinePose>);
    }
    return out;
  } catch {
    return { goupil: mergeMachinePose(), foton: mergeMachinePose(), counter: mergeMachinePose() };
  }
}

function parseBoothShift(raw: string): BoothShift {
  try {
    const parsed = JSON.parse(raw) as Partial<BoothShift>;
    return {
      x: typeof parsed.x === "number" ? parsed.x : DEFAULT_BOOTH_SHIFT.x,
      z: typeof parsed.z === "number" ? parsed.z : DEFAULT_BOOTH_SHIFT.z,
    };
  } catch {
    return { ...DEFAULT_BOOTH_SHIFT };
  }
}

function rowToState(
  row: typeof liveScene.$inferSelect,
  clientId: string | null = null,
): LiveSceneState {
  return {
    revision: row.revision,
    updatedAt: new Date(row.updatedAt instanceof Date ? row.updatedAt : row.updatedAt).toISOString(),
    clientId,
    items: parseItems(row.itemsJson),
    machines: parseMachines(row.machinesJson),
    boothShift: parseBoothShift(row.boothShiftJson),
    viewToken: row.viewToken,
  };
}

function ensureLiveRow() {
  const db = getDb();
  const existing = db.select().from(liveScene).where(eq(liveScene.id, LIVE_ID)).get();
  if (existing) return existing;

  const now = new Date();
  const row = {
    id: LIVE_ID,
    revision: 0,
    itemsJson: JSON.stringify(DEFAULT_LAYOUT),
    machinesJson: JSON.stringify({
      goupil: mergeMachinePose(),
      foton: mergeMachinePose(),
      counter: mergeMachinePose(),
    }),
    boothShiftJson: JSON.stringify(DEFAULT_BOOTH_SHIFT),
    viewToken: null as string | null,
    updatedAt: now,
  };
  db.insert(liveScene).values(row).run();
  return db.select().from(liveScene).where(eq(liveScene.id, LIVE_ID)).get()!;
}

export function getLiveState(clientId: string | null = null): LiveSceneState {
  return rowToState(ensureLiveRow(), clientId);
}

export function subscribeLive(listener: Listener) {
  listeners().add(listener);
  return () => listeners().delete(listener);
}

function broadcast(state: LiveSceneState) {
  for (const listener of listeners()) {
    try {
      listener(state);
    } catch (error) {
      console.error("live listener", error);
    }
  }
}

type LockMapLike = {
  get: (itemId: string) => { clientId: string } | null;
};

function boothLockMap(): LockMapLike | null {
  return (globalThis as { __boothLockMap?: LockMapLike }).__boothLockMap ?? null;
}

export function putLiveState(payload: LiveScenePayload): LiveSceneState {
  if (!Array.isArray(payload.items) || !payload.items.every(isExhibit)) {
    throw new Error("Neplatná data rozmístění");
  }
  if (!payload.machines || typeof payload.machines !== "object") {
    throw new Error("Neplatná data strojů");
  }
  if (
    !payload.boothShift ||
    typeof payload.boothShift.x !== "number" ||
    typeof payload.boothShift.z !== "number"
  ) {
    throw new Error("Neplatný posun stánku");
  }

  const db = getDb();
  ensureLiveRow();
  const current = db.select().from(liveScene).where(eq(liveScene.id, LIVE_ID)).get()!;
  const now = new Date();
  const revision = current.revision + 1;
  const clientId = typeof payload.clientId === "string" ? payload.clientId : null;
  const replaceAll = payload.replaceAll === true;
  const locks = boothLockMap();

  let nextItems = payload.items;
  let nextMachines = payload.machines;
  let nextBoothShift = payload.boothShift;

  if (!replaceAll && clientId && locks) {
    const baseItems = parseItems(current.itemsJson);
    const baseMachines = parseMachines(current.machinesJson);
    const baseShift = parseBoothShift(current.boothShiftJson);
    const byId = new Map(payload.items.map((item) => [item.id, item]));

    nextItems = baseItems.map((item) => {
      const lock = locks.get(item.id);
      if (lock?.clientId === clientId) {
        return byId.get(item.id) ?? item;
      }
      return item;
    });

    nextMachines = { ...baseMachines };
    for (const [id, pose] of Object.entries(payload.machines)) {
      const lock = locks.get(id);
      if (lock?.clientId === clientId) nextMachines[id] = pose;
    }

    const boothLock = locks.get(BOOTH_GROUP_ID);
    nextBoothShift = boothLock?.clientId === clientId ? payload.boothShift : baseShift;
  }

  db.update(liveScene)
    .set({
      revision,
      itemsJson: JSON.stringify(nextItems),
      machinesJson: JSON.stringify(nextMachines),
      boothShiftJson: JSON.stringify(nextBoothShift),
      updatedAt: now,
    })
    .where(eq(liveScene.id, LIVE_ID))
    .run();

  const state = rowToState(
    db.select().from(liveScene).where(eq(liveScene.id, LIVE_ID)).get()!,
    clientId,
  );
  broadcast(state);
  return state;
}

export function isValidViewToken(token: string | null | undefined) {
  if (!token) return false;
  const row = ensureLiveRow();
  return !!row.viewToken && row.viewToken === token;
}

export function ensureViewToken(): { token: string; state: LiveSceneState } {
  const db = getDb();
  const row = ensureLiveRow();
  if (row.viewToken) {
    return { token: row.viewToken, state: rowToState(row) };
  }
  const token = crypto.randomUUID().replace(/-/g, "");
  db.update(liveScene)
    .set({ viewToken: token, updatedAt: new Date() })
    .where(eq(liveScene.id, LIVE_ID))
    .run();
  const next = db.select().from(liveScene).where(eq(liveScene.id, LIVE_ID)).get()!;
  const state = rowToState(next);
  broadcast(state);
  return { token, state };
}

export function revokeViewToken(): LiveSceneState {
  const db = getDb();
  ensureLiveRow();
  db.update(liveScene)
    .set({ viewToken: null, updatedAt: new Date() })
    .where(eq(liveScene.id, LIVE_ID))
    .run();
  const state = rowToState(db.select().from(liveScene).where(eq(liveScene.id, LIVE_ID)).get()!);
  broadcast(state);
  return state;
}

/** Stav bez viewToken pro klienty (token jen při share). */
export function publicLiveState(state: LiveSceneState, includeToken = false): Omit<LiveSceneState, "viewToken"> & {
  viewToken?: string | null;
  hasShare: boolean;
} {
  const { viewToken, ...rest } = state;
  return {
    ...rest,
    hasShare: !!viewToken,
    ...(includeToken ? { viewToken } : {}),
  };
}

export function registerLiveBridge() {
  globalThis.__boothLive = {
    getLiveState,
    isValidViewToken,
    subscribeLive,
    publicLiveState,
    putLiveState,
  };
}

registerLiveBridge();
