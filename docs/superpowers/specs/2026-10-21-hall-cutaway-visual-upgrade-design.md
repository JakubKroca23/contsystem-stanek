# Hall cutaway visual upgrade — design

Datum: 2026-10-21  
Reference: fotka z Matterportu + [my.matterport.com/show/?m=MTeqx1io6Kr](https://my.matterport.com/show/?m=MTeqx1io6Kr)

## Cíl

Přiblížit 3D výřez části haly (roh + dveře HALA 7) realitě z fotky/Matterportu, **bez změny rozměrů stánku a layout konstant**. Runtime zůstane lehký procedural Three.js / R3F model.

## Rozhodnutí (schváleno)

| Téma | Volba |
|------|--------|
| Fidelity | **A** — vizuální upgrade stávajícího Three.js modelu |
| Strop | **A** — šikmá rovina + pár vazníků/purlínů |
| Detaily stěn | **A** — sloupy, V-trubkové ztužení, kabelová lávka, přesnější dveře/cedule/hasicí skříně |
| Implementace | **2** — modularizace do `components/scene/hall/` |

## Mimo scope

- X-táhla mezi sloupy
- Mřížka / odvodnění v podlaze
- Hustá elektroinstalace a chráničky
- Import Matterport meshe / Blender CAD
- Změna `BOOTH_*`, `DOOR_*`, `CORNER_X`, posunu stánku

## Neměnné rozměry

Z `lib/layout.ts` (a stávající výška haly v modelu):

- Stánek **5 × 10 m** (`BOOTH_D` × `BOOTH_W`) + `BOOTH_SHIFT_*`
- Dveře **1,80 × 2,10 m** (`DOOR_W` × `DOOR_H`), poloha `DOOR_X`
- Roh `CORNER_X`
- Výška oceli / haly **9,2 m**

## Architektura souborů

```
components/scene/hall/
  Hall.tsx          # skládá Walls + Roof + Doors (+ Html kóty)
  Walls.tsx         # zadní + rohová stěna, žebra, I-sloupy, V-trubky, lávka, sokl
  Roof.tsx          # šikmá rovina, vazníky, purlíny, LED
  Doors.tsx         # dvoukřídlé dveře, skla, cedule, hasicí boxy
  index.ts          # re-export Hall, BoothPad
components/scene/Hall.tsx   # tenký re-export kvůli stávajícímu importu v CanvasScene
```

`BoothPad` zůstane v hall modulu (nebo vedle) a exportuje se stejně jako dnes. Materiály: reuse `components/scene/materials.ts` + lokální canvas textury v hall souborech.

## Vizuální specifikace

### Walls

- Horizontální žebrování (vylepšená canvas textura) na zadní a rohové stěně.
- I-sloupy v bayerch kolem dveří (stávající logika sloupců, vizuálně bližší fotce).
- Diagonální **V-trubkové** ztužení na rohové (levé) stěně.
- Jeden horizontální **kabelový pás** (galvanizovaný vzhled) pod stropem podél zadní stěny, krátce i na rohové.
- Terra / cihlový pruh u paty stěn.

### Roof

- Mírný sklon od zadní stěny do prostoru haly (silueta jako na fotce, ne plná konstrukce).
- 2–4 jednoduché vazníky + pár purlínů.
- 2–3 bílá LED tělesa.

### Doors

- Dvoukřídlé dveře, světlost 1,80 × 2,10 m.
- Malá obdélníková skla ve výši očí.
- Cedule „HALA 7 / HALL 7“ + šipka nad dveřmi.
- Červené hasicí skříně vedle dveří.

## Data flow

Žádný nový stav. `CanvasScene` dál montuje `<Hall />`. Konstanty jen z `lib/layout.ts`.

## Ověření

1. `npm run dev` — pohled podobný referenční fotce (roh + dveře).
2. Stánek 5×10 m, posun a dveře sedí vůči stěnám stejně jako před změnou.
3. Žádné nové npm závislosti; počet meshů v řádu desítek navíc.

## Success criteria

- Výřez je na první pohled blíž fotce (sklon střechy, V-ztužení, lávka, dveře/cedule).
- Layout konstanty a kolize stánku se nemění.
- Import path pro scénu zůstane funkční (`./Hall` nebo ekvivalentní re-export).
