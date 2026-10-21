# Live locks + WebSocket pose — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hard select-locks (10 s idle / disconnect) and ~30 Hz interpolated remote pose over a WebSocket attached to a custom Next Node server, while REST+SQLite stays the commit path.

**Architecture:** Plain ESM hub (`lib/live-ws-hub.mjs`) owns sockets + locks + pose fan-out and shares process memory with Next via `globalThis` + existing `subscribeLive` from REST commits. `server.mjs` creates `http.Server` + `ws` upgrade at `{basePath}/api/live/ws`. Client `useLiveRoom` replaces SSE for editors/share; R3F lerps remote targets.

**Tech Stack:** Node `http` + `ws`, Next 16 custom server (no `standalone`), existing Drizzle/SQLite live scene, R3F `useFrame`, `node:test` for lock unit tests.

## Global Constraints

- Lock timeout **10 s** (`lastSeen`); sweep every **~2 s**.
- Pose throttle **≤ 33 ms** at sender; no React `setState` per remote pose (refs + lerp).
- View-only clients: subscribe only (no lock/pose/PUT).
- Do not invent CRDT, user names, or force-unlock UI.
- Keep share URL + REST share/token API contracts.
- `BOOTH_GROUP_ID` is `"__booth__"` — lockable like any item id.
- No secrets in notes/logs; do not log view tokens.

---

## File map

| File | Responsibility |
|------|----------------|
| `lib/live-locks.mjs` | Pure lock map: acquire/release/touch/sweep/serialize (unit-tested) |
| `lib/live-ws-hub.mjs` | WS clients set, message dispatch, broadcast pose/locks/state, wire to `subscribeLive` |
| `server.mjs` | `next()` + HTTP + WS upgrade; entry for `dev`/`start` |
| `lib/live-types.ts` | Add `LiveLock`, WS message union types |
| `lib/live.ts` | After `putLiveState` / token changes, keep `broadcast`; hub listens |
| `hooks/useLiveRoom.ts` | WS client, locks state, `requestLock`, `sendPose`, reconnect, commit debounce |
| `hooks/useLiveScene.ts` | Thin re-export or delete after switch |
| `components/BoothApp.tsx` | select↔lock, foreign lock block, status text, wire pose on drag |
| `components/scene/RemotePoseLerp.tsx` | `useFrame` lerp toward `remoteTargets` ref |
| `components/scene/CanvasScene.tsx` | Pass remote targets / locked ids for visuals |
| `package.json` | `ws` dep; scripts → `node server.mjs` |
| `next.config.ts` | Remove `output: "standalone"` (non-pages builds) |
| `Dockerfile` | Full `.next` + `node_modules` + `server.mjs`; CMD `node server.mjs` |

---

### Task 1: Lock map unit tests + implementation

**Files:**
- Create: `lib/live-locks.mjs`
- Create: `lib/live-locks.test.mjs`
- Test: `node --test lib/live-locks.test.mjs`

**Interfaces:**
- Produces:
  - `createLockMap({ ttlMs = 10_000 })` → `{ acquire, release, releaseAllForClient, touch, sweep, snapshot, get }`
  - `acquire(itemId, clientId) → { ok: true } | { ok: false, holder: string }`
  - `snapshot() → Record<itemId, { clientId, lockedAt }>` (no `lastSeen` on wire)

- [ ] **Step 1: Write failing tests**

```js
// lib/live-locks.test.mjs
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createLockMap } from "./live-locks.mjs";

describe("createLockMap", () => {
  it("acquire free lock", () => {
    const m = createLockMap({ ttlMs: 10_000 });
    assert.equal(m.acquire("goupil", "a").ok, true);
    assert.equal(m.snapshot().goupil.clientId, "a");
  });

  it("denies second client", () => {
    const m = createLockMap({ ttlMs: 10_000 });
    m.acquire("goupil", "a");
    const r = m.acquire("goupil", "b");
    assert.equal(r.ok, false);
    assert.equal(r.holder, "a");
  });

  it("same client re-acquire ok", () => {
    const m = createLockMap({ ttlMs: 10_000 });
    m.acquire("goupil", "a");
    assert.equal(m.acquire("goupil", "a").ok, true);
  });

  it("sweep expires after ttl", () => {
    const m = createLockMap({ ttlMs: 50 });
    m.acquire("goupil", "a");
    const expired = m.sweep(Date.now() + 60);
    assert.deepEqual(expired, ["goupil"]);
    assert.equal(m.snapshot().goupil, undefined);
  });

  it("touch refreshes lastSeen", () => {
    const m = createLockMap({ ttlMs: 100 });
    m.acquire("goupil", "a");
    const t0 = Date.now();
    m.touch("a", t0);
    const later = m.sweep(t0 + 80);
    assert.deepEqual(later, []);
  });

  it("releaseAllForClient", () => {
    const m = createLockMap({ ttlMs: 10_000 });
    m.acquire("goupil", "a");
    m.acquire("foton", "a");
    m.acquire("table", "b");
    const ids = m.releaseAllForClient("a");
    assert.deepEqual(ids.sort(), ["foton", "goupil"]);
    assert.equal(m.snapshot().table.clientId, "b");
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL (module missing)**

```bash
node --test lib/live-locks.test.mjs
```

Expected: `ERR_MODULE_NOT_FOUND` or similar.

- [ ] **Step 3: Implement `lib/live-locks.mjs`**

```js
export function createLockMap({ ttlMs = 10_000 } = {}) {
  /** @type {Map<string, { clientId: string, lockedAt: number, lastSeen: number }>} */
  const locks = new Map();

  function acquire(itemId, clientId, now = Date.now()) {
    const cur = locks.get(itemId);
    if (cur && cur.clientId !== clientId) return { ok: false, holder: cur.clientId };
    locks.set(itemId, {
      clientId,
      lockedAt: cur?.lockedAt ?? now,
      lastSeen: now,
    });
    return { ok: true };
  }

  function release(itemId, clientId) {
    const cur = locks.get(itemId);
    if (!cur || cur.clientId !== clientId) return false;
    locks.delete(itemId);
    return true;
  }

  function releaseAllForClient(clientId) {
    const ids = [];
    for (const [id, row] of locks) {
      if (row.clientId === clientId) {
        locks.delete(id);
        ids.push(id);
      }
    }
    return ids;
  }

  function touch(clientId, now = Date.now()) {
    for (const row of locks.values()) {
      if (row.clientId === clientId) row.lastSeen = now;
    }
  }

  function touchItem(itemId, clientId, now = Date.now()) {
    const cur = locks.get(itemId);
    if (cur && cur.clientId === clientId) cur.lastSeen = now;
  }

  function sweep(now = Date.now()) {
    const expired = [];
    for (const [id, row] of locks) {
      if (now - row.lastSeen > ttlMs) {
        locks.delete(id);
        expired.push(id);
      }
    }
    return expired;
  }

  function snapshot() {
    /** @type {Record<string, { clientId: string, lockedAt: number }>} */
    const out = {};
    for (const [id, row] of locks) {
      out[id] = { clientId: row.clientId, lockedAt: row.lockedAt };
    }
    return out;
  }

  function get(itemId) {
    return locks.get(itemId) ?? null;
  }

  return { acquire, release, releaseAllForClient, touch, touchItem, sweep, snapshot, get };
}
```

- [ ] **Step 4: Run tests — expect PASS**

```bash
node --test lib/live-locks.test.mjs
```

- [ ] **Step 5: Commit**

```bash
git add lib/live-locks.mjs lib/live-locks.test.mjs
git commit -m "Add lock map with 10s TTL and unit tests."
```

---

### Task 2: WS hub (message dispatch)

**Files:**
- Create: `lib/live-ws-hub.mjs`
- Modify: none yet (server wires later)

**Interfaces:**
- Consumes: `createLockMap` from `./live-locks.mjs`
- Produces: `attachLiveWsHub({ wss, getSceneState, isValidViewToken, subscribeLive, publicLiveState })`  
  - `getSceneState()` returns current live scene (items/machines/boothShift/revision) without secrets when possible  
  - Each socket: after `hello`, joined; `viewOnly` if `viewToken` valid

Message handling (implement exactly):

| In | Out |
|----|-----|
| `hello { clientId, viewToken? }` | `hello { revision, items, machines, boothShift, locks, serverTime }` or close on bad token |
| `lock { itemId }` | `locks` broadcast; or `error { code: "lock_denied", itemId }` |
| `unlock { itemId }` | `locks` broadcast |
| `pose { itemId, x, z, rot?, machine? }` | if lock held: `touchItem` + broadcast `pose` to others; else ignore |
| `ping` | `touch(clientId)` + `pong` |

On socket close: `releaseAllForClient` + `locks` broadcast.  
Interval 2 s: `sweep()` → if any expired, `locks` broadcast.  
`subscribeLive(state => broadcast all { type:"state", ...publicLiveState(state) })`.

- [ ] **Step 1: Implement `lib/live-ws-hub.mjs`** with the table above (use `JSON.parse`/`send` helpers; skip unknown types).

Sketch:

```js
import { WebSocket } from "ws";
import { createLockMap } from "./live-locks.mjs";

export function attachLiveWsHub({ wss, getSceneState, isValidViewToken, subscribeLive, publicLiveState }) {
  const locks = createLockMap({ ttlMs: 10_000 });
  /** @type {Map<import("ws").WebSocket, { clientId: string, viewOnly: boolean }>} */
  const clients = new Map();

  function send(ws, msg) {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  function broadcast(msg, except) {
    const raw = JSON.stringify(msg);
    for (const ws of clients.keys()) {
      if (ws !== except && ws.readyState === WebSocket.OPEN) ws.send(raw);
    }
  }

  // ... hello/lock/unlock/pose/ping + close + setInterval sweep 2000
  // subscribeLive((state) => broadcast({ type: "state", ...publicLiveState(state) }))

  return { locks, clients };
}
```

- [ ] **Step 2: Smoke with a tiny script optional** — or defer to Task 3.

- [ ] **Step 3: Commit**

```bash
git add lib/live-ws-hub.mjs
git commit -m "Add live WebSocket hub for locks and pose fan-out."
```

---

### Task 3: Custom `server.mjs` + package/Docker (drop standalone)

**Files:**
- Create: `server.mjs`
- Modify: `package.json`, `next.config.ts`, `Dockerfile`
- Add dep: `ws`

**Interfaces:**
- WS path: `${basePath}/api/live/ws` where `basePath = process.env.NEXT_PUBLIC_BASE_PATH || ""` (no trailing slash)
- Hub imports Next live helpers dynamically after `app.prepare()`:

```js
const live = await import("./lib/live.ts"); // FAIL — can't import TS from plain node
```

**Do this instead:** keep SQLite/API in Next routes as today. Hub needs `getSceneState` / `isValidViewToken` / `subscribeLive` / `publicLiveState` from the **same process**. After `app.prepare()`, register hub callbacks that call into modules via Next's compilation — unreliable.

**Reliable approach:** duplicate thin DB read in hub using dynamic import of compiled path, OR expose bridge on `globalThis`:

In `lib/live.ts` (Task 3b), add:

```ts
export function registerLiveBridge() {
  (globalThis as unknown as { __boothLive: typeof bridge }).__boothLive = {
    getLiveState,
    isValidViewToken,
    subscribeLive,
    publicLiveState,
    putLiveState,
  };
}
registerLiveBridge(); // top-level side effect when API first loads
```

Hub waits/polls `globalThis.__boothLive` on first `hello`, or server.mjs hits `http://127.0.0.1:PORT${basePath}/api/live/state` once after listen to warm the module, then uses `globalThis.__boothLive`.

- [ ] **Step 1: `npm install ws` and `@types/ws` (dev)**

- [ ] **Step 2: Write `server.mjs`**

```js
import { createServer } from "node:http";
import { parse } from "node:url";
import next from "next";
import { WebSocketServer } from "ws";
import { attachLiveWsHub } from "./lib/live-ws-hub.mjs";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "0.0.0.0";
const port = parseInt(process.env.PORT || "3000", 10);
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/$/, "");
const wsPath = `${basePath}/api/live/ws`;

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

const server = createServer((req, res) => {
  const parsed = parse(req.url, true);
  handle(req, res, parsed);
});

const wss = new WebSocketServer({ noServer: true });

function boothLive() {
  return globalThis.__boothLive;
}

attachLiveWsHub({
  wss,
  getSceneState: () => boothLive().getLiveState(),
  isValidViewToken: (t) => boothLive().isValidViewToken(t),
  subscribeLive: (fn) => boothLive().subscribeLive(fn),
  publicLiveState: (s) => boothLive().publicLiveState(s),
});

server.on("upgrade", (req, socket, head) => {
  const { pathname } = parse(req.url);
  if (pathname === wsPath) {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  } else {
    socket.destroy();
  }
});

server.listen(port, hostname, () => {
  console.log(`> ready http://${hostname}:${port} ws ${wsPath}`);
});
```

- [ ] **Step 3: Add bridge in `lib/live.ts`** (top-level `registerLiveBridge()` as above).

- [ ] **Step 4: `package.json` scripts**

```json
"dev": "NODE_ENV=development node server.mjs",
"start": "NODE_ENV=production node server.mjs",
"test": "node --test lib/**/*.test.mjs"
```

Keep a convenience `"dev:next": "next dev -H 0.0.0.0 -p 43123"` optional for UI-only (no WS).

- [ ] **Step 5: `next.config.ts`** — remove `output: "standalone"` from non-pages branch (keep `output: "export"` for GITHUB_PAGES).

- [ ] **Step 6: Dockerfile production stage**

```dockerfile
COPY --from=build --chown=nextjs:nodejs /app/public ./public
COPY --from=build --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=build --chown=nextjs:nodejs /app/next.config.ts ./next.config.ts
COPY --from=build --chown=nextjs:nodejs /app/server.mjs ./server.mjs
COPY --from=build --chown=nextjs:nodejs /app/lib/live-locks.mjs ./lib/live-locks.mjs
COPY --from=build --chown=nextjs:nodejs /app/lib/live-ws-hub.mjs ./lib/live-ws-hub.mjs
COPY --from=build --chown=nextjs:nodejs /app/.next ./.next
COPY --from=build --chown=nextjs:nodejs /app/node_modules ./node_modules
# entrypoint unchanged
CMD ["node", "server.mjs"]
```

Ensure `better-sqlite3` native build remains in `node_modules` from deps stage.

- [ ] **Step 7: Local smoke**

```bash
npm run build && NODE_ENV=production PORT=43123 NEXT_PUBLIC_BASE_PATH=/apps/konfigurator-stanku node server.mjs
# other terminal:
curl -sS http://127.0.0.1:43123/apps/konfigurator-stanku/api/live/state | head -c 200
```

Expected: JSON state; server log shows `ws /apps/konfigurator-stanku/api/live/ws`.

- [ ] **Step 8: Commit**

```bash
git add server.mjs package.json package-lock.json next.config.ts Dockerfile lib/live.ts
git commit -m "Run Next behind custom server with WebSocket upgrade."
```

---

### Task 4: Types + `useLiveRoom` client hook

**Files:**
- Modify: `lib/live-types.ts`
- Create: `hooks/useLiveRoom.ts`
- Modify: `hooks/useLiveScene.ts` — re-export `useLiveRoom` as `useLiveScene` **or** update BoothApp imports only

**Interfaces:**
- Produces `useLiveRoom({ enabled, readOnly, viewToken, getSnapshot, applyRemote, onLocks, onPose, onLockDenied })`
- Returns `{ clientId, locks, scheduleCommit, pushNow, requestLock, releaseLock, sendPose, statusError }`

- [ ] **Step 1: Extend types**

```ts
export type LiveLock = { clientId: string; lockedAt: number };

export type WsClientMessage =
  | { type: "hello"; clientId: string; viewToken?: string }
  | { type: "lock"; itemId: string }
  | { type: "unlock"; itemId: string }
  | { type: "pose"; itemId: string; x: number; z: number; rot?: number; machine?: unknown }
  | { type: "ping" };

export type WsServerMessage =
  | { type: "hello"; revision: number; items: Exhibit[]; machines: Record<string, MachinePose>; boothShift: BoothShift; locks: Record<string, LiveLock>; serverTime: number }
  | { type: "locks"; locks: Record<string, LiveLock> }
  | { type: "pose"; clientId: string; itemId: string; x: number; z: number; rot?: number; machine?: unknown; t: number }
  | { type: "state"; revision: number; items: Exhibit[]; machines: Record<string, MachinePose>; boothShift: BoothShift; clientId: string | null }
  | { type: "error"; code: string; message: string; itemId?: string }
  | { type: "pong" };
```

- [ ] **Step 2: Implement `useLiveRoom`**

Behavior:
1. `wsUrl = `${location.protocol===https?"wss":"ws"}://${location.host}${apiUrl("/api/live/ws")}``
2. On open: send `hello`
3. On `hello`/`state`: `applyRemote` (skip if `clientId === self` for state echoes)
4. On `pose`: call `onPose` (parent stores ref) — **do not** applyRemote full scene
5. On `locks`: `setLocks` + `onLocks`
6. On `lock_denied`: `onLockDenied` / `setStatusError`
7. `requestLock(id)` → Promise resolved on next `locks` containing self OR `error`
8. `sendPose`: throttle 33 ms; skip if `readOnly`
9. `scheduleCommit`: debounce **200 ms** → existing `PUT /api/live` (same body as today)
10. Heartbeat `ping` every 5 s
11. Reconnect with backoff 0.5s → 5s; on reconnect clear optimistic selection via callback if lock lost

- [ ] **Step 3: Point BoothApp at `useLiveRoom`** (minimal: swap import, keep schedulePush name as scheduleCommit alias).

- [ ] **Step 4: Typecheck**

```bash
npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git add lib/live-types.ts hooks/useLiveRoom.ts hooks/useLiveScene.ts components/BoothApp.tsx
git commit -m "Add useLiveRoom WebSocket client with locks and pose throttle."
```

---

### Task 5: BoothApp select ↔ hard lock + UI denial

**Files:**
- Modify: `components/BoothApp.tsx`
- Modify: `components/scene/CanvasScene.tsx` (selection gate props)

**Interfaces:**
- Consumes: `requestLock`, `releaseLock`, `locks`, `sendPose` from hook
- `lockedByOther(id) = locks[id] && locks[id].clientId !== clientId`

- [ ] **Step 1: Selection flow**

```ts
const selectItem = async (id: string | null) => {
  if (readOnly) return;
  if (id && lockedByOther(id)) {
    setStatusError("Upravuje někdo jiný");
    return;
  }
  if (selected && selected !== id) releaseLock(selected);
  if (id) {
    const ok = await requestLock(id);
    if (!ok) {
      setStatusError("Upravuje někdo jiný");
      return;
    }
  }
  setSelected(id);
};
```

Wire all `setSelected` call sites that mean user intent through `selectItem`. On unmount / clear: `releaseLock`.

- [ ] **Step 2: While dragging / nudging / rotating selected item**, call `sendPose({ itemId, x, z, rot, machine? })` in addition to local state; `scheduleCommit()` as now (200 ms).

- [ ] **Step 3: Pass `foreignLocks: Record<itemId, true>`** into CanvasScene; block pointer select when foreign; use distinct accent color (e.g. orange outline) + title/tooltip „Upravuje někdo jiný“.

- [ ] **Step 4: Status strip** — show `statusError` 2 s then clear (existing top chrome is fine).

- [ ] **Step 5: Manual two-tab check locally** (after server running): tab A select goupil → tab B cannot.

- [ ] **Step 6: Commit**

```bash
git add components/BoothApp.tsx components/scene/CanvasScene.tsx
git commit -m "Enforce hard select locks in BoothApp and scene picking."
```

---

### Task 6: Remote pose interpolation in R3F

**Files:**
- Create: `components/scene/RemotePoseLerp.tsx`
- Modify: `components/scene/CanvasScene.tsx` / exhibit group placement
- Modify: `components/BoothApp.tsx` — `remoteTargets` ref filled by `onPose` / cleared on `state`

**Interfaces:**
- `remoteTargets: React.MutableRefObject<Record<string, { x: number; z: number; rot: number }>>`
- For items with remote target and **not** locally selected by self, render position from lerp group instead of raw React state (or sync state at low rate).

Recommended pattern:
1. Keep React `items` as committed/local truth.
2. `RemotePoseLerp` wraps each exhibit `group` and if `remoteTargets.current[id]` exists and `id` is not `localSelected`, each frame:

```ts
group.position.x = THREE.MathUtils.lerp(group.position.x, target.x, 0.35);
group.position.z = THREE.MathUtils.lerp(group.position.z, target.z, 0.35);
// yaw: lerp angle via shortest path
```

3. On `state` message: write all item poses into `remoteTargets` then snap (factor 1) once, or clear remoteTargets and `applyRemote` setState.

4. When applying local drag on selected id: delete `remoteTargets.current[id]` so local wins.

- [ ] **Step 1: Implement wrapper + wire `onPose` in BoothApp**

- [ ] **Step 2: Two-tab drag test** — B sees smooth motion while A drags.

- [ ] **Step 3: Commit**

```bash
git add components/scene/RemotePoseLerp.tsx components/scene/CanvasScene.tsx components/BoothApp.tsx
git commit -m "Interpolate remote pose updates in the 3D scene."
```

---

### Task 7: Share / view-only + deprecate SSE path on client

**Files:**
- Modify: `hooks/useLiveRoom.ts` (already viewToken on hello)
- Modify: `components/BoothApp.tsx` — readOnly still hides Share edit UI
- Leave `app/api/live/route.ts` GET SSE in place for one release (unused by client)

- [ ] **Step 1: Confirm readOnly never calls lock/pose/PUT**

- [ ] **Step 2: Open share URL locally** (`?view=` or path) — receives pose/locks, cannot select.

- [ ] **Step 3: Commit if any guard fixes**

```bash
git commit -m "Keep share clients view-only on the live WebSocket."
```

---

### Task 8: Deploy verify on server-main

**Files:** none (ops)

- [ ] **Step 1: Sync + `docker compose up -d --build`** (tar|ssh pattern from deploy note)

- [ ] **Step 2: Checks**

```bash
curl -sS -L -o /dev/null -w "%{http_code}\n" https://zakazky.contsystem.cz/apps/konfigurator-stanku/
# WS: browser two tabs on editor; share.propoj.app/stanek/<token> watches motion
```

- [ ] **Step 3: If Traefik buffers WS**, add label only if needed:

```yaml
- "traefik.http.middlewares.stanek-ws.headers.customrequestheaders.Connection=Upgrade"
```

Usually unnecessary on Traefik 3; try without first.

- [ ] **Step 4: Commit any compose fix; note result in PR/commit message**

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| Hard lock on select | 5 |
| Unlock deselect / disconnect / **10 s** | 1, 2, 5 |
| ~30 Hz pose + R3F lerp | 4, 6 |
| Custom server + WS one container | 3 |
| REST commit SQLite | 4 (`scheduleCommit`) |
| View-only share | 7 |
| UI foreign lock + message | 5 |
| Drop standalone / Docker | 3 |
| SSE deprecated on client | 4, 7 |

## Self-review notes

- No TBD placeholders.
- `touch` in tests matches `touch(clientId)` refreshing all locks for that client (heartbeat); pose uses `touchItem`.
- Bridge `globalThis.__boothLive` required so hub and Next share one SQLite module instance.
- Image size grows without standalone — accepted in spec.
