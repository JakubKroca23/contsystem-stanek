"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/base-path";
import { BOOTH_GROUP_ID, type BoothShift, type Exhibit, type MachinePose } from "@/lib/layout";
import type { LiveLock, WsClientMessage, WsServerMessage } from "@/lib/live-types";

type ApplyState = (payload: {
  items: Exhibit[];
  machines: Record<string, MachinePose>;
  boothShift: BoothShift;
}) => void;

type Snapshot = {
  items: Exhibit[];
  machines: Record<string, MachinePose>;
  boothShift: BoothShift;
};

export type LivePose = {
  itemId: string;
  x: number;
  z: number;
  rot?: number;
  machine?: unknown;
};

export type UseLiveRoomOptions = {
  enabled: boolean;
  readOnly: boolean;
  viewToken: string | null;
  getSnapshot: () => Snapshot;
  applyRemote: ApplyState;
  onLocks?: (locks: Record<string, LiveLock>) => void;
  onPose?: (pose: Extract<WsServerMessage, { type: "pose" }>) => void;
  onLockDenied?: (itemId: string | undefined, message: string) => void;
};

type PendingLock = {
  itemId: string;
  resolve: (ok: boolean) => void;
};

const RECONNECT_MIN_MS = 500;
const RECONNECT_MAX_MS = 5000;
const POSE_THROTTLE_MS = 33;
const COMMIT_DEBOUNCE_MS = 280;
const HEARTBEAT_MS = 5000;

function createClientId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `c-${Math.random().toString(36).slice(2)}`;
}

function socketUrl() {
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  return `${protocol}://${location.host}${apiUrl("/api/live/ws")}`;
}

export function useLiveRoom({
  enabled,
  readOnly,
  viewToken,
  getSnapshot,
  applyRemote,
  onLocks,
  onPose,
  onLockDenied,
}: UseLiveRoomOptions) {
  const clientId = useRef(createClientId());
  const [locks, setLocks] = useState<Record<string, LiveLock>>({});
  const [statusError, setStatusError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const ready = useRef(false);
  const applyingRemote = useRef(false);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const poseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPoseSentAt = useRef(0);
  const pendingPose = useRef<LivePose | null>(null);
  const pendingLocks = useRef<PendingLock[]>([]);
  const lastLocks = useRef<Record<string, LiveLock>>({});
  const reconnectDelay = useRef(RECONNECT_MIN_MS);
  const optionsRef = useRef({ getSnapshot, applyRemote, onLocks, onPose, onLockDenied });

  useEffect(() => {
    optionsRef.current = { getSnapshot, applyRemote, onLocks, onPose, onLockDenied };
  }, [getSnapshot, applyRemote, onLocks, onPose, onLockDenied]);

  const send = useCallback((message: WsClientMessage) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(message));
    return true;
  }, []);

  const applyState = useCallback((message: Extract<WsServerMessage, { type: "hello" | "state" }>) => {
    if (message.type === "state" && message.clientId === clientId.current) return;
    // Hello vždy plný snapshot; state z cizího commitu nesmí přepsat naše zamčené položky.
    const mine = lastLocks.current;
    let items = message.items;
    let machines = message.machines;
    let boothShift = message.boothShift;
    if (message.type === "state") {
      const snap = optionsRef.current.getSnapshot();
      items = message.items.map((item) =>
        mine[item.id]?.clientId === clientId.current
          ? (snap.items.find((local) => local.id === item.id) ?? item)
          : item,
      );
      machines = { ...message.machines };
      for (const [id, lock] of Object.entries(mine)) {
        if (lock.clientId === clientId.current && snap.machines[id]) {
          machines[id] = snap.machines[id];
        }
      }
      if (mine[BOOTH_GROUP_ID]?.clientId === clientId.current) {
        boothShift = snap.boothShift;
      }
    }
    applyingRemote.current = true;
    optionsRef.current.applyRemote({ items, machines, boothShift });
    queueMicrotask(() => {
      applyingRemote.current = false;
    });
  }, []);

  const resolvePendingLocks = useCallback((nextLocks: Record<string, LiveLock>) => {
    const remaining: PendingLock[] = [];
    for (const pending of pendingLocks.current) {
      if (nextLocks[pending.itemId]?.clientId === clientId.current) {
        pending.resolve(true);
      } else {
        remaining.push(pending);
      }
    }
    pendingLocks.current = remaining;
  }, []);

  const publishLocks = useCallback(
    (nextLocks: Record<string, LiveLock>) => {
      const previous = lastLocks.current;
      lastLocks.current = nextLocks;
      setLocks(nextLocks);
      optionsRef.current.onLocks?.(nextLocks);
      resolvePendingLocks(nextLocks);

      for (const [itemId, lock] of Object.entries(previous)) {
        const next = nextLocks[itemId];
        if (lock.clientId === clientId.current && (!next || next.clientId !== clientId.current)) {
          optionsRef.current.onLockDenied?.(itemId, "Zámek už není aktivní.");
        }
      }
    },
    [resolvePendingLocks],
  );

  const pushNow = useCallback(async (opts?: { replaceAll?: boolean }) => {
    if (readOnly || !ready.current) return;
    const snap = optionsRef.current.getSnapshot();
    try {
      await fetch(apiUrl("/api/live"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: clientId.current,
          items: snap.items,
          machines: snap.machines,
          boothShift: snap.boothShift,
          replaceAll: opts?.replaceAll === true,
        }),
      });
      setStatusError(null);
    } catch (error) {
      console.error("live push", error);
      setStatusError("Uložení live scény selhalo.");
    }
  }, [readOnly]);

  const scheduleCommit = useCallback(() => {
    if (readOnly || applyingRemote.current || !ready.current) return;
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => {
      pushTimer.current = null;
      void pushNow();
    }, COMMIT_DEBOUNCE_MS);
  }, [pushNow, readOnly]);

  const flushPose = useCallback(() => {
    const pose = pendingPose.current;
    if (!pose || readOnly) return;
    pendingPose.current = null;
    lastPoseSentAt.current = Date.now();
    send({ type: "pose", ...pose });
  }, [readOnly, send]);

  const sendPose = useCallback(
    (pose: LivePose) => {
      if (readOnly) return;
      pendingPose.current = pose;
      const elapsed = Date.now() - lastPoseSentAt.current;
      if (elapsed >= POSE_THROTTLE_MS) {
        if (poseTimer.current) {
          clearTimeout(poseTimer.current);
          poseTimer.current = null;
        }
        flushPose();
        return;
      }
      if (!poseTimer.current) {
        poseTimer.current = setTimeout(() => {
          poseTimer.current = null;
          flushPose();
        }, POSE_THROTTLE_MS - elapsed);
      }
    },
    [flushPose, readOnly],
  );

  const requestLock = useCallback(
    (itemId: string) => {
      if (readOnly) return Promise.resolve(false);
      if (lastLocks.current[itemId]?.clientId === clientId.current) return Promise.resolve(true);
      return new Promise<boolean>((resolve) => {
        pendingLocks.current.push({ itemId, resolve });
        if (!send({ type: "lock", itemId })) {
          pendingLocks.current = pendingLocks.current.filter((pending) => pending.resolve !== resolve);
          resolve(false);
        }
      });
    },
    [readOnly, send],
  );

  const releaseLock = useCallback(
    (itemId: string) => {
      if (readOnly) return;
      void send({ type: "unlock", itemId });
    },
    [readOnly, send],
  );

  useEffect(() => {
    if (!enabled) return;

    let stopped = false;

    const clearTimers = () => {
      if (pingTimer.current) clearInterval(pingTimer.current);
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      pingTimer.current = null;
      reconnectTimer.current = null;
    };

    const connect = () => {
      if (stopped) return;
      const ws = new WebSocket(socketUrl());
      wsRef.current = ws;
      ready.current = false;

      ws.addEventListener("open", () => {
        reconnectDelay.current = RECONNECT_MIN_MS;
        setStatusError(null);
        send({ type: "hello", clientId: clientId.current, viewToken: viewToken ?? undefined });
        pingTimer.current = setInterval(() => {
          void send({ type: "ping" });
        }, HEARTBEAT_MS);
      });

      ws.addEventListener("message", (event) => {
        let message: WsServerMessage;
        try {
          message = JSON.parse(String(event.data)) as WsServerMessage;
        } catch {
          return;
        }

        switch (message.type) {
          case "hello":
            applyState(message);
            publishLocks(message.locks);
            ready.current = true;
            break;
          case "state":
            applyState(message);
            break;
          case "locks":
            publishLocks(message.locks);
            break;
          case "pose":
            optionsRef.current.onPose?.(message);
            break;
          case "error":
            setStatusError(message.message);
            if (message.code === "lock_denied") {
              pendingLocks.current = pendingLocks.current.filter((pending) => {
                if (!message.itemId || pending.itemId === message.itemId) {
                  pending.resolve(false);
                  return false;
                }
                return true;
              });
              optionsRef.current.onLockDenied?.(message.itemId, message.message);
            }
            break;
          case "pong":
            break;
          default:
            break;
        }
      });

      ws.addEventListener("close", () => {
        if (wsRef.current === ws) wsRef.current = null;
        ready.current = false;
        if (pingTimer.current) clearInterval(pingTimer.current);
        pingTimer.current = null;
        if (stopped) return;
        setStatusError("Připojení k live scéně bylo přerušeno.");
        const delay = reconnectDelay.current;
        reconnectDelay.current = Math.min(reconnectDelay.current * 2, RECONNECT_MAX_MS);
        reconnectTimer.current = setTimeout(connect, delay);
      });

      ws.addEventListener("error", () => {
        setStatusError("Připojení k live scéně selhalo.");
      });
    };

    connect();

    return () => {
      stopped = true;
      ready.current = false;
      clearTimers();
      wsRef.current?.close();
      wsRef.current = null;
      pendingLocks.current.forEach((pending) => pending.resolve(false));
      pendingLocks.current = [];
      if (pushTimer.current) clearTimeout(pushTimer.current);
      if (poseTimer.current) clearTimeout(poseTimer.current);
      pushTimer.current = null;
      poseTimer.current = null;
    };
  }, [applyState, enabled, publishLocks, send, viewToken]);

  return {
    clientId: clientId.current,
    locks,
    scheduleCommit,
    pushNow,
    requestLock,
    releaseLock,
    sendPose,
    statusError,
  };
}
