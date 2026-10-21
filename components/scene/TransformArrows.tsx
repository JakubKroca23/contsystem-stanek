"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { beginSceneDrag, endSceneDrag } from "./scene-drag";

const RED = "#e11d2e";

/** Klasická zahnutá šipka: konstantní tělo + trojúhelníkové hroty (ne špička). */
function buildArrowGeometry(r: number, start: number, sweep: number) {
  const half = 0.1;
  const headLen = 0.48;
  const headHalf = 0.28;
  const end = start + sweep;
  const segs = 32;

  // body only (shortened so heads sit on ends)
  const bodyStart = start + 0.12;
  const bodyEnd = end - 0.12;
  const bodySweep = bodyEnd - bodyStart;

  const pts: number[] = [];
  const idx: number[] = [];

  const pushRing = (a: number, outR: number, inR: number) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    // XZ plane directly
    pts.push(s * outR, 0.04, c * outR);
    pts.push(s * inR, 0.04, c * inR);
  };

  for (let i = 0; i <= segs; i += 1) {
    const a = bodyStart + (bodySweep * i) / segs;
    pushRing(a, r + half, r - half);
  }
  for (let i = 0; i < segs; i += 1) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const body = new THREE.BufferGeometry();
  body.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  body.setIndex(idx);
  body.computeVertexNormals();

  // Arrowhead helper: triangle in XZ at angle `a`, pointing along +tangent (or -)
  const headGeo = (a: number, dir: 1 | -1) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    // center on arc
    const cx = s * r;
    const cz = c * r;
    // tangent (increasing a): (cos, -sin) in (x,z)
    const tx = c * dir;
    const tz = -s * dir;
    // normal (outward radial): (s, c)
    const nx = s;
    const nz = c;
    const tipX = cx + tx * headLen;
    const tipZ = cz + tz * headLen;
    const b1x = cx - nx * headHalf - tx * 0.05;
    const b1z = cz - nz * headHalf - tz * 0.05;
    const b2x = cx + nx * headHalf - tx * 0.05;
    const b2z = cz + nz * headHalf - tz * 0.05;
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([tipX, 0.05, tipZ, b1x, 0.05, b1z, b2x, 0.05, b2z], 3),
    );
    g.computeVertexNormals();
    return g;
  };

  return {
    body,
    headA: headGeo(bodyStart, -1),
    headB: headGeo(bodyEnd, 1),
  };
}

function CurvedArrow({
  r,
  start,
  sweep,
  onNudge,
  onDragging,
}: {
  r: number;
  start: number;
  sweep: number;
  onNudge: (dx: number, dz: number, dRot: number) => void;
  onDragging: (active: boolean) => void;
}) {
  const parts = useMemo(() => buildArrowGeometry(r, start, sweep), [r, start, sweep]);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: RED,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const hot = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#2f8fff",
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const [hover, setHover] = useState(false);
  const drag = useRef<{ x: number; pointerId: number } | null>(null);
  const stopDragRef = useRef<(() => void) | null>(null);
  const onNudgeRef = useRef(onNudge);
  const onDraggingRef = useRef(onDragging);
  const hoverRef = useRef(hover);
  const { controls } = useThree();

  useEffect(() => {
    onNudgeRef.current = onNudge;
    onDraggingRef.current = onDragging;
    hoverRef.current = hover;
  });

  const setOrbit = (on: boolean) => {
    const orbit = controls as { enabled?: boolean } | null;
    if (orbit && typeof orbit.enabled === "boolean") orbit.enabled = on;
  };

  useEffect(() => () => stopDragRef.current?.(), []);

  const onPointerDown = (event: ThreeEvent<PointerEvent>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    if (drag.current) return;
    const pointerId = event.pointerId;
    drag.current = { x: event.clientX, pointerId };
    beginSceneDrag();
    onDragging(true);
    setOrbit(false);
    document.body.style.cursor = "grabbing";

    const onMove = (ev: PointerEvent) => {
      const state = drag.current;
      if (!state || ev.pointerId !== pointerId) return;
      const dx = ev.clientX - state.x;
      drag.current = { x: ev.clientX, pointerId };
      if (Math.abs(dx) > 0) onNudgeRef.current(0, 0, dx * 0.4);
    };
    const end = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      stopDragRef.current = null;
      if (!drag.current) return;
      drag.current = null;
      endSceneDrag();
      onDraggingRef.current(false);
      setOrbit(true);
      document.body.style.cursor = hoverRef.current ? "grab" : "";
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      end();
    };
    stopDragRef.current = end;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const m = hover ? hot : mat;
  const mid = start + sweep / 2;
  const hitR = r;
  const hitW = sweep * r * 1.25;
  const hitD = 0.7;
  const y = hover ? 0.07 : 0.04;

  return (
    <group scale={hover ? 1.08 : 1}>
      <mesh geometry={parts.body} material={m} position={[0, hover ? 0.02 : 0, 0]} />
      <mesh geometry={parts.headA} material={m} position={[0, hover ? 0.02 : 0, 0]} />
      <mesh geometry={parts.headB} material={m} position={[0, hover ? 0.02 : 0, 0]} />
      {/* Širší hit box na oblouku — hover = modrá šipka */}
      <mesh
        position={[Math.sin(mid) * hitR, y, Math.cos(mid) * hitR]}
        rotation={[0, mid, 0]}
        visible={false}
        onPointerDown={onPointerDown}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          if (!drag.current) document.body.style.cursor = "grab";
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHover(false);
          if (!drag.current) document.body.style.cursor = "";
        }}
      >
        <boxGeometry args={[hitW, 0.28, hitD]} />
      </mesh>
    </group>
  );
}

/** Dvě červené 2D šipky těsně kolem vozidla. */
export function TransformArrows({
  w,
  d,
  onNudge,
}: {
  w: number;
  d: number;
  rotDeg?: number;
  onNudge: (dx: number, dz: number, dRot: number) => void;
}) {
  const onDragging = (_active: boolean) => {
    /* orbit handled inside CurvedArrow */
  };

  const r = Math.max(d, w) / 2 + 0.4;
  const sweep = 1.1;

  return (
    <group>
      <CurvedArrow r={r} start={-sweep / 2} sweep={sweep} onNudge={onNudge} onDragging={onDragging} />
      <CurvedArrow
        r={r}
        start={Math.PI - sweep / 2}
        sweep={sweep}
        onNudge={onNudge}
        onDragging={onDragging}
      />
    </group>
  );
}
