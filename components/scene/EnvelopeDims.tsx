"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  buildDimensionGroup,
  disposeCadRoot,
  footprintDims,
  type DimLine,
} from "@/lib/cad/dimensions";
import {
  boothAabbOutside,
  boothAabbOverflow,
  computeBoothAabb,
  computeLocalAabb,
  type BoothAabb,
} from "@/lib/cad/mesh-bounds";
import { BOOTH_D, BOOTH_W, type BoothShift, type DimensionsMode } from "@/lib/layout";

const OVER_EPS = 0.04;

function overflowLinesFromAabb(aabb: BoothAabb): DimLine[] {
  const over = boothAabbOverflow(aabb);
  const y = 0.09;
  const tick = 0.28;
  const midZ = (aabb.minZ + aabb.maxZ) / 2;
  const midX = (aabb.minX + aabb.maxX) / 2;
  const lines: DimLine[] = [];

  if (over.right > OVER_EPS) {
    lines.push({
      p1: new THREE.Vector3(BOOTH_W, y, midZ),
      p2: new THREE.Vector3(aabb.maxX, y, midZ),
      ext1: new THREE.Vector3(BOOTH_W, y, midZ - tick),
      ext2: new THREE.Vector3(aabb.maxX, y, midZ - tick),
      mm: `${Math.round(over.right * 1000)} mm`,
      warn: true,
    });
  }
  if (over.left > OVER_EPS) {
    lines.push({
      p1: new THREE.Vector3(0, y, midZ),
      p2: new THREE.Vector3(aabb.minX, y, midZ),
      ext1: new THREE.Vector3(0, y, midZ + tick),
      ext2: new THREE.Vector3(aabb.minX, y, midZ + tick),
      mm: `${Math.round(over.left * 1000)} mm`,
      warn: true,
    });
  }
  if (over.front > OVER_EPS) {
    lines.push({
      p1: new THREE.Vector3(midX, y, BOOTH_D),
      p2: new THREE.Vector3(midX, y, aabb.maxZ),
      ext1: new THREE.Vector3(midX - tick, y, BOOTH_D),
      ext2: new THREE.Vector3(midX - tick, y, aabb.maxZ),
      mm: `${Math.round(over.front * 1000)} mm`,
      warn: true,
    });
  }
  if (over.back > OVER_EPS) {
    lines.push({
      p1: new THREE.Vector3(midX, y, 0),
      p2: new THREE.Vector3(midX, y, aabb.minZ),
      ext1: new THREE.Vector3(midX + tick, y, 0),
      ext2: new THREE.Vector3(midX + tick, y, aabb.minZ),
      mm: `${Math.round(over.back * 1000)} mm`,
      warn: true,
    });
  }
  return lines;
}

function aabbKey(a: BoothAabb) {
  return [a.minX, a.maxX, a.minZ, a.maxZ, a.minY, a.maxY].map((v) => v.toFixed(3)).join("|");
}

/** W×D×H ze skutečného 3D modelu (lokál pose group = parent objectRef). */
export function EnvelopeDims({
  objectRef,
  selected,
  mode,
}: {
  objectRef: RefObject<THREE.Object3D | null>;
  selected: boolean;
  mode: DimensionsMode;
}) {
  const show = mode === "all" || (mode === "auto" && selected);
  const [key, setKey] = useState("");
  const groupRef = useRef<THREE.Group | null>(null);

  useFrame(() => {
    if (!show) {
      if (groupRef.current) {
        disposeCadRoot(groupRef.current);
        groupRef.current = null;
        if (key) setKey("");
      }
      return;
    }
    const root = objectRef.current;
    const frame = root?.parent ?? null;
    const local = computeLocalAabb(root, frame);
    if (!local) return;
    const w = local.maxX - local.minX;
    const d = local.maxZ - local.minZ;
    const h = local.maxY - local.minY;
    if (w < 1e-4 || d < 1e-4 || h < 1e-4) return;
    const cx = (local.minX + local.maxX) / 2;
    const cz = (local.minZ + local.maxZ) / 2;
    const next = `${w.toFixed(3)}|${d.toFixed(3)}|${h.toFixed(3)}|${cx.toFixed(3)}|${cz.toFixed(3)}|${local.minY.toFixed(3)}`;
    if (next === key && groupRef.current) return;

    if (groupRef.current) disposeCadRoot(groupRef.current);
    const dims = buildDimensionGroup(footprintDims(w, d, h), true);
    dims.position.set(cx, Math.max(0, local.minY), cz);
    groupRef.current = dims;
    setKey(next);
  });

  useEffect(() => {
    return () => {
      if (groupRef.current) disposeCadRoot(groupRef.current);
      groupRef.current = null;
    };
  }, []);

  if (!show || !groupRef.current) return null;
  return <primitive object={groupRef.current} />;
}

function MeshFootprintOutline({ aabb, warn }: { aabb: BoothAabb; warn: boolean }) {
  const geom = useMemo(() => {
    const y = 0.06;
    const { minX, maxX, minZ, maxZ } = aabb;
    const pts = new Float32Array([
      minX, y, minZ, maxX, y, minZ,
      maxX, y, minZ, maxX, y, maxZ,
      maxX, y, maxZ, minX, y, maxZ,
      minX, y, maxZ, minX, y, minZ,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    return g;
  }, [aabb.minX, aabb.maxX, aabb.minZ, aabb.maxZ]);

  useEffect(() => () => geom.dispose(), [geom]);

  return (
    <lineSegments geometry={geom} raycast={() => null}>
      <lineBasicMaterial
        color={warn ? "#f59e0b" : "#38bdf8"}
        transparent
        opacity={0.9}
        depthTest={false}
      />
    </lineSegments>
  );
}

/** Přesah ze skutečného mesh AABB vs stánek — živě (rameno, podpěry). */
export function OverflowDims({
  objectRef,
  boothShift,
  selected,
  mode,
}: {
  objectRef: RefObject<THREE.Object3D | null>;
  boothShift: BoothShift;
  selected: boolean;
  mode: DimensionsMode;
}) {
  const show = mode === "all" || (mode === "auto" && selected);
  const [aabb, setAabb] = useState<BoothAabb | null>(null);
  const [dimKey, setDimKey] = useState("");
  const groupRef = useRef<THREE.Group | null>(null);
  const lastKey = useRef("");

  useFrame(() => {
    if (!show) {
      if (groupRef.current) {
        disposeCadRoot(groupRef.current);
        groupRef.current = null;
      }
      if (lastKey.current) {
        lastKey.current = "";
        setAabb(null);
        setDimKey("");
      }
      return;
    }
    const next = computeBoothAabb(objectRef.current, boothShift);
    if (!next) return;
    const k = aabbKey(next);
    if (k === lastKey.current && groupRef.current) return;
    lastKey.current = k;
    setAabb(next);

    if (groupRef.current) disposeCadRoot(groupRef.current);
    const lines = overflowLinesFromAabb(next);
    groupRef.current = lines.length ? buildDimensionGroup(lines, true) : null;
    setDimKey(`${k}:${lines.length}`);
  });

  useEffect(() => {
    return () => {
      if (groupRef.current) disposeCadRoot(groupRef.current);
      groupRef.current = null;
    };
  }, []);

  if (!show || !aabb) return null;
  const warn = boothAabbOutside(aabb, OVER_EPS);

  return (
    <>
      <MeshFootprintOutline aabb={aabb} warn={warn} />
      {groupRef.current ? <primitive key={dimKey} object={groupRef.current} /> : null}
    </>
  );
}
