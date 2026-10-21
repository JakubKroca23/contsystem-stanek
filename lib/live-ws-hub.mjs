import { createLockMap } from "./live-locks.mjs";

/** WebSocket.OPEN — avoid importing `ws` until Task 3. */
const WS_OPEN = 1;

export function attachLiveWsHub({
  wss,
  getSceneState,
  isValidViewToken,
  subscribeLive,
  publicLiveState,
}) {
  const locks = createLockMap({ ttlMs: 10_000 });
  globalThis.__boothLockMap = locks;
  /** @type {Map<object, { clientId: string, viewOnly: boolean }>} */
  const clients = new Map();

  function send(ws, msg) {
    if (ws.readyState === WS_OPEN) ws.send(JSON.stringify(msg));
  }

  function broadcastAll(msg) {
    const raw = JSON.stringify(msg);
    for (const ws of clients.keys()) {
      if (ws.readyState === WS_OPEN) ws.send(raw);
    }
  }

  function broadcast(msg, except) {
    const raw = JSON.stringify(msg);
    for (const ws of clients.keys()) {
      if (ws !== except && ws.readyState === WS_OPEN) ws.send(raw);
    }
  }

  function broadcastLocks() {
    broadcastAll({ type: "locks", locks: locks.snapshot() });
  }

  function handleHello(ws, msg) {
    const clientId = msg.clientId;
    if (typeof clientId !== "string" || !clientId) {
      ws.close();
      return;
    }

    const viewToken = msg.viewToken;
    if (viewToken != null && viewToken !== "") {
      if (!isValidViewToken(viewToken)) {
        ws.close();
        return;
      }
    }

    const viewOnly = typeof viewToken === "string" && viewToken !== "" && isValidViewToken(viewToken);

    const existing = clients.get(ws);
    if (existing && existing.clientId !== clientId) {
      const released = locks.releaseAllForClient(existing.clientId);
      if (released.length) broadcastLocks();
    }

    clients.set(ws, { clientId, viewOnly });

    const scene = getSceneState();
    send(ws, {
      type: "hello",
      revision: scene.revision,
      items: scene.items,
      machines: scene.machines,
      boothShift: scene.boothShift,
      locks: locks.snapshot(),
      serverTime: Date.now(),
    });
  }

  function handleMessage(ws, msg) {
    if (!msg || typeof msg !== "object") return;

    const type = msg.type;
    if (type === "hello") {
      handleHello(ws, msg);
      return;
    }

    const meta = clients.get(ws);
    if (!meta) return;

    switch (type) {
      case "lock": {
        if (meta.viewOnly) {
          send(ws, {
            type: "error",
            code: "lock_denied",
            message: "Upravuje někdo jiný",
            itemId: typeof msg.itemId === "string" ? msg.itemId : undefined,
          });
          break;
        }
        const itemId = msg.itemId;
        if (typeof itemId !== "string" || !itemId) break;

        const result = locks.acquire(itemId, meta.clientId);
        if (result.ok) {
          broadcastLocks();
        } else {
          send(ws, {
            type: "error",
            code: "lock_denied",
            message: "Upravuje někdo jiný",
            itemId,
          });
        }
        break;
      }
      case "unlock": {
        if (meta.viewOnly) break;
        const itemId = msg.itemId;
        if (typeof itemId !== "string" || !itemId) break;

        locks.release(itemId, meta.clientId);
        broadcastLocks();
        break;
      }
      case "pose": {
        if (meta.viewOnly) break;
        const itemId = msg.itemId;
        if (typeof itemId !== "string" || !itemId) break;
        if (typeof msg.x !== "number" || typeof msg.z !== "number") break;

        const holder = locks.get(itemId);
        if (!holder || holder.clientId !== meta.clientId) break;

        locks.touchItem(itemId, meta.clientId);
        const out = {
          type: "pose",
          clientId: meta.clientId,
          itemId,
          x: msg.x,
          z: msg.z,
          t: Date.now(),
        };
        if (typeof msg.rot === "number") out.rot = msg.rot;
        if (msg.machine !== undefined) out.machine = msg.machine;
        broadcast(out, ws);
        break;
      }
      case "ping": {
        locks.touch(meta.clientId);
        send(ws, { type: "pong" });
        break;
      }
      default:
        break;
    }
  }

  wss.on("connection", (ws) => {
    ws.on("message", (data) => {
      let msg;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      handleMessage(ws, msg);
    });

    ws.on("close", () => {
      const meta = clients.get(ws);
      clients.delete(ws);
      if (!meta) return;
      locks.releaseAllForClient(meta.clientId);
      broadcastLocks();
    });
  });

  setInterval(() => {
    const expired = locks.sweep();
    if (expired.length) broadcastLocks();
  }, 2000);

  subscribeLive((state) => {
    broadcastAll({ type: "state", ...publicLiveState(state) });
  });

  return { locks, clients };
}
