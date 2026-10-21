"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  DEFAULT_APPEARANCE_ID,
  exhibitHasObjectControls,
  type ContextMenuState,
  type Exhibit,
  type MachinePose,
} from "@/lib/layout";

type Props = {
  menu: ContextMenuState;
  item: Exhibit;
  pose?: MachinePose;
  onPose?: (id: string, patch: Partial<MachinePose>) => void;
  onDimensions: (patch: Partial<Pick<Exhibit, "w" | "d" | "h">>) => void;
  onAppearance: (appearanceId: string) => void;
  onItemPatch?: (patch: Partial<Exhibit>) => void;
  onClose: () => void;
};

type Section = "controls" | "dimensions" | null;

export function ObjectContextMenu({
  menu,
  item,
  pose,
  onPose,
  onDimensions,
  onAppearance,
  onItemPatch,
  onClose,
}: Props) {
  const hasControls = exhibitHasObjectControls(item.kind);
  const [open, setOpen] = useState<Section>(hasControls ? "controls" : null);
  const [desktop, setDesktop] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const left = Math.min(menu.clientX, typeof window !== "undefined" ? window.innerWidth - 300 : menu.clientX);
  const top = Math.min(menu.clientY, typeof window !== "undefined" ? window.innerHeight - 420 : menu.clientY);

  const toggle = (section: Section) => setOpen((prev) => (prev === section ? null : section));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 md:bg-transparent"
      onPointerDown={onClose}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div
        role="menu"
        className="absolute inset-x-0 bottom-0 flex max-h-[min(78vh,640px)] w-full flex-col overflow-hidden rounded-t-2xl border border-white/20 bg-[#0c121c]/98 text-base text-white shadow-2xl backdrop-blur-md md:inset-x-auto md:bottom-auto md:max-h-[min(72vh,560px)] md:w-[280px] md:rounded-xl md:text-sm"
        style={desktop ? { left, top } : undefined}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 justify-center pt-2 md:hidden" aria-hidden>
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </div>
        <div className="shrink-0 border-b border-white/10 px-4 py-3 md:px-3 md:py-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold md:text-[13px]">{item.name}</div>
              <div className="text-[11px] text-white/45 md:text-[10px]">{item.detail ?? item.kind}</div>
            </div>
            <button
              type="button"
              className="rounded-lg px-3 py-2 text-sm text-white/70 hover:bg-white/10 md:hidden"
              onClick={onClose}
            >
              Zavřít
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto py-1">
          {hasControls && pose && onPose && (
            <Accordion
              label="Ovládání"
              open={open === "controls"}
              onToggle={() => toggle("controls")}
            >
              {item.kind === "counter" ? (
                <CounterMenu pose={pose} onChange={(patch) => onPose(item.id, patch)} />
              ) : item.kind === "goupil" || item.kind === "foton" ? (
                <VehicleMenu kind={item.kind} pose={pose} onChange={(patch) => onPose(item.id, patch)} />
              ) : null}
            </Accordion>
          )}

          <Accordion label="Rozměry" open={open === "dimensions"} onToggle={() => toggle("dimensions")}>
            <DimensionsMenu item={item} onChange={onDimensions} />
          </Accordion>

          {/* Vzhled rovnou v menu — u postav: pohlaví + sed/stoj. */}
          <div className="border-b border-white/10 px-3 py-2 last:border-b-0">
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-white/45">Vzhled</div>
            {item.kind === "figure" && onItemPatch ? (
              <FigureAppearanceMenu item={item} onPatch={onItemPatch} />
            ) : (
              <AppearanceMenu item={item} onChange={onAppearance} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Accordion({
  label,
  open,
  onToggle,
  children,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="border-b border-white/10 last:border-b-0">
      <button
        type="button"
        role="menuitem"
        aria-expanded={open}
        className="flex min-h-12 w-full items-center justify-between px-4 py-3 text-left font-medium hover:bg-white/10 md:min-h-0 md:px-3 md:py-2"
        onClick={onToggle}
      >
        <span>{label}</span>
        <span className="text-[11px] text-white/45">{open ? "▾" : "▸"}</span>
      </button>
      {open && <div className="space-y-2 px-4 pb-4 pt-0.5 md:px-3 md:pb-3">{children}</div>}
    </div>
  );
}

function SubAccordion({
  label,
  open,
  onToggle,
  children,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.03]">
      <button
        type="button"
        className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[12px] font-semibold text-white/85 hover:bg-white/5"
        onClick={onToggle}
      >
        <span>{label}</span>
        <span className="text-[10px] text-white/40">{open ? "▾" : "▸"}</span>
      </button>
      {open && <div className="space-y-2 border-t border-white/10 px-2.5 py-2">{children}</div>}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  accent,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  accent: string;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-[11px] text-[#e8eef4]">
      <span className="flex justify-between gap-2">
        <span className="font-medium text-white/80">{label}</span>
        <span className="font-mono text-[10px] text-sky-300">{format(value)}</span>
      </span>
      <input
        className="mt-1 h-2 w-full cursor-pointer"
        style={{ accentColor: accent }}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerDown={(event) => event.stopPropagation()}
      />
    </label>
  );
}

function VehicleMenu({
  kind,
  pose,
  onChange,
}: {
  kind: "goupil" | "foton";
  pose: MachinePose;
  onChange: (patch: Partial<MachinePose>) => void;
}) {
  const [sub, setSub] = useState<"legs" | "boom" | "cabin" | null>("legs");
  const toggle = (id: typeof sub) => setSub((prev) => (prev === id ? null : id));

  return (
    <div className="space-y-2">
      <div className="flex gap-1.5">
        <PresetButton
          label="Pracovní"
          className="bg-emerald-500/30 text-emerald-50 ring-emerald-400/40 hover:bg-emerald-500/45"
          onClick={() =>
            onChange({
              frontBeam: 1,
              frontJack: 1,
              rearJack: 1,
              legs: 1,
              lowerBoom: 0.9,
              upperBoom: 0.85,
              telescope: 0.7,
              lift: 0.88,
            })
          }
        />
        <PresetButton
          label="Transport"
          className="bg-slate-500/40 text-slate-50 ring-white/20 hover:bg-slate-500/55"
          onClick={() =>
            onChange({
              frontBeam: 0,
              frontJack: 0.15,
              rearJack: 0.15,
              legs: 0,
              turretDeg: 0,
              lowerBoom: 0,
              upperBoom: 0,
              telescope: 0,
              basketRotDeg: 0,
              lift: 0,
              steeringDeg: 0,
              doorsOpen: 0,
              shutterOpen: 0,
            })
          }
        />
      </div>

      <SubAccordion label="Podpěry" open={sub === "legs"} onToggle={() => toggle("legs")}>
        <Slider
          label="Vysunutí"
          value={Math.round(pose.frontBeam * 100)}
          min={0}
          max={100}
          accent="#f59e0b"
          format={(v) => `${v} %`}
          onChange={(v) => {
            const frontBeam = v / 100;
            onChange({ frontBeam, legs: (frontBeam + pose.frontJack + pose.rearJack) / 3 });
          }}
        />
        <Slider
          label="Zapření vpředu"
          value={Math.round(pose.frontJack * 100)}
          min={0}
          max={100}
          accent="#f59e0b"
          format={(v) => `${v} %`}
          onChange={(v) => {
            const frontJack = v / 100;
            onChange({ frontJack, legs: (pose.frontBeam + frontJack + pose.rearJack) / 3 });
          }}
        />
        <Slider
          label="Zapření vzadu"
          value={Math.round(pose.rearJack * 100)}
          min={0}
          max={100}
          accent="#f59e0b"
          format={(v) => `${v} %`}
          onChange={(v) => {
            const rearJack = v / 100;
            onChange({ rearJack, legs: (pose.frontBeam + pose.frontJack + rearJack) / 3 });
          }}
        />
      </SubAccordion>

      <SubAccordion label="Rameno" open={sub === "boom"} onToggle={() => toggle("boom")}>
        <Slider
          label="Otoč"
          value={Math.round(pose.turretDeg)}
          min={-180}
          max={180}
          accent="#22c55e"
          format={(v) => `${v}°`}
          onChange={(turretDeg) => onChange({ turretDeg })}
        />
        <Slider
          label="Dolní rameno"
          value={Math.round(pose.lowerBoom * 100)}
          min={0}
          max={100}
          accent="#22c55e"
          format={(v) => `${v} %`}
          onChange={(v) => {
            const lowerBoom = v / 100;
            onChange({ lowerBoom, lift: (lowerBoom + pose.upperBoom) / 2 });
          }}
        />
        <Slider
          label="Horní rameno"
          value={Math.round(pose.upperBoom * 100)}
          min={0}
          max={100}
          accent="#22c55e"
          format={(v) => `${v} %`}
          onChange={(v) => {
            const upperBoom = v / 100;
            onChange({ upperBoom, lift: (pose.lowerBoom + upperBoom) / 2 });
          }}
        />
        <Slider
          label="Teleskop"
          value={Math.round(pose.telescope * 100)}
          min={0}
          max={100}
          accent="#22c55e"
          format={(v) => `${v} %`}
          onChange={(v) => onChange({ telescope: v / 100 })}
        />
        <Slider
          label="Rotace koše"
          value={Math.round(pose.basketRotDeg)}
          min={-65}
          max={65}
          accent="#22c55e"
          format={(v) => `${v}°`}
          onChange={(basketRotDeg) => onChange({ basketRotDeg })}
        />
      </SubAccordion>

      <SubAccordion label="Kabina" open={sub === "cabin"} onToggle={() => toggle("cabin")}>
        <Slider
          label="Řízení"
          value={Math.round(pose.steeringDeg)}
          min={-32}
          max={32}
          accent="#38bdf8"
          format={(v) => `${v}°`}
          onChange={(steeringDeg) => onChange({ steeringDeg })}
        />
        <Slider
          label="Dveře"
          value={Math.round(pose.doorsOpen * 100)}
          min={0}
          max={100}
          accent="#38bdf8"
          format={(v) => `${v} %`}
          onChange={(v) => onChange({ doorsOpen: v / 100 })}
        />
        {kind === "foton" && (
          <Slider
            label="Roleta skříně"
            value={Math.round(pose.shutterOpen * 100)}
            min={0}
            max={100}
            accent="#94a3b8"
            format={(v) => `${v} %`}
            onChange={(v) => onChange({ shutterOpen: v / 100 })}
          />
        )}
      </SubAccordion>
    </div>
  );
}

function CounterMenu({
  pose,
  onChange,
}: {
  pose: MachinePose;
  onChange: (patch: Partial<MachinePose>) => void;
}) {
  const options: { key: keyof MachinePose; label: string }[] = [
    { key: "counterPens", label: "Stojánek s propiskami" },
    { key: "counterBrochures", label: "Prospekty" },
    { key: "counterCards", label: "Vizitky" },
    { key: "counterCandy", label: "Mísa s bonbony" },
  ];

  return (
    <ul className="space-y-1">
      {options.map(({ key, label }) => {
        const on = Boolean(pose[key]);
        return (
          <li key={key}>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 text-[12px] hover:bg-white/10">
              <input
                type="checkbox"
                className="size-3.5 accent-sky-400"
                checked={on}
                onChange={() => onChange({ [key]: !on })}
                onPointerDown={(event) => event.stopPropagation()}
              />
              <span>{label}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

function DimensionsMenu({
  item,
  onChange,
}: {
  item: Exhibit;
  onChange: (patch: Partial<Pick<Exhibit, "w" | "d" | "h">>) => void;
}) {
  const mToMm = (m: number) => Math.round(m * 1000);
  const mmToM = (mm: number) => Math.max(1, mm) / 1000;

  return (
    <div className="space-y-2">
      <p className="text-[10px] text-white/45">Obálka v mm (X šířka, Y výška, Z hloubka)</p>
      {(
        [
          ["X", "w", item.w],
          ["Y", "h", item.h],
          ["Z", "d", item.d],
        ] as const
      ).map(([label, key, meters]) => (
        <label key={key} className="flex items-center gap-2 text-xs">
          <span className="w-4 font-semibold text-[#7eb6f0]">{label}</span>
          <input
            type="number"
            min={1}
            step={1}
            defaultValue={mToMm(meters)}
            key={`${key}-${mToMm(meters)}`}
            className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-right tabular-nums outline-none focus:border-[#1574d4]/60"
            onPointerDown={(event) => event.stopPropagation()}
            onBlur={(event) => {
              const n = Number(event.target.value);
              if (!Number.isFinite(n)) {
                event.target.value = String(mToMm(meters));
                return;
              }
              onChange({ [key]: mmToM(Math.round(n)) });
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") (event.target as HTMLInputElement).blur();
            }}
          />
          <span className="w-6 text-white/40">mm</span>
        </label>
      ))}
    </div>
  );
}

function AppearanceMenu({
  item,
  onChange,
}: {
  item: Exhibit;
  onChange: (appearanceId: string) => void;
}) {
  const current = item.appearanceId ?? DEFAULT_APPEARANCE_ID;
  return (
    <fieldset className="space-y-0.5">
      <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 hover:bg-white/10">
        <input
          type="radio"
          name={`appearance-menu-${item.id}`}
          checked={current === DEFAULT_APPEARANCE_ID}
          onChange={() => onChange(DEFAULT_APPEARANCE_ID)}
          onPointerDown={(event) => event.stopPropagation()}
        />
        <span className="text-[12px]">Výchozí</span>
      </label>
    </fieldset>
  );
}

function FigureAppearanceMenu({
  item,
  onPatch,
}: {
  item: Exhibit;
  onPatch: (patch: Partial<Exhibit>) => void;
}) {
  const gender = item.figureOutfit === 2 ? "woman" : "man";
  const pose = item.figurePose ?? "stand";

  return (
    <div className="space-y-3">
      <fieldset className="space-y-0.5">
        <div className="px-1.5 text-[10px] font-semibold text-white/50">Pohlaví</div>
        <RadioRow
          name={`fig-gender-${item.id}`}
          label="Muž"
          checked={gender === "man"}
          onChange={() => onPatch({ figureOutfit: 0 })}
        />
        <RadioRow
          name={`fig-gender-${item.id}`}
          label="Žena"
          checked={gender === "woman"}
          onChange={() => onPatch({ figureOutfit: 2 })}
        />
      </fieldset>
      <fieldset className="space-y-0.5">
        <div className="px-1.5 text-[10px] font-semibold text-white/50">Pozice</div>
        <RadioRow
          name={`fig-pose-${item.id}`}
          label="Stojící"
          checked={pose === "stand"}
          onChange={() => onPatch({ figurePose: "stand", h: gender === "woman" ? 1.84 : 1.78 })}
        />
        <RadioRow
          name={`fig-pose-${item.id}`}
          label="Sedící"
          checked={pose === "sit"}
          onChange={() => onPatch({ figurePose: "sit", h: 1.38 })}
        />
      </fieldset>
    </div>
  );
}

function RadioRow({
  name,
  label,
  checked,
  onChange,
}: {
  name: string;
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 hover:bg-white/10">
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        onPointerDown={(event) => event.stopPropagation()}
      />
      <span className="text-[12px]">{label}</span>
    </label>
  );
}

function PresetButton({
  label,
  className,
  onClick,
}: {
  label: string;
  className: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`min-w-0 flex-1 rounded-lg px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight ring-1 ${className}`}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      {label}
    </button>
  );
}
