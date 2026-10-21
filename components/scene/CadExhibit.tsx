"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import type { CadHandle } from "@/lib/cad/types";
import { createTableCad, createChairCad, createCounterCad, createStoolCad } from "@/lib/cad/furniture-cad";
import { createFigureCad, type FigureOptions } from "@/lib/cad/figure-cad";
import { createPalletForksCad } from "@/lib/cad/pallet-cad";
import type { MachinePose } from "@/lib/layout";
import { publicPath } from "@/lib/public-path";
import { CounterDesktopProps } from "./CounterDesktopProps";

export { CadFlagContsystem, CadFlagComet } from "./FlagGlb";

const COUNTER_LOGO = publicPath("/brand/contsystem-group-logo-light.png");

function CadObject({ factory, selected }: { factory: () => CadHandle; selected?: boolean }) {
  const selectedRef = useRef(!!selected);
  selectedRef.current = !!selected;

  const handle = useMemo(() => factory(), [factory]);

  useEffect(() => {
    return () => handle.dispose();
  }, [handle]);

  useFrame(() => {
    handle.setShowDimensions(selectedRef.current);
  });

  return <primitive object={handle.root} />;
}

export function CadRoundTable({ selected }: { selected?: boolean }) {
  return <CadObject factory={createTableCad} selected={selected} />;
}

export function CadMetalChair({ selected }: { selected?: boolean }) {
  return <CadObject factory={createChairCad} selected={selected} />;
}

export function CadCounter({ pose, selected }: { pose: MachinePose; selected?: boolean }) {
  const logo = useTexture(COUNTER_LOGO);
  return (
    <group>
      <CadObject factory={createCounterCad} selected={selected} />
      <mesh position={[0, 0.72, 0.255]} castShadow>
        <planeGeometry args={[0.78, 0.31]} />
        <meshStandardMaterial map={logo} transparent roughness={0.55} metalness={0.05} />
      </mesh>
      <CounterDesktopProps pose={pose} />
    </group>
  );
}

export function CadBarStool({ selected }: { selected?: boolean }) {
  return <CadObject factory={createStoolCad} selected={selected} />;
}

export function CadFigure({
  selected,
  figurePose,
  figureOutfit,
}: {
  selected?: boolean;
  figurePose?: FigureOptions["pose"];
  figureOutfit?: FigureOptions["outfit"];
}) {
  const factory = useMemo(
    () => () => createFigureCad({ pose: figurePose, outfit: figureOutfit }),
    [figurePose, figureOutfit],
  );
  return <CadObject factory={factory} selected={selected} />;
}

export function CadPalletForks({ selected }: { selected?: boolean }) {
  return <CadObject factory={createPalletForksCad} selected={selected} />;
}
