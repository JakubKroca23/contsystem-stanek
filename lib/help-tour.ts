/** Kroky interaktivní nápovědy k ovládání (bez Reactu). */

export type HelpTourStepId = "view" | "select" | "move" | "save" | "done";

export type HelpTourAdvance = "next" | "selected" | "moved" | "saved";

export type HelpTourStep = {
  id: HelpTourStepId;
  index: number; // 1-based among actionable steps (not "done")
  total: number;
  title: string;
  body: string;
  hint?: string;
  /** Jak se krok dokončí; "done" nemá advance. */
  advance?: HelpTourAdvance;
  /** Umožnit přeskočit bez splnění (uložení). */
  skippable?: boolean;
};

export const HELP_TOUR_ACTION_COUNT = 4;

export const HELP_TOUR_STEPS: HelpTourStep[] = [
  {
    id: "view",
    index: 1,
    total: HELP_TOUR_ACTION_COUNT,
    title: "Pohled",
    body: "Tažením levým tlačítkem otáčíš scénu. Kolečkem přibližuješ.",
    hint: "Objekt se vybere až krátkým kliknutím — ne tažením.",
    advance: "next",
  },
  {
    id: "select",
    index: 2,
    total: HELP_TOUR_ACTION_COUNT,
    title: "Výběr",
    body: "Krátkým kliknutím na stroj nebo nábytek ho vyber.",
    hint: "Najetí obkreslí bíle, výběr modře. Můžeš i kliknout v seznamu vlevo.",
    advance: "selected",
  },
  {
    id: "move",
    index: 3,
    total: HELP_TOUR_ACTION_COUNT,
    title: "Posun",
    body: "Přetáhni vybraný objekt šipkami ve scéně, nebo použij klávesy šipek.",
    hint: "Q / E otáčí · G posun · R otáčení.",
    advance: "moved",
  },
  {
    id: "save",
    index: 4,
    total: HELP_TOUR_ACTION_COUNT,
    title: "Uložení",
    body: "Otevři Konfigurace, zadej název a ulož stav stánku.",
    hint: "Uložení můžeš přeskočit — stačí vědět, kde je.",
    advance: "saved",
    skippable: true,
  },
  {
    id: "done",
    index: HELP_TOUR_ACTION_COUNT,
    total: HELP_TOUR_ACTION_COUNT,
    title: "Hotovo",
    body: "Základní ovládání máš. Klávesy si nech po ruce:",
  },
];

export const HELP_TOUR_CHEATSHEET: { keys: string; label: string }[] = [
  { keys: "Šipky", label: "posun výběru" },
  { keys: "Q / E", label: "otočení" },
  { keys: "G / R", label: "režim posun / otočení" },
  { keys: "H", label: "skrýt / zobrazit seznam" },
  { keys: "Shift", label: "hrubší krok" },
  { keys: "Esc", label: "zrušit výběr" },
];

export function helpTourStepById(id: HelpTourStepId): HelpTourStep {
  const step = HELP_TOUR_STEPS.find((entry) => entry.id === id);
  if (!step) throw new Error(`Unknown help tour step: ${id}`);
  return step;
}

export function nextHelpTourStep(id: HelpTourStepId): HelpTourStepId | null {
  const order: HelpTourStepId[] = ["view", "select", "move", "save", "done"];
  const i = order.indexOf(id);
  if (i < 0 || i >= order.length - 1) return null;
  return order[i + 1]!;
}

/** Posune tour, pokud aktuální krok čeká na danou událost. */
export function advanceHelpTour(
  current: HelpTourStepId | null,
  event: HelpTourAdvance,
): HelpTourStepId | null {
  if (!current || current === "done") return current;
  const step = helpTourStepById(current);
  if (step.advance !== event) return current;
  return nextHelpTourStep(current);
}
