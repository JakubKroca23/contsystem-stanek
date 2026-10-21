import type { BoothShift, Exhibit, MachinePose } from "@/lib/layout";

export type LiveSceneState = {
  revision: number;
  updatedAt: string;
  clientId: string | null;
  items: Exhibit[];
  machines: Record<string, MachinePose>;
  boothShift: BoothShift;
  viewToken: string | null;
};

export type LiveScenePayload = {
  items: Exhibit[];
  machines: Record<string, MachinePose>;
  boothShift: BoothShift;
  clientId?: string;
  /** Celý snapshot (reset) — jinak se mergují jen položky zamčené clientId. */
  replaceAll?: boolean;
};

export type LiveLock = { clientId: string; lockedAt: number };

export type WsClientMessage =
  | { type: "hello"; clientId: string; viewToken?: string }
  | { type: "lock"; itemId: string }
  | { type: "unlock"; itemId: string }
  | { type: "pose"; itemId: string; x: number; z: number; rot?: number; machine?: unknown }
  | { type: "ping" };

export type WsServerMessage =
  | {
      type: "hello";
      revision: number;
      items: Exhibit[];
      machines: Record<string, MachinePose>;
      boothShift: BoothShift;
      locks: Record<string, LiveLock>;
      serverTime: number;
    }
  | { type: "locks"; locks: Record<string, LiveLock> }
  | { type: "pose"; clientId: string; itemId: string; x: number; z: number; rot?: number; machine?: unknown; t: number }
  | {
      type: "state";
      revision: number;
      items: Exhibit[];
      machines: Record<string, MachinePose>;
      boothShift: BoothShift;
      clientId: string | null;
    }
  | { type: "error"; code: string; message: string; itemId?: string }
  | { type: "pong" };
