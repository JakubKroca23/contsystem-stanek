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

export function CadGoupil({ pose, selected }: { pose: MachinePose; selected?: boolean }) {
  return <CadVehicle factory={createGoupilCad as () => CadHandle} pose={pose} selected={selected} />;
}

export function CadRanger({ pose, selected }: { pose: MachinePose; selected?: boolean }) {
  return <CadVehicle factory={createRangerCad as () => CadHandle} pose={pose} selected={selected} />;
}

function CadVehicle({
  factory,
  pose,
  selected,
}: {
  factory: () => CadHandle;
  pose: MachinePose;
  selected?: boolean;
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
      showDimensions: selectedRef.current,
    });
  });

  return (
    <group rotation={[0, CAD_YAW, 0]}>
      <primitive object={handle.root} />
    </group>
  );
}
