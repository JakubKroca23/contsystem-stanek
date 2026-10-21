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

/**
 * Zoom kolečkem ke kurzoru — jemný, vyhlazený; oddalování pomalejší než přibližování.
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

  useEffect(() => {
    const el = gl.domElement;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();

      lastCursor.current = { x: event.clientX, y: event.clientY };

      const orbit = controls as OrbitLike | null;
      const dist = orbit
        ? camera.position.distanceTo(orbit.target)
        : camera.position.length();
      const span = Math.max(1e-6, maxDistance - minDistance);
      const t = THREE.MathUtils.clamp((dist - minDistance) / span, 0, 1);
      // Blízko jemněji, z dálky o něco víc — ale výrazně méně agresivní než dřív.
      const nearFar = THREE.MathUtils.lerp(0.28, 0.72, t * t * (3 - 2 * t));

      const raw = Math.abs(event.deltaY);
      const normalized =
        event.deltaMode === 1 ? raw * 16 : event.deltaMode === 2 ? raw * 32 : raw;
      // Oddalování (~40 % slabší) a celkově nižší citlivost.
      const outFactor = event.deltaY > 0 ? 0.58 : 1;
      const tick = Math.sign(event.deltaY) * nearFar * outFactor * normalized * 0.0042;

      // Omez akumulaci při rychlém scrollu (trackpad / kolečko).
      pending.current = THREE.MathUtils.clamp(pending.current + tick, -2.4, 2.4);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [gl, camera, controls, minDistance, maxDistance]);

  useFrame((_, delta) => {
    const orbit = controls as OrbitLike | null;
    if (!orbit || typeof orbit.update !== "function") return;
    if (Math.abs(pending.current) < 1e-5) {
      pending.current = 0;
      return;
    }

    // Vyhlazení: každým framem spotřebuj část fronty (nezávislé na FPS v rozumném rozsahu).
    const smooth = 1 - Math.exp(-10 * Math.min(delta, 0.05));
    const step = pending.current * smooth;
    pending.current -= step;

    // dolly scale: 1 = beze změny; >1 oddálí; <1 přiblíží přes dollyIn/Out konvence Three.js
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
