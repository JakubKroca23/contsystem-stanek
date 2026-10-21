"use client";

import { useRef, type MutableRefObject, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

export type RemotePoseTarget = { x: number; z: number; rot: number };

function lerpAngleDeg(current: number, target: number, alpha: number) {
  let delta = ((target - current + 540) % 360) - 180;
  return current + delta * alpha;
}

/** Lerpuje group k remote cíli; při localSelected bere React props (x/z/rot). */
export function RemotePoseLerp({
  itemId,
  x,
  z,
  rot,
  localSelected,
  remoteTargets,
  children,
}: {
  itemId: string;
  x: number;
  z: number;
  rot: number;
  localSelected: boolean;
  remoteTargets: MutableRefObject<Record<string, RemotePoseTarget>>;
  children: ReactNode;
}) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;

    if (localSelected) {
      delete remoteTargets.current[itemId];
      group.position.set(x, 0, z);
      group.rotation.y = (rot * Math.PI) / 180;
      return;
    }

    const target = remoteTargets.current[itemId];
    if (!target) {
      group.position.set(x, 0, z);
      group.rotation.y = (rot * Math.PI) / 180;
      return;
    }

    group.position.x = THREE.MathUtils.lerp(group.position.x, target.x, 0.35);
    group.position.z = THREE.MathUtils.lerp(group.position.z, target.z, 0.35);
    const currentDeg = (group.rotation.y * 180) / Math.PI;
    const nextDeg = lerpAngleDeg(currentDeg, target.rot, 0.35);
    group.rotation.y = (nextDeg * Math.PI) / 180;
  });

  return (
    <group ref={groupRef} position={[x, 0, z]} rotation={[0, (rot * Math.PI) / 180, 0]}>
      {children}
    </group>
  );
}
