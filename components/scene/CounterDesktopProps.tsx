"use client";

import { useMemo } from "react";
import { Detailed, useTexture } from "@react-three/drei";
import * as THREE from "three";
import type { MachinePose } from "@/lib/layout";
import { publicPath } from "@/lib/public-path";
import { mat } from "./materials";

const DESK_Y = 1.082;
const BROCHURE_URL = publicPath("/brand/contsystem-brochure.png");
const LOGO_URL = publicPath("/brand/contsystem-group-logo.png");

const PEN_COLORS = [mat.blue, mat.black, mat.silverDark, mat.blueDeep, mat.red, mat.chrome, mat.blackSoft, mat.blue] as const;

const WRAP = {
  red: "#c62828",
  yellow: "#f0b429",
  green: "#2f9a45",
  blue: "#1d74d6",
  orange: "#e67e22",
  purple: "#7b3fa0",
} as const;

type WrapKey = keyof typeof WRAP;

function PenStand() {
  const pens = [
    { x: -0.014, z: 0.012, rot: 0.14 },
    { x: 0.01, z: -0.01, rot: -0.16 },
    { x: 0.0, z: 0.002, rot: 0.06 },
    { x: -0.008, z: -0.012, rot: -0.1 },
    { x: 0.016, z: 0.008, rot: 0.18 },
    { x: -0.018, z: 0.0, rot: -0.08 },
    { x: 0.006, z: 0.016, rot: 0.11 },
    { x: 0.012, z: -0.016, rot: -0.2 },
    { x: -0.004, z: 0.01, rot: 0.04 },
  ];

  return (
    <group position={[-0.34, DESK_Y, -0.08]}>
      <mesh material={mat.blackSoft} castShadow>
        <cylinderGeometry args={[0.048, 0.055, 0.07, 24]} />
      </mesh>
      <mesh position={[0, 0.038, 0]} material={mat.black}>
        <cylinderGeometry args={[0.042, 0.042, 0.008, 20]} />
      </mesh>
      {/* Felt insert */}
      <mesh position={[0, 0.028, 0]} material={mat.black}>
        <cylinderGeometry args={[0.038, 0.038, 0.012, 16]} />
      </mesh>
      {pens.map((p, i) => (
        <group key={i} position={[p.x, 0.09, p.z]} rotation={[p.rot, i * 0.55, 0.06 * ((i % 3) - 1)]}>
          <mesh material={PEN_COLORS[i % PEN_COLORS.length]} castShadow>
            <cylinderGeometry args={[0.0042, 0.0048, 0.145, 12]} />
          </mesh>
          <mesh position={[0, 0.055, 0]} material={mat.chrome}>
            <cylinderGeometry args={[0.0046, 0.0046, 0.012, 10]} />
          </mesh>
          <mesh position={[0, 0.078, 0]} material={mat.chrome}>
            <cylinderGeometry args={[0.0036, 0.002, 0.028, 8]} />
          </mesh>
          <mesh position={[0.004, 0.02, 0]} rotation={[0, 0, 0.15]} material={mat.silverDark}>
            <boxGeometry args={[0.0015, 0.05, 0.008]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function BrochureSheet({
  map,
  position,
  rotation,
  size = [0.13, 0.0028, 0.2] as [number, number, number],
}: {
  map: THREE.Texture;
  position: [number, number, number];
  rotation: [number, number, number];
  size?: [number, number, number];
}) {
  const [w, h, d] = size;
  return (
    <group position={position} rotation={rotation}>
      <mesh castShadow receiveShadow material={mat.whiteDark}>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      <mesh position={[0, h / 2 + 0.00035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.96, d * 0.96]} />
        <meshStandardMaterial map={map} roughness={0.55} />
      </mesh>
    </group>
  );
}

/** Prospekty jen volně poházené po desce — žádný úhledný stoh. */
function Brochures() {
  const cover = useTexture(BROCHURE_URL);
  cover.colorSpace = THREE.SRGBColorSpace;

  const scattered = useMemo(
    () =>
      [
        { p: [0.22, 0.002, -0.14] as [number, number, number], r: [0, 0.55, 0.02] as [number, number, number] },
        { p: [0.3, 0.003, -0.02] as [number, number, number], r: [0, -0.35, -0.015] as [number, number, number] },
        { p: [0.12, 0.0025, 0.12] as [number, number, number], r: [0, 1.1, 0.01] as [number, number, number] },
        { p: [-0.2, 0.002, 0.1] as [number, number, number], r: [0, -0.9, 0.02] as [number, number, number] },
        { p: [-0.28, 0.003, -0.05] as [number, number, number], r: [0, 0.25, -0.01] as [number, number, number] },
        { p: [0.05, 0.004, -0.16] as [number, number, number], r: [0, -1.4, 0.03] as [number, number, number] },
        { p: [0.32, 0.002, 0.1] as [number, number, number], r: [0, 0.15, 0] as [number, number, number] },
        { p: [-0.1, 0.0035, 0.02] as [number, number, number], r: [0.02, 0.7, -0.02] as [number, number, number] },
        // lehce překryté / nakloněné
        { p: [0.18, 0.006, -0.08] as [number, number, number], r: [0.08, -0.2, 0.04] as [number, number, number] },
        { p: [-0.22, 0.005, 0.0] as [number, number, number], r: [-0.05, 1.6, 0.03] as [number, number, number] },
        { p: [0.08, 0.007, 0.08] as [number, number, number], r: [0.12, -0.5, -0.05] as [number, number, number] },
      ] as const,
    [],
  );

  return (
    <group position={[0, DESK_Y, 0]}>
      {scattered.map((s, i) => (
        <BrochureSheet key={i} map={cover} position={s.p} rotation={s.r} />
      ))}
    </group>
  );
}

function CardFace({ logo, position, rotation }: { logo: THREE.Texture; position: [number, number, number]; rotation: [number, number, number] }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh castShadow>
        <boxGeometry args={[0.095, 0.0015, 0.058]} />
        <meshStandardMaterial color="#1a1d22" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.078, 0.031]} />
        <meshStandardMaterial map={logo} transparent roughness={0.45} />
      </mesh>
    </group>
  );
}

function BusinessCards() {
  const logo = useTexture(LOGO_URL);
  logo.colorSpace = THREE.SRGBColorSpace;

  return (
    <group position={[-0.32, DESK_Y, 0.12]} rotation={[0, 0.55, 0]}>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={`stack-${i}`} position={[0, 0.0015 + i * 0.00145, 0]} castShadow>
          <boxGeometry args={[0.095, 0.0014, 0.058]} />
          <meshStandardMaterial color="#1a1d22" roughness={0.65} />
        </mesh>
      ))}
      <CardFace logo={logo} position={[0, 0.022, 0]} rotation={[0, 0, 0]} />
      {[0, 1, 2, 3].map((i) => (
        <CardFace
          key={`fan-${i}`}
          logo={logo}
          position={[0.035 + i * 0.014, 0.018 + i * 0.0035, 0.015 + i * 0.004]}
          rotation={[-0.4, 0.2 + i * 0.14, 0.06]}
        />
      ))}
    </group>
  );
}

const candyMats = Object.fromEntries(
  (Object.keys(WRAP) as WrapKey[]).map((key) => [
    key,
    {
      body: new THREE.MeshStandardMaterial({ color: WRAP[key], roughness: 0.28, metalness: 0.35 }),
      foil: new THREE.MeshStandardMaterial({
        color: WRAP[key],
        roughness: 0.2,
        metalness: 0.55,
        flatShading: true,
      }),
    },
  ]),
) as Record<WrapKey, { body: THREE.MeshStandardMaterial; foil: THREE.MeshStandardMaterial }>;

/** Balený bonbon — tělo + zkroucené konce fólie. */
function WrappedCandy({
  wrap,
  position,
  rotation,
  scale = 1,
  segments = 10,
}: {
  wrap: WrapKey;
  position: [number, number, number];
  rotation: [number, number, number];
  scale?: number;
  segments?: number;
}) {
  const { body, foil } = candyMats[wrap];

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh material={body} castShadow>
        <sphereGeometry args={[0.01, segments, segments - 2]} />
      </mesh>
      <mesh material={body} scale={[1.55, 0.85, 0.85]} castShadow>
        <sphereGeometry args={[0.009, segments, segments - 2]} />
      </mesh>
      <mesh position={[0.016, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={foil}>
        <coneGeometry args={[0.007, 0.014, Math.max(5, segments - 4)]} />
      </mesh>
      <mesh position={[-0.016, 0, 0]} rotation={[0, 0, -Math.PI / 2]} material={foil}>
        <coneGeometry args={[0.007, 0.014, Math.max(5, segments - 4)]} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} material={mat.white}>
        <torusGeometry args={[0.01, 0.0012, 6, segments]} />
      </mesh>
    </group>
  );
}

function candyLayout(count: number) {
  const colors = Object.keys(WRAP) as WrapKey[];
  const items: Array<{
    p: [number, number, number];
    r: [number, number, number];
    c: WrapKey;
    s: number;
  }> = [];
  for (let i = 0; i < count; i += 1) {
    const a = i * 2.399;
    const ring = 0.01 + (i % 6) * 0.011;
    const y = 0.04 + (i % 5) * 0.011 + (i % 3) * 0.003;
    items.push({
      p: [Math.cos(a) * ring, y, Math.sin(a) * ring * 0.92],
      r: [a * 0.3, a, (i % 5) * 0.4],
      c: colors[i % colors.length],
      s: 0.9 + (i % 4) * 0.08,
    });
  }
  return items;
}

function CandyPile({ count, segments }: { count: number; segments: number }) {
  const items = useMemo(() => candyLayout(count), [count]);
  return (
    <>
      {items.map((c, i) => (
        <WrappedCandy key={i} wrap={c.c} position={c.p} rotation={c.r} scale={c.s} segments={segments} />
      ))}
    </>
  );
}

function GlassBowl({ segments }: { segments: number }) {
  return (
    <>
      <mesh material={mat.glassLite} castShadow receiveShadow rotation={[Math.PI, 0, 0]} position={[0, 0.072, 0]}>
        <sphereGeometry args={[0.1, segments, Math.max(12, segments / 2), 0, Math.PI * 2, 0, Math.PI * 0.58]} />
      </mesh>
      {/* Rim */}
      <mesh position={[0, 0.118, 0]} rotation={[Math.PI / 2, 0, 0]} material={mat.glassLite}>
        <torusGeometry args={[0.098, 0.004, 8, segments]} />
      </mesh>
      <mesh position={[0, 0.012, 0]} material={mat.whiteDark} receiveShadow>
        <cylinderGeometry args={[0.07, 0.085, 0.016, segments]} />
      </mesh>
    </>
  );
}

/** Mísa uprostřed pultu — LOD podle vzdálenosti kamery. */
function CandyBowl() {
  return (
    <group position={[0, DESK_Y, 0.02]}>
      <Detailed distances={[0, 2.2, 5]}>
        <group>
          <GlassBowl segments={32} />
          <CandyPile count={42} segments={14} />
        </group>
        <group>
          <GlassBowl segments={20} />
          <CandyPile count={28} segments={10} />
        </group>
        <group>
          <GlassBowl segments={12} />
          <CandyPile count={16} segments={7} />
        </group>
      </Detailed>
    </group>
  );
}

export function CounterDesktopProps({ pose }: { pose: MachinePose }) {
  return (
    <group>
      {pose.counterPens && <PenStand />}
      {pose.counterBrochures && <Brochures />}
      {pose.counterCards && <BusinessCards />}
      {pose.counterCandy && <CandyBowl />}
    </group>
  );
}
