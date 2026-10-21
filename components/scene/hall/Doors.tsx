"use client";

import { useMemo } from "react";
import { DOOR_H, DOOR_MULLION, DOOR_PAIR_W, DOOR_W, DOOR_X } from "@/lib/layout";
import { canvasTexture, mat } from "../materials";
import { WALL_Z } from "./constants";

/** Jedno křídlo: sklo nahoře + vodorovná crash bar. */
function DoorLeaf({ width, height }: { width: number; height: number }) {
  const glassW = width - 0.22;
  const glassH = 0.72;
  const glassY = height * 0.2;
  const barY = -0.05;

  return (
    <group>
      <mesh material={mat.door} castShadow receiveShadow>
        <boxGeometry args={[width - 0.015, height, 0.055]} />
      </mesh>
      <mesh position={[0, 0, 0.03]} material={mat.silverDark}>
        <boxGeometry args={[width - 0.05, height - 0.05, 0.008]} />
      </mesh>
      <mesh position={[0, 0, 0.035]} material={mat.door}>
        <boxGeometry args={[width - 0.12, height - 0.12, 0.01]} />
      </mesh>

      <mesh position={[0, glassY, 0.042]} material={mat.whiteDark}>
        <boxGeometry args={[glassW + 0.05, glassH + 0.05, 0.018]} />
      </mesh>
      <mesh position={[0, glassY, 0.048]} material={mat.glassLite}>
        <boxGeometry args={[glassW, glassH, 0.012]} />
      </mesh>
      {/* vodorovná příčka ve skle */}
      <mesh position={[0, glassY, 0.052]} material={mat.whiteDark}>
        <boxGeometry args={[glassW, 0.025, 0.01]} />
      </mesh>

      {/* crash bar přes šířku křídla */}
      <mesh position={[0, barY, 0.06]} material={mat.chrome} castShadow>
        <boxGeometry args={[width - 0.2, 0.035, 0.035]} />
      </mesh>
      <mesh position={[-(width / 2 - 0.12), barY, 0.045]} material={mat.silverDark}>
        <boxGeometry args={[0.04, 0.08, 0.04]} />
      </mesh>
      <mesh position={[width / 2 - 0.12, barY, 0.045]} material={mat.silverDark}>
        <boxGeometry args={[0.04, 0.08, 0.04]} />
      </mesh>
    </group>
  );
}

/** Jedna dvojice (L+R) v jednom rámu. */
function DoorPair({ centerX }: { centerX: number }) {
  const leaf = DOOR_PAIR_W / 2;
  const frameT = 0.08;
  const z = WALL_Z + 0.2;

  return (
    <group>
      <mesh position={[centerX, DOOR_H + frameT / 2, z]} material={mat.silver}>
        <boxGeometry args={[DOOR_PAIR_W + frameT * 2, frameT, 0.11]} />
      </mesh>
      <mesh position={[centerX - DOOR_PAIR_W / 2 - frameT / 2, DOOR_H / 2, z]} material={mat.silver}>
        <boxGeometry args={[frameT, DOOR_H + frameT, 0.11]} />
      </mesh>
      <mesh position={[centerX + DOOR_PAIR_W / 2 + frameT / 2, DOOR_H / 2, z]} material={mat.silver}>
        <boxGeometry args={[frameT, DOOR_H + frameT, 0.11]} />
      </mesh>
      <mesh position={[centerX, frameT / 2, z]} material={mat.silverDark}>
        <boxGeometry args={[DOOR_PAIR_W + frameT * 2, frameT, 0.13]} />
      </mesh>

      <mesh position={[centerX, DOOR_H / 2, z + 0.01]} material={mat.silverDark}>
        <boxGeometry args={[0.035, DOOR_H - 0.04, 0.07]} />
      </mesh>

      <group position={[centerX - leaf / 2, DOOR_H / 2, z + 0.02]}>
        <DoorLeaf width={leaf} height={DOOR_H} />
      </group>
      <group position={[centerX + leaf / 2, DOOR_H / 2, z + 0.02]}>
        <DoorLeaf width={leaf} height={DOOR_H} />
      </group>

      {/* nouzové světlo nad dvojicí */}
      <mesh position={[centerX, DOOR_H + 0.28, WALL_Z + 0.24]} material={mat.white}>
        <boxGeometry args={[0.28, 0.12, 0.08]} />
      </mesh>
    </group>
  );
}

export function Doors() {
  const sign = useMemo(
    () =>
      canvasTexture(1024, 420, (ctx) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, 1024, 420);
        ctx.strokeStyle = "#d21f26";
        ctx.lineWidth = 22;
        ctx.strokeRect(18, 18, 988, 384);
        ctx.fillStyle = "#d21f26";
        ctx.beginPath();
        ctx.moveTo(130, 310);
        ctx.lineTo(230, 310);
        ctx.lineTo(230, 235);
        ctx.lineTo(310, 235);
        ctx.lineTo(180, 85);
        ctx.lineTo(50, 235);
        ctx.lineTo(130, 235);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#c4161c";
        ctx.font = "800 140px Arial, Helvetica, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("HALA 7", 360, 170);
        ctx.font = "700 72px Arial, Helvetica, sans-serif";
        ctx.fillText("HALL 7", 364, 295);
      }),
    [],
  );

  const leftPairX = DOOR_X - (DOOR_PAIR_W + DOOR_MULLION) / 2;
  const rightPairX = DOOR_X + (DOOR_PAIR_W + DOOR_MULLION) / 2;
  const z = WALL_Z + 0.2;

  return (
    <group>
      <mesh position={[DOOR_X, DOOR_H / 2, WALL_Z + 0.08]} material={mat.blackSoft}>
        <boxGeometry args={[DOOR_W + 0.15, DOOR_H + 0.12, 0.08]} />
      </mesh>

      {/* sloupek mezi dvojicemi */}
      <mesh position={[DOOR_X, DOOR_H / 2, z]} material={mat.steel} castShadow>
        <boxGeometry args={[DOOR_MULLION * 0.85, DOOR_H + 0.12, 0.2]} />
      </mesh>
      <mesh position={[DOOR_X, DOOR_H / 2, z]} material={mat.steel}>
        <boxGeometry args={[DOOR_MULLION * 0.35, DOOR_H + 0.12, 0.38]} />
      </mesh>

      <DoorPair centerX={leftPairX} />
      <DoorPair centerX={rightPairX} />

      <mesh position={[DOOR_X, DOOR_H + 0.85, WALL_Z + 0.22]}>
        <planeGeometry args={[2.6, 0.85]} />
        <meshStandardMaterial map={sign} roughness={0.5} />
      </mesh>

      {/* velká hasicí skříň vlevo, menší vpravo */}
      <group position={[DOOR_X - DOOR_W / 2 - 0.65, 1.15, WALL_Z + 0.28]}>
        <mesh material={mat.red} castShadow>
          <boxGeometry args={[0.55, 0.85, 0.22]} />
        </mesh>
        <mesh position={[0, 0.28, 0.12]} material={mat.white}>
          <boxGeometry args={[0.2, 0.08, 0.02]} />
        </mesh>
      </group>
      <group position={[DOOR_X + DOOR_W / 2 + 0.45, 1.0, WALL_Z + 0.28]}>
        <mesh material={mat.red} castShadow>
          <boxGeometry args={[0.38, 0.58, 0.16]} />
        </mesh>
        <mesh position={[0, 0.18, 0.09]} material={mat.white}>
          <boxGeometry args={[0.14, 0.06, 0.02]} />
        </mesh>
      </group>
    </group>
  );
}
