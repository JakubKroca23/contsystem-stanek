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
  footprintOverflow,
  footprintWorldCorners,
  type DimensionsMode,
  type Exhibit,
} from "@/lib/layout";

function hasOverflow(o: ReturnType<typeof footprintOverflow>) {
  return o.left > 0.04 || o.right > 0.04 || o.front > 0.04 || o.back > 0.04;
}

/** Celková obálka W×D×H v lokálu objektu (parent = RemotePoseLerp). */
export function EnvelopeDims({
  item,
  selected,
  mode,
}: {
  item: Exhibit;
  selected: boolean;
  mode: DimensionsMode;
}) {
  const showEnvelope = mode === "all" || (mode === "auto" && selected);

  const group = useMemo(() => {
    if (!showEnvelope) return null;
    return buildDimensionGroup(footprintDims(item.w, item.d, item.h), true);
  }, [item.w, item.d, item.h, showEnvelope]);

  useEffect(() => {
    if (!group) return;
    return () => disposeCadRoot(group);
  }, [group]);

  if (!group) return null;
  return <primitive object={group} />;
}

function boothOverflowLines(item: Exhibit): DimLine[] {
  const over = footprintOverflow(item);
  if (!hasOverflow(over)) return [];

  const corners = footprintWorldCorners(item);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of corners) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const midZ = (minZ + maxZ) / 2;
  const midX = (minX + maxX) / 2;
  const y = 0.08;
  const lines: DimLine[] = [];

  if (over.right > 0.04) {
    lines.push({
      p1: new THREE.Vector3(BOOTH_W, y, midZ),
      p2: new THREE.Vector3(maxX, y, midZ),
      ext1: new THREE.Vector3(BOOTH_W, y, midZ - 0.25),
      ext2: new THREE.Vector3(maxX, y, midZ - 0.25),
      mm: `přesah ${Math.round(over.right * 1000)} mm`,
      warn: true,
    });
  }
  if (over.left > 0.04) {
    lines.push({
      p1: new THREE.Vector3(0, y, midZ),
      p2: new THREE.Vector3(minX, y, midZ),
      ext1: new THREE.Vector3(0, y, midZ + 0.25),
      ext2: new THREE.Vector3(minX, y, midZ + 0.25),
      mm: `přesah ${Math.round(over.left * 1000)} mm`,
      warn: true,
    });
  }
  if (over.front > 0.04) {
    lines.push({
      p1: new THREE.Vector3(midX, y, BOOTH_D),
      p2: new THREE.Vector3(midX, y, maxZ),
      ext1: new THREE.Vector3(midX - 0.25, y, BOOTH_D),
      ext2: new THREE.Vector3(midX - 0.25, y, maxZ),
      mm: `přesah ${Math.round(over.front * 1000)} mm`,
      warn: true,
    });
  }
  if (over.back > 0.04) {
    lines.push({
      p1: new THREE.Vector3(midX, y, 0),
      p2: new THREE.Vector3(midX, y, minZ),
      ext1: new THREE.Vector3(midX + 0.25, y, 0),
      ext2: new THREE.Vector3(midX + 0.25, y, minZ),
      mm: `přesah ${Math.round(over.back * 1000)} mm`,
      warn: true,
    });
  }
  return lines;
}

/** Přesahy přes stánek ve stánkových souřadnicích. */
export function OverflowDims({
  item,
  selected,
  mode,
}: {
  item: Exhibit;
  selected: boolean;
  mode: DimensionsMode;
}) {
  const show = mode === "all" || (mode === "auto" && selected);

  const group = useMemo(() => {
    if (!show) return null;
    const lines = boothOverflowLines(item);
    if (!lines.length) return null;
    return buildDimensionGroup(lines, true);
  }, [item.x, item.z, item.rot, item.w, item.d, show]);

  useEffect(() => {
    if (!group) return;
    return () => disposeCadRoot(group);
  }, [group]);

  if (!group) return null;
  return <primitive object={group} />;
}
