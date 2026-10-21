# Live scéna + view-only share — design

Schváleno 2026-10-21.

## Cíl

1. **Live výchozí scéna** — všichni editoři vidí posuny/rotace/pose v realtime (SSE + REST, LWW).
2. **Sdílet** — odkaz jen prohlížení (sync ano, úpravy ne).

## Share URL

`https://share.propoj.app/stanek/<token>`

- Traefik `Host(share.propoj.app)` + rewrite `/stanek/{token}` → `/apps/konfigurator-stanku/?view={token}`
- Assets/API: `PathPrefix(/apps/konfigurator-stanku)` na stejném hostu
- DNS A/AAAA `share.propoj.app` → server-main

## API

- `GET /api/live` — SSE
- `GET /api/live/state` — stav (`?view=` validace)
- `PUT /api/live` — zápis (jen editoři)
- `POST /api/live/share` — token + URL

## Persist

SQLite `live_scene` (id=`default`) + `view_token`.
