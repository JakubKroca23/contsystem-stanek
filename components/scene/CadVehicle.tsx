"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { MachinePose } from "@/lib/layout";
import { createGoupilCad } from "@/lib/vehicles/goupil-cad";
import { createRangerCad } from "@/lib/vehicles/ranger-cad";

type CadHandle = {
  root: THREE.Object3D;
  tick: (dt: number, pose: MachinePose) => void;
  dispose: () => void;
};

/** CAD faces +X; booth local +Z is forward — yaw −90°. */
const CAD_YAW = -Math.PI / 2;

/**
 * Posun podél CAD +X, aby geometrický střed délky seděl v originu.
 * (Jinak obálka přesahuje před nárazník / za zadek.)
 */
const GOUPIL_CENTER_X = -((2.311 + -2.817) / 2); // +0.253
const RANGER_CENTER_X = -((2.515 + -2.762) / 2); // +0.1235

export function CadGoupil({ pose, selected }: { pose: MachinePose; selected?: boolean }) {
  return (
    <CadVehicle
      factory={createGoupilCad as () => CadHandle}
      pose={pose}
      selected={selected}
      centerX={GOUPIL_CENTER_X}
    />
  );
}

export function CadRanger({ pose, selected }: { pose: MachinePose; selected?: boolean }) {
  return (
    <CadVehicle
      factory={createRangerCad as () => CadHandle}
      pose={pose}
      selected={selected}
      centerX={RANGER_CENTER_X}
    />
  );
}

function CadVehicle({
  factory,
  pose,
  selected,
  centerX = 0,
}: {
  factory: () => CadHandle;
  pose: MachinePose;
  selected?: boolean;
  centerX?: number;
}) {
  const poseRef = useRef(pose);
  const selectedRef = useRef(!!selected);
  poseRef.current = pose;
  selectedRef.current = !!selected;

  const handle = useMemo(() => factory(), [factory]);

  useEffect(() => {
    return () => handle.dispose();
  }, [handle]);

  useFrame((_, dt) => {
    handle.tick(Math.min(dt, 0.05), {
      ...poseRef.current,
      showDimensions: false,
    });
  });

  return (
    <group rotation={[0, CAD_YAW, 0]}>
      <group position={[centerX, 0, 0]}>
        <primitive object={handle.root} />
      </group>
    </group>
  );
}
