"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  buildDimensionGroup,
  disposeCadRoot,
  footprintDims,
  type DimLine,
} from "@/lib/cad/dimensions";
import {
  BOOTH_D,
  BOOTH_W,
  exhibitFootprint,
  footprintOverflow,
  footprintWorldCorners,
  type DimensionsMode,
  type Exhibit,
  type MachinePose,
} from "@/lib/layout";

const OVER_EPS = 0.04;

function hasOverflow(o: ReturnType<typeof footprintOverflow>) {
  return o.left > OVER_EPS || o.right > OVER_EPS || o.front > OVER_EPS || o.back > OVER_EPS;
}

function footprintItem(item: Exhibit, pose: MachinePose | undefined) {
  const fp = exhibitFootprint(item, pose);
  return { ...item, w: fp.w, d: fp.d, h: fp.h };
}

/** Celková obálka W×D×H v lokálu objektu (parent = RemotePoseLerp). */
export function EnvelopeDims({
  item,
  pose,
  selected,
  mode,
}: {
  item: Exhibit;
  pose: MachinePose;
  selected: boolean;
  mode: DimensionsMode;
}) {
  const showEnvelope = mode === "all" || (mode === "auto" && selected);
  const fp = exhibitFootprint(item, pose);

  const group = useMemo(() => {
    if (!showEnvelope) return null;
    return buildDimensionGroup(footprintDims(fp.w, fp.d, fp.h), true);
  }, [fp.w, fp.d, fp.h, showEnvelope]);

  useEffect(() => {
    if (!group) return;
    return () => disposeCadRoot(group);
  }, [group]);

  if (!group) return null;
  return <primitive object={group} />;
}

/**
 * Kóty přesahu: osa stánku, krátký úsek od hranice stánku k extrémnímu rohu AABB.
 */
function boothOverflowLines(item: Exhibit): DimLine[] {
  const over = footprintOverflow(item);
  if (!hasOverflow(over)) return [];

  const corners = footprintWorldCorners(item);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let atMaxX = corners[0]!;
  let atMinX = corners[0]!;
  let atMaxZ = corners[0]!;
  let atMinZ = corners[0]!;
  for (const p of corners) {
    if (p.x >= maxX) {
      maxX = p.x;
      atMaxX = p;
    }
    if (p.x <= minX) {
      minX = p.x;
      atMinX = p;
    }
    if (p.z >= maxZ) {
      maxZ = p.z;
      atMaxZ = p;
    }
    if (p.z <= minZ) {
      minZ = p.z;
      atMinZ = p;
    }
  }

  const y = 0.07;
  const tick = 0.22;
  const lines: DimLine[] = [];

  if (over.right > OVER_EPS) {
    const z = atMaxX.z;
    lines.push({
      p1: new THREE.Vector3(BOOTH_W, y, z),
      p2: new THREE.Vector3(maxX, y, z),
      ext1: new THREE.Vector3(BOOTH_W, y, z + tick),
      ext2: new THREE.Vector3(maxX, y, z + tick),
      mm: `přesah ${Math.round(over.right * 1000)} mm`,
      warn: true,
    });
  }
  if (over.left > OVER_EPS) {
    const z = atMinX.z;
    lines.push({
      p1: new THREE.Vector3(0, y, z),
      p2: new THREE.Vector3(minX, y, z),
      ext1: new THREE.Vector3(0, y, z + tick),
      ext2: new THREE.Vector3(minX, y, z + tick),
      mm: `přesah ${Math.round(over.left * 1000)} mm`,
      warn: true,
    });
  }
  if (over.front > OVER_EPS) {
    const x = atMaxZ.x;
    lines.push({
      p1: new THREE.Vector3(x, y, BOOTH_D),
      p2: new THREE.Vector3(x, y, maxZ),
      ext1: new THREE.Vector3(x - tick, y, BOOTH_D),
      ext2: new THREE.Vector3(x - tick, y, maxZ),
      mm: `přesah ${Math.round(over.front * 1000)} mm`,
      warn: true,
    });
  }
  if (over.back > OVER_EPS) {
    const x = atMinZ.x;
    lines.push({
      p1: new THREE.Vector3(x, y, 0),
      p2: new THREE.Vector3(x, y, minZ),
      ext1: new THREE.Vector3(x + tick, y, 0),
      ext2: new THREE.Vector3(x + tick, y, minZ),
      mm: `přesah ${Math.round(over.back * 1000)} mm`,
      warn: true,
    });
  }
  return lines;
}

/** Přesahy přes stánek ve stánkových souřadnicích. */
export function OverflowDims({
  item,
  pose,
  selected,
  mode,
}: {
  item: Exhibit;
  pose: MachinePose;
  selected: boolean;
  mode: DimensionsMode;
}) {
  const show = mode === "all" || (mode === "auto" && selected);
  const sized = footprintItem(item, pose);

  const group = useMemo(() => {
    if (!show) return null;
    const lines = boothOverflowLines(sized);
    if (!lines.length) return null;
    return buildDimensionGroup(lines, true);
  }, [sized.x, sized.z, sized.rot, sized.w, sized.d, show]);

  useEffect(() => {
    if (!group) return;
    return () => disposeCadRoot(group);
  }, [group]);

  if (!group) return null;
  return <primitive object={group} />;
}
