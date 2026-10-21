# Live zámky + plynulý pohyb (WebSocket) — design

Schváleno 2026-10-21.

Navazuje na [[2026-10-21-live-scene-share-design]] (REST LWW + SSE + share). Tento dokument přidává **tvrdé zámky výběru** a **~30+ fps pose sync** přes WebSocket.

## Cíl

1. Kdo objekt **označí**, má na něj **tvrdý zámek** — ostatní ho nemůžou vybrat ani posunout.
2. Zámek se uvolní při odznačení, odpojení WS, nebo po **10 s** bez aktivity (`lastSeen`).
3. Ostatní (včetně share diváků) vidí **plynulý posun** (~30+ fps + interpolace v R3F).
4. SQLite zůstává source of truth pro **commit** scény; hot path je in-memory přes WS.

## Ne-cíle

- CRDT / operační transformace
- Jména uživatelů / avatary (postačí anonymní `clientId`; volitelný label později)
- Force-unlock tlačítko (timeout 10 s stačí)
- Oddělený WS mikroservis

## Architektura

Jeden Node proces (`server.mjs`):

- HTTP → Next request handler
- WebSocket upgrade na `/{basePath}/api/live/ws` (basePath = `/apps/konfigurator-stanku`)

**Kanály**

| Kanál | Účel |
|---|---|
| WS hot path | `hello`, `lock`/`unlock`/`locks`, `pose`, heartbeat |
| REST cold path | `PUT /api/live` = persist do SQLite (po puštění / debounce ~200 ms) |
| SSE | Deprecated; editor i share přejdou na WS. Dočasně nechat, dokud WS neběží. |

**Deploy poznámka:** Next `output: "standalone"` a custom server **nelze** kombinovat. Produkční image přejde na `node server.mjs` s potřebnými `node_modules` (větší image, jeden kontejner). Traefik: stejný Host/PathPrefix; WebSocket upgrade obvykle funguje bez nových labelů.

## Zámky (in-memory)

```
locks: Map<itemId, { clientId, lockedAt, lastSeen }>
```

- **Acquire:** při `setSelected(itemId)` editor pošle `lock`. Server OK jen pokud volné nebo vlastní.
- **Reject:** cizí zámek → klient výběr neprovede (nebo ihned zruší) + krátká hláška.
- **Release:** deselect / klik mimo / `unlock` / WS close / `lastSeen` starší než **10 s**.
- **Aktivita:** `pose`, `lock`, `ping` obnoví `lastSeen` vlastníka.
- **Sweep:** server každých ~2 s vyhodí expirované zámky a broadcast `locks`.
- **Booth group** (`booth` / `BOOTH_GROUP_ID`): stejná pravidla jako u exhibit id.
- **View-only:** žádný `lock`/`pose`/`PUT`; jen subscribe.

## WS protokol (JSON)

Klient → server:

- `hello { clientId, viewToken? }`
- `lock { itemId }` / `unlock { itemId }`
- `pose { itemId, x, z, rot?, machine? }` — throttle u odesílatele **≤ 33 ms**
- `ping`

Server → klient(i):

- `hello { revision, items, machines, boothShift, locks, serverTime }`
- `locks { locks: Record<itemId, { clientId, lockedAt }> }`
- `pose { clientId, itemId, x, z, rot?, machine?, t }` — broadcast všem kromě odesílatele
- `state` (volitelně po REST commit) — plný snapshot
- `error { code, message, itemId? }` — např. `lock_denied`
- `pong`

**Pravidla**

- `pose` bez platného locku odesílatele na `itemId` → ignorovat (případně `error`).
- Vlastní echo (`clientId === self`) se neaplikuje.
- Po reconnect: nový `hello`; pokud lock padl, lokální `selected` zrušit.

## Klient: plynulý pohyb

1. Odesílatel: při drag/gizmo posílá `pose` throttled; React state může zůstat lokální.
2. Příjemce: **ne** `setState` na každou pose zprávu. Cíl uložit do ref (`remoteTargets[itemId]`).
3. V R3F `useFrame`: `lerp` pozice / úhlu k cíli (faktor ~0.25–0.4 @ 60 Hz) → plynulý pohyb i při jitteru.
4. Po `state` commit (REST): snap targetů na autoritativní hodnoty.
5. Share / readOnly: stejná interpolace, bez odesílání.

## UI

- Cizí lock: odlišný outline/barva + tooltip „Upravuje někdo jiný“; pointer nepřepne výběr.
- Vlastní lock: současný výběr beze změny.
- Share diváci vidí pohyb i indikaci zámků.
- `lock_denied` → krátký toast / status text.

## Soubory (očekávané)

| Soubor | Role |
|---|---|
| `server.mjs` | HTTP + WS upgrade, napojení na live room |
| `lib/live-room.ts` | locks map, broadcast, sweep 10 s, pose fan-out |
| `lib/live-types.ts` | typy zpráv + `LiveLock` |
| `hooks/useLiveScene.ts` → `useLiveRoom.ts` | WS klient, throttle pose, locks, reconnect |
| `components/BoothApp.tsx` | select ↔ lock, readOnly/share |
| `components/scene/CanvasScene.tsx` (nebo CadVehicle) | interpolace remote pose |
| `Dockerfile` / `package.json` | custom server, drop standalone pokud nutné |
| `compose.yaml` | beze změny Traefik (ověřit WS) |
| `app/api/live/*` | REST commit + share beze změny kontraktu; SSE optional |

## Test plán

- Dva editoři: A vybere Goupil → B nemůže vybrat; po deselect B může.
- A drží výběr, zabije tab → do 10 s (+ sweep) lock pryč.
- A táhne objekt → B vidí plynulý pohyb (ne skoky po 90 ms).
- Share URL: pohyb + zámky vidět, UI read-only.
- Neplatný `viewToken` na WS `hello` → close / error.
- Po `docker compose up` WS přes `wss://zakazky…/apps/konfigurator-stanku/api/live/ws`.

## Rozhodnutí (shrnutí)

| Téma | Volba |
|---|---|
| Zámek | Tvrdý při select |
| Timeout | **10 s** + disconnect |
| Transport | Custom server + WS v jednom kontejneru |
| Persist | REST PUT / SQLite jako dosud |
| Plynulost | Pose @ ~30 Hz + R3F interpolace |
