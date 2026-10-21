# Help tour — nápověda k ovládání

## Cíl

První ~30 s bez ztráty (interní i externí). Mini-flow: vybrat → posunout → uložit. Bez auto-startu — jen tlačítko **Nápověda**.

## Formát

Interaktivní ukázka ve scéně (ne video, ne screenshoty). Kroky se potvrzují reálnou akcí.

## Kroky

1. Pohled — Další
2. Výběr — reálný výběr objektu
3. Posun — reálný nudge / drag
4. Uložení — uložit konfiguraci (nebo Přeskočit)
5. Cheatsheet kláves → Hotovo

Esc / Zavřít kdykoli ukončí. V read-only tlačítko chybí.

## Soubory

- `lib/help-tour.ts` — definice kroků
- `components/HelpTour.tsx` — tipová karta
- `components/BoothApp.tsx` — stav + události
- `components/ConfigPanel.tsx` — controlled open, highlight, onSaved
