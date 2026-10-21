"use client";

import { useEffect, useMemo, useRef } from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { BOOTH_D, BOOTH_W, type InteractionMode } from "@/lib/layout";
import { mat } from "../materials";
import { beginSceneDrag, endSceneDrag } from "../scene-drag";

export function BoothPad({
  selected,
  interactionMode,
  onSelect,
  onNudge,
}: {
  selected?: boolean;
  interactionMode?: InteractionMode;
  onSelect?: () => void;
  onNudge?: (dx: number, dz: number) => void;
}) {
  const grid = useMemo(() => {
    const y = 0.03;
    const data: number[] = [];
    for (let i = 0; i <= BOOTH_W; i += 1) data.push(i, y, 0, i, y, BOOTH_D);
    for (let j = 0; j <= BOOTH_D; j += 1) data.push(0, y, j, BOOTH_W, y, j);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(data, 3));
    return geom;
  }, []);
  const border = useMemo(() => {
    const y = 0.04;
    const data = new Float32Array([
      0, y, 0, BOOTH_W, y, 0,
      BOOTH_W, y, 0, BOOTH_W, y, BOOTH_D,
      BOOTH_W, y, BOOTH_D, 0, y, BOOTH_D,
      0, y, BOOTH_D, 0, y, 0,
    ]);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(data, 3));
    return geom;
  }, []);

  const { camera, controls } = useThree();
  const drag = useRef<{ x: number; y: number; moved: boolean; pointerId: number } | null>(null);
  const stopDragRef = useRef<(() => void) | null>(null);
  const onNudgeRef = useRef(onNudge);
  const selectedRef = useRef(!!selected);
  const right = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3());
  const canDrag =
    !!onNudge && interactionMode !== "dimensions" && interactionMode !== "appearance" && interactionMode !== "controls";

  useEffect(() => {
    onNudgeRef.current = onNudge;
    selectedRef.current = !!selected;
  });
  useEffect(() => () => stopDragRef.current?.(), []);

  const setOrbit = (enabled: boolean) => {
    const orbit = controls as { enabled?: boolean } | null;
    if (orbit && typeof orbit.enabled === "boolean") orbit.enabled = enabled;
  };

  const applyDrag = (dx: number, dy: number) => {
    if (!onNudgeRef.current || (dx === 0 && dy === 0)) return;
    right.current.setFromMatrixColumn(camera.matrixWorld, 0);
    right.current.y = 0;
    if (right.current.lengthSq() < 1e-8) right.current.set(1, 0, 0);
    right.current.normalize();
    camera.getWorldDirection(look.current);
    look.current.y = 0;
    if (look.current.lengthSq() < 1e-8) look.current.set(0, 0, -1);
    look.current.normalize();
    const scale = 0.014;
    onNudgeRef.current(
      right.current.x * dx * scale + look.current.x * -dy * scale,
      right.current.z * dx * scale + look.current.z * -dy * scale,
    );
  };

  const interactive = !!(onSelect || onNudge);

  const startDrag = (event: ThreeEvent<PointerEvent>) => {
    if (!canDrag || drag.current) return;
    const pointerId = event.pointerId;
    drag.current = { x: event.clientX, y: event.clientY, moved: false, pointerId };
    beginSceneDrag();
    setOrbit(false);
    document.body.style.cursor = "grabbing";

    const onMove = (ev: PointerEvent) => {
      const state = drag.current;
      if (!state || ev.pointerId !== pointerId) return;
      const dx = ev.clientX - state.x;
      const dy = ev.clientY - state.y;
      if (!state.moved && Math.hypot(dx, dy) < 4) return;
      state.moved = true;
      state.x = ev.clientX;
      state.y = ev.clientY;
      applyDrag(dx, dy);
    };
    const end = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      stopDragRef.current = null;
      drag.current = null;
      endSceneDrag();
      setOrbit(true);
      document.body.style.cursor = selectedRef.current ? "grab" : "";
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

  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[BOOTH_W / 2, 0.005, BOOTH_D / 2]}
        receiveShadow
        material={mat.stand}
        onPointerDown={
          interactive
            ? (event: ThreeEvent<PointerEvent>) => {
                // Kolečko = posun kamery (OrbitControls) — nezasahovat.
                if (event.button === 1) return;
                if (event.button !== 0) return;

                // Vybraná plocha stánku: levý tah = posun celé expozice.
                if (selected && canDrag) {
                  event.stopPropagation();
                  event.nativeEvent.preventDefault();
                  startDrag(event);
                  return;
                }

                const pointerId = event.pointerId;
                const startX = event.clientX;
                const startY = event.clientY;
                let moved = false;
                const onMove = (ev: PointerEvent) => {
                  if (ev.pointerId !== pointerId) return;
                  if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) moved = true;
                };
                const onUp = (ev: PointerEvent) => {
                  if (ev.pointerId !== pointerId) return;
                  window.removeEventListener("pointermove", onMove);
                  window.removeEventListener("pointerup", onUp);
                  window.removeEventListener("pointercancel", onUp);
                  if (!moved) onSelect?.();
                };
                window.addEventListener("pointermove", onMove);
                window.addEventListener("pointerup", onUp);
                window.addEventListener("pointercancel", onUp);
              }
            : undefined
        }
        onPointerOver={
          interactive
            ? () => {
                document.body.style.cursor = canDrag ? "grab" : "pointer";
              }
            : undefined
        }
        onPointerOut={
          interactive
            ? () => {
                if (!drag.current) document.body.style.cursor = "";
              }
            : undefined
        }
      >
        <planeGeometry args={[BOOTH_W, BOOTH_D]} />
      </mesh>
      <lineSegments geometry={grid} raycast={() => null}>
        <lineBasicMaterial color="#b7b1a6" />
      </lineSegments>
      <lineSegments geometry={border} raycast={() => null}>
        <lineBasicMaterial color={selected ? "#2f8fff" : "#c0392b"} />
      </lineSegments>
      {selected && (
        <mesh position={[BOOTH_W / 2, 0.02, BOOTH_D / 2]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <planeGeometry args={[BOOTH_W, BOOTH_D]} />
          <meshBasicMaterial color="#2f8fff" transparent opacity={0.12} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}
