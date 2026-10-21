# Hall cutaway visual upgrade — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Modularize and visually upgrade the hall cutaway (walls, pitched roof, doors) to match the Matterport reference without changing layout constants.

**Architecture:** Split `components/scene/Hall.tsx` into `components/scene/hall/{Walls,Roof,Doors,Hall,BoothPad,index}` with a thin re-export at `components/scene/Hall.tsx`. Procedural R3F meshes + canvas textures; constants from `lib/layout.ts`.

**Tech Stack:** React Three Fiber, Three.js, existing `materials.ts` / `canvasTexture`.

## Global Constraints

- Do not change `BOOTH_*`, `DOOR_*`, `CORNER_X`, hall height 9.2 m.
- No new npm dependencies.
- No X-bracing, floor grate, or Matterport mesh.
- Keep `CanvasScene` import `from "./Hall"` working.

---

## File map

| File | Responsibility |
|------|----------------|
| `components/scene/hall/constants.ts` | Shared hall local constants (`WALL_Z`, `HALL_H`, …) derived from layout |
| `components/scene/hall/Walls.tsx` | Floor strip, rib walls, columns, V-braces, cable tray |
| `components/scene/hall/Roof.tsx` | Pitched deck, trusses, purlins, LEDs |
| `components/scene/hall/Doors.tsx` | Leaves, glass, sign, extinguishers |
| `components/scene/hall/BoothPad.tsx` | Booth pad (moved) |
| `components/scene/hall/Hall.tsx` | Compose + dimension Html |
| `components/scene/hall/index.ts` | Export `Hall`, `BoothPad` |
| `components/scene/Hall.tsx` | Re-export only |

---

### Task 1: Scaffold hall module + re-export

- [x] Create `hall/` files; move `BoothPad`; thin `Hall.tsx` re-export
- [x] Verify app still compiles with empty/minimal Walls/Roof/Doors stubs if needed
- [ ] Commit: `Split hall into modular scene/hall package.`

### Task 2: Walls (ribs, columns, V-braces, cable tray)

- [x] Implement Walls per design (improved rib texture, I-columns, V pipes on corner wall, galvanized tray, terra strip)
- [x] Visual check in dev
- [ ] Commit: `Upgrade hall walls with bracing and cable tray.`

### Task 3: Roof (pitch, trusses, LEDs)

- [x] Implement Roof per design
- [x] Visual check
- [ ] Commit: `Add pitched hall roof with trusses and LEDs.`

### Task 4: Doors (glass, sign, extinguishers)

- [x] Implement Doors per design; keep DOOR_* dims
- [x] Visual check against reference
- [ ] Commit: `Refine HALA 7 doors and signage.`

### Task 5: Final verify

- [x] Confirm layout constants untouched; booth/doors alignment
- [x] Screenshot / curl local if useful
