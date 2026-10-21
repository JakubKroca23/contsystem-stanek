"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

type OrbitLike = {
  target: THREE.Vector3;
  zoomToCursor: boolean;
  dollyIn: (scale: number) => void;
  dollyOut: (scale: number) => void;
  update: () => void;
  _dollyIn?: (scale: number) => void;
  _dollyOut?: (scale: number) => void;
  _updateZoomParameters?: (x: number, y: number) => void;
};

function distanceFactor(dist: number, minDistance: number, maxDistance: number) {
  const span = Math.max(1e-6, maxDistance - minDistance);
  const t = THREE.MathUtils.clamp((dist - minDistance) / span, 0, 1);
  return THREE.MathUtils.lerp(0.28, 0.72, t * t * (3 - 2 * t));
}

/**
 * Zoom kolečkem / pinch ke kurzoru — jemný, vyhlazený; oddalování pomalejší než přibližování.
 * OrbitControls.enableZoom musí být false.
 */
export function DistanceAwareZoom({
  minDistance,
  maxDistance,
}: {
  minDistance: number;
  maxDistance: number;
}) {
  const { gl, camera, controls } = useThree();
  /** Kladné = oddálit, záporné = přiblížit (akumulovaný „tick“). */
  const pending = useRef(0);
  const lastCursor = useRef({ x: 0, y: 0 });
  const pinchRef = useRef<{ idA: number; idB: number; startDist: number } | null>(null);
  const activePointers = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = "none";

    const enqueueZoom = (deltaSign: number, magnitude: number, clientX: number, clientY: number) => {
      lastCursor.current = { x: clientX, y: clientY };
      const orbit = controls as OrbitLike | null;
      const dist = orbit ? camera.position.distanceTo(orbit.target) : camera.position.length();
      const nearFar = distanceFactor(dist, minDistance, maxDistance);
      const outFactor = deltaSign > 0 ? 0.58 : 1;
      const tick = deltaSign * nearFar * outFactor * magnitude;
      pending.current = THREE.MathUtils.clamp(pending.current + tick, -2.4, 2.4);
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const raw = Math.abs(event.deltaY);
      const normalized =
        event.deltaMode === 1 ? raw * 16 : event.deltaMode === 2 ? raw * 32 : raw;
      enqueueZoom(Math.sign(event.deltaY) || 1, normalized * 0.0042, event.clientX, event.clientY);
    };

    const syncPinch = () => {
      const pts = [...activePointers.current.values()];
      if (pts.length !== 2) {
        pinchRef.current = null;
        return;
      }
      const [a, b] = pts;
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const midX = (a!.x + b!.x) / 2;
      const midY = (a!.y + b!.y) / 2;
      const pinch = pinchRef.current;
      if (!pinch || pinch.idA === -1) {
        const ids = [...activePointers.current.keys()];
        pinchRef.current = { idA: ids[0]!, idB: ids[1]!, startDist: dist };
        return;
      }
      if (pinch.startDist < 8) {
        pinch.startDist = dist;
        return;
      }
      const ratio = dist / pinch.startDist;
      // ratio > 1 = prsty od sebe = přiblížit (záporný tick jako wheel nahoru)
      const delta = (1 - ratio) * 1.35;
      if (Math.abs(delta) > 0.002) {
        enqueueZoom(Math.sign(delta) || 1, Math.abs(delta), midX, midY);
        pinch.startDist = dist;
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      activePointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activePointers.current.size === 2) {
        const ids = [...activePointers.current.keys()];
        const pts = [...activePointers.current.values()];
        pinchRef.current = {
          idA: ids[0]!,
          idB: ids[1]!,
          startDist: Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y),
        };
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      if (!activePointers.current.has(event.pointerId)) return;
      activePointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activePointers.current.size === 2) {
        event.preventDefault();
        syncPinch();
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      activePointers.current.delete(event.pointerId);
      if (activePointers.current.size < 2) pinchRef.current = null;
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onPointerDown, { passive: true });
    el.addEventListener("pointermove", onPointerMove, { passive: false });
    el.addEventListener("pointerup", onPointerUp, { passive: true });
    el.addEventListener("pointercancel", onPointerUp, { passive: true });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerUp);
    };
  }, [gl, camera, controls, minDistance, maxDistance]);

  useFrame((_, delta) => {
    const orbit = controls as OrbitLike | null;
    if (!orbit || typeof orbit.update !== "function") return;
    if (Math.abs(pending.current) < 1e-5) {
      pending.current = 0;
      return;
    }

    const smooth = 1 - Math.exp(-10 * Math.min(delta, 0.05));
    const step = pending.current * smooth;
    pending.current -= step;

    const scale = Math.pow(0.96, Math.abs(step) * 18);

    orbit.zoomToCursor = true;
    orbit._updateZoomParameters?.(lastCursor.current.x, lastCursor.current.y);

    const dollyIn = orbit._dollyIn ?? orbit.dollyIn.bind(orbit);
    const dollyOut = orbit._dollyOut ?? orbit.dollyOut.bind(orbit);

    if (step < 0) dollyIn(scale);
    else dollyOut(scale);
    orbit.update();
  });

  return null;
}
