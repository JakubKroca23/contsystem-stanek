"use client";

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

type OrbitLike = {
  target: THREE.Vector3;
  dollyIn: (scale: number) => void;
  dollyOut: (scale: number) => void;
  update: () => void;
  _updateZoomParameters?: (x: number, y: number) => void;
};

/**
 * Zoom kolečkem: větší krok daleko od targetu, jemnější zblízka.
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

  useEffect(() => {
    const el = gl.domElement;
    const onWheel = (event: WheelEvent) => {
      const orbit = controls as OrbitLike | null;
      if (!orbit || typeof orbit.dollyIn !== "function") return;
      event.preventDefault();

      const dist = camera.position.distanceTo(orbit.target);
      const span = Math.max(1e-6, maxDistance - minDistance);
      const t = THREE.MathUtils.clamp((dist - minDistance) / span, 0, 1);
      // Kvadratická křivka — u detailu výrazně pomalejší.
      const eased = t * t;
      const speed = THREE.MathUtils.lerp(0.1, 1.45, eased);
      const scale = Math.pow(0.95, speed * Math.abs(event.deltaY) * 0.01);

      orbit._updateZoomParameters?.(event.clientX, event.clientY);
      if (event.deltaY < 0) orbit.dollyIn(scale);
      else if (event.deltaY > 0) orbit.dollyOut(scale);
      orbit.update();
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [gl, camera, controls, minDistance, maxDistance]);

  return null;
}
