"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { CORNER_X, DOOR_H, DOOR_W, DOOR_X } from "@/lib/layout";
import { canvasTexture, mat } from "../materials";
import {
  BACK_COLUMNS,
  HALL_H,
  SIDE_WALL_LEN,
  SIDE_WALL_Z,
  WALL_CENTER,
  WALL_LEFT,
  WALL_RIGHT,
  WALL_W,
  WALL_Z,
} from "./constants";

function Column({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, HALL_H / 2, 0]} material={mat.steel} castShadow receiveShadow>
        <boxGeometry args={[0.28, HALL_H, 0.18]} />
      </mesh>
      <mesh position={[0, HALL_H / 2, 0]} material={mat.steel}>
        <boxGeometry args={[0.12, HALL_H, 0.42]} />
      </mesh>
      <mesh position={[0, 0.08, 0]} material={mat.steel} receiveShadow>
        <boxGeometry args={[0.7, 0.08, 0.7]} />
      </mesh>
    </group>
  );
}

function Pipe({
  a,
  b,
  radius = 0.07,
}: {
  a: [number, number, number];
  b: [number, number, number];
  radius?: number;
}) {
  const start = new THREE.Vector3(a[0], a[1], a[2]);
  const end = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = end.clone().sub(start);
  const length = dir.length();
  const mid = start.clone().add(end).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());

  return (
    <mesh position={mid.toArray() as [number, number, number]} quaternion={quat} material={mat.steel} castShadow>
      <cylinderGeometry args={[radius, radius, length, 10]} />
    </mesh>
  );
}

function CableTray({
  position,
  size,
  rotation = [0, 0, 0],
}: {
  position: [number, number, number];
  size: [number, number, number];
  rotation?: [number, number, number];
}) {
  const [w, h, d] = size;
  return (
    <group position={position} rotation={rotation}>
      <mesh material={mat.alu} castShadow receiveShadow>
        <boxGeometry args={[w, h * 0.15, d]} />
      </mesh>
      <mesh position={[0, h * 0.35, d * 0.42]} material={mat.silverDark}>
        <boxGeometry args={[w, h * 0.55, 0.03]} />
      </mesh>
      <mesh position={[0, h * 0.35, -d * 0.42]} material={mat.silverDark}>
        <boxGeometry args={[w, h * 0.55, 0.03]} />
      </mesh>
    </group>
  );
}

function BackWallWithDoorOpening({ ribMat }: { ribMat: THREE.MeshStandardMaterial }) {
  const doorGap = DOOR_W + 0.25;
  const leftW = DOOR_X - doorGap / 2 - WALL_LEFT;
  const rightW = WALL_RIGHT - (DOOR_X + doorGap / 2);
  const leftC = WALL_LEFT + leftW / 2;
  const rightC = DOOR_X + doorGap / 2 + rightW / 2;
  const aboveY0 = DOOR_H;
  const aboveH = HALL_H - aboveY0;

  return (
    <group>
      {leftW > 0.05 && (
        <mesh position={[leftC, HALL_H / 2, WALL_Z]} material={ribMat} receiveShadow>
          <boxGeometry args={[leftW, HALL_H, 0.18]} />
        </mesh>
      )}
      {rightW > 0.05 && (
        <mesh position={[rightC, HALL_H / 2, WALL_Z]} material={ribMat} receiveShadow>
          <boxGeometry args={[rightW, HALL_H, 0.18]} />
        </mesh>
      )}
      <mesh position={[DOOR_X, aboveY0 + aboveH / 2, WALL_Z]} material={ribMat} receiveShadow>
        <boxGeometry args={[doorGap, aboveH, 0.18]} />
      </mesh>
      <mesh position={[WALL_CENTER, 8.4, WALL_Z]} material={mat.wallLite} receiveShadow>
        <boxGeometry args={[WALL_W, 1.6, 0.16]} />
      </mesh>
      <mesh position={[WALL_CENTER, 6.2, WALL_Z + 0.08]} material={mat.steel}>
        <boxGeometry args={[WALL_W, 0.1, 0.1]} />
      </mesh>
      {leftW > 0.05 && (
        <mesh position={[leftC, 0.12, WALL_Z + 0.08]} material={mat.whiteDark} receiveShadow>
          <boxGeometry args={[leftW, 0.24, 0.12]} />
        </mesh>
      )}
      {rightW > 0.05 && (
        <mesh position={[rightC, 0.12, WALL_Z + 0.08]} material={mat.whiteDark} receiveShadow>
          <boxGeometry args={[rightW, 0.24, 0.12]} />
        </mesh>
      )}
      <mesh position={[WALL_CENTER, HALL_H - 0.15, WALL_Z + 0.28]} material={mat.steel}>
        <boxGeometry args={[WALL_W - 0.4, 0.16, 0.36]} />
      </mesh>
    </group>
  );
}

export function Walls() {
  const ribs = useMemo(
    () =>
      canvasTexture(64, 512, (ctx) => {
        ctx.fillStyle = "#9a9fa5";
        ctx.fillRect(0, 0, 64, 512);
        for (let y = 0; y < 512; y += 8) {
          const major = y % 24 === 0;
          ctx.fillStyle = major ? "#6e747a" : "#b0b5ba";
          ctx.fillRect(0, y, 64, major ? 3 : 2);
          ctx.fillStyle = "rgba(255,255,255,0.12)";
          ctx.fillRect(0, y + 1, 64, 1);
        }
      }, [10, 4]),
    [],
  );
  const floorTex = useMemo(
    () =>
      canvasTexture(256, 256, (ctx) => {
        ctx.fillStyle = "#d4d1cb";
        ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 1800; i += 1) {
          const n = Math.sin(i * 12.9898) * 43758.5453;
          const frac = n - Math.floor(n);
          const m = Math.sin(i * 78.233) * 24634.6345;
          const frac2 = m - Math.floor(m);
          const v = 190 + Math.floor(frac * 30);
          ctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.35)`;
          ctx.fillRect(frac * 256, frac2 * 256, 2, 2);
        }
        ctx.strokeStyle = "rgba(120,116,110,0.45)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 128);
        ctx.lineTo(256, 128);
        ctx.moveTo(128, 0);
        ctx.lineTo(128, 256);
        ctx.stroke();
      }, [8, 6]),
    [],
  );
  const floorMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: floorTex,
        color: "#e7e4de",
        roughness: 0.94,
        metalness: 0,
      }),
    [floorTex],
  );
  const ribMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: ribs, roughness: 0.78, metalness: 0.08 }),
    [ribs],
  );

  const trayY = 6.85;
  const sideZ0 = SIDE_WALL_Z - SIDE_WALL_LEN / 2;
  const sideZ1 = SIDE_WALL_Z + SIDE_WALL_LEN / 2;
  /** Sloupy podél rohové stěny (~5 m bay). */
  const sideColumns = [sideZ0 + 0.25, sideZ0 + 5.5, sideZ0 + 10.5, sideZ1 - 0.25];
  /** V-ztužení v druhém poli (jako na fotce). */
  const vBay0 = sideColumns[1];
  const vBay1 = sideColumns[2];
  const vMid = (vBay0 + vBay1) / 2;
  const vPeak: [number, number, number] = [CORNER_X + 0.35, HALL_H - 0.55, vMid];
  const vLeft: [number, number, number] = [CORNER_X + 0.35, 0.35, vBay0];
  const vRight: [number, number, number] = [CORNER_X + 0.35, 0.35, vBay1];
  const floorCenterX = (WALL_LEFT + WALL_RIGHT) / 2;
  const floorW = WALL_W + 6;

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[floorCenterX, -0.02, 8]} receiveShadow material={floorMat}>
        <planeGeometry args={[floorW, 36]} />
      </mesh>

      {/* terra pruh jen podél výřezu od rohu doprava */}
      <mesh position={[WALL_CENTER, 0.01, WALL_Z + 0.45]} rotation={[-Math.PI / 2, 0, 0]} material={mat.terra} receiveShadow>
        <planeGeometry args={[WALL_W, 0.9]} />
      </mesh>
      <mesh position={[CORNER_X + 0.45, 0.01, SIDE_WALL_Z]} rotation={[-Math.PI / 2, 0, 0]} material={mat.terra} receiveShadow>
        <planeGeometry args={[0.9, SIDE_WALL_LEN]} />
      </mesh>

      {/* zadní stěna od rohu doprava, s otvorem pro dveře */}
      <BackWallWithDoorOpening ribMat={ribMat} />

      {BACK_COLUMNS.filter((x) => x >= WALL_LEFT - 0.01 && x <= WALL_RIGHT).map((x) => (
        <Column key={x} position={[x, 0, WALL_Z + 0.35]} />
      ))}

      {/* rohová stěna (+Z od rohu) */}
      <mesh position={[CORNER_X, HALL_H / 2, SIDE_WALL_Z]} material={ribMat} receiveShadow>
        <boxGeometry args={[0.18, HALL_H, SIDE_WALL_LEN]} />
      </mesh>
      <mesh position={[CORNER_X + 0.2, 0.12, SIDE_WALL_Z]} material={mat.whiteDark}>
        <boxGeometry args={[0.12, 0.24, SIDE_WALL_LEN]} />
      </mesh>
      {sideColumns.map((z) => (
        <Column key={z} position={[CORNER_X + 0.05, 0, z]} />
      ))}

      <Pipe a={vLeft} b={vPeak} radius={0.085} />
      <Pipe a={vRight} b={vPeak} radius={0.085} />
      <mesh position={[CORNER_X + 0.35, 0.2, vMid]} material={mat.steel}>
        <boxGeometry args={[0.35, 0.12, 0.55]} />
      </mesh>

      <CableTray position={[WALL_CENTER, trayY, WALL_Z + 0.42]} size={[WALL_W - 1.2, 0.28, 0.38]} />
      <CableTray
        position={[CORNER_X + 0.42, trayY, SIDE_WALL_Z]}
        size={[SIDE_WALL_LEN - 1.5, 0.28, 0.38]}
        rotation={[0, Math.PI / 2, 0]}
      />
    </group>
  );
}
