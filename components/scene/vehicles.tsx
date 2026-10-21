"use client";

import type { MachinePose } from "@/lib/layout";
import { CadGoupil, CadRanger } from "./CadVehicle";

/** Goupil G6 + COMET — portovaný CAD model včetně kinematiky. */
export function Goupil({ pose, selected }: { pose: MachinePose; selected?: boolean }) {
  return <CadGoupil pose={pose} selected={selected} />;
}

/** Ford Ranger / Foton X4-14 + CO.ME.T. 14m — portovaný CAD model. */
export function Foton({ pose, selected }: { pose: MachinePose; selected?: boolean }) {
  return <CadRanger pose={pose} selected={selected} />;
}
