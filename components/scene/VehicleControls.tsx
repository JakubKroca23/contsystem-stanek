"use client";

import type { MachinePose } from "@/lib/layout";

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
    <label className="block text-[13px] text-[#e8eef4]">
      <span className="flex justify-between gap-2 font-medium">
        <span>{label}</span>
        <span className="font-mono text-[12px] text-sky-300">{format(value)}</span>
      </span>
      <input
        className="mt-2 h-2.5 w-full cursor-pointer"
        style={{ accentColor: accent }}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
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

export function VehicleControlsPanel({
  itemId,
  name,
  pose,
  kind,
  footprintWarn,
  onPose,
}: {
  itemId: string;
  name: string;
  pose: MachinePose;
  kind: "goupil" | "foton";
  footprintWarn?: boolean;
  onPose: (id: string, patch: Partial<MachinePose>) => void;
}) {
  const patch = (p: Partial<MachinePose>) => onPose(itemId, p);

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <div className="shrink-0 border-b border-white/15 px-3 pb-2.5 pt-3">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/90">Ovládání vozidla</div>
        <div className="mt-0.5 truncate text-[14px] font-semibold tracking-tight text-white">{name}</div>
        {footprintWarn && (
          <p className="mt-2 text-xs font-medium text-[#f0b429]">Půdorys přesahuje plochu.</p>
        )}
      </div>

      <div className="flex shrink-0 gap-1.5 border-b border-white/10 px-2.5 py-2">
        <PresetButton
          label="Pracovní"
          className="bg-emerald-500/30 text-emerald-50 ring-emerald-400/40 hover:bg-emerald-500/45"
          onClick={() =>
            patch({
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
            patch({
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

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        <Slider
          label="Vysunutí podpěr"
          value={Math.round(pose.frontBeam * 100)}
          min={0}
          max={100}
          accent="#f59e0b"
          format={(v) => `${v} %`}
          onChange={(v) => {
            const frontBeam = v / 100;
            patch({ frontBeam, legs: (frontBeam + pose.frontJack + pose.rearJack) / 3 });
          }}
        />
        <Slider
          label="Zapření podpěr vpředu"
          value={Math.round(pose.frontJack * 100)}
          min={0}
          max={100}
          accent="#f59e0b"
          format={(v) => `${v} %`}
          onChange={(v) => {
            const frontJack = v / 100;
            patch({ frontJack, legs: (pose.frontBeam + frontJack + pose.rearJack) / 3 });
          }}
        />
        <Slider
          label="Zapření podpěr vzadu"
          value={Math.round(pose.rearJack * 100)}
          min={0}
          max={100}
          accent="#f59e0b"
          format={(v) => `${v} %`}
          onChange={(v) => {
            const rearJack = v / 100;
            patch({ rearJack, legs: (pose.frontBeam + pose.frontJack + rearJack) / 3 });
          }}
        />
        <Slider
          label="Otoč"
          value={Math.round(pose.turretDeg)}
          min={-180}
          max={180}
          accent="#22c55e"
          format={(v) => `${v}°`}
          onChange={(turretDeg) => patch({ turretDeg })}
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
            patch({ lowerBoom, lift: (lowerBoom + pose.upperBoom) / 2 });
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
            patch({ upperBoom, lift: (pose.lowerBoom + upperBoom) / 2 });
          }}
        />
        <Slider
          label="Teleskop"
          value={Math.round(pose.telescope * 100)}
          min={0}
          max={100}
          accent="#22c55e"
          format={(v) => `${v} %`}
          onChange={(v) => patch({ telescope: v / 100 })}
        />
        <Slider
          label="Rotace koše"
          value={Math.round(pose.basketRotDeg)}
          min={-65}
          max={65}
          accent="#22c55e"
          format={(v) => `${v}°`}
          onChange={(basketRotDeg) => patch({ basketRotDeg })}
        />
        <Slider
          label="Řízení"
          value={Math.round(pose.steeringDeg)}
          min={-32}
          max={32}
          accent="#38bdf8"
          format={(v) => `${v}°`}
          onChange={(steeringDeg) => patch({ steeringDeg })}
        />
        <Slider
          label="Dveře"
          value={Math.round(pose.doorsOpen * 100)}
          min={0}
          max={100}
          accent="#38bdf8"
          format={(v) => `${v} %`}
          onChange={(v) => patch({ doorsOpen: v / 100 })}
        />
        {kind === "foton" && (
          <Slider
            label="Roleta skříně"
            value={Math.round(pose.shutterOpen * 100)}
            min={0}
            max={100}
            accent="#94a3b8"
            format={(v) => `${v} %`}
            onChange={(v) => patch({ shutterOpen: v / 100 })}
          />
        )}
      </div>
    </div>
  );
}
