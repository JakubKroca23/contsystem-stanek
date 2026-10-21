import * as THREE from "three";
import { mat } from "@/components/scene/materials";
import { buildDimensionGroup, disposeCadRoot, footprintDims } from "./dimensions";
import type { CadHandle } from "./types";

export type FigurePose = "stand" | "sit";
export type FigureOutfit = 0 | 1 | 2 | 3 | 4;

export type FigureOptions = {
  pose?: FigurePose;
  /** 0 navy · 1 grey · 2 ContSystem blue · 3 charcoal · 4 light blazer */
  outfit?: FigureOutfit;
};

type Palette = {
  jacket: THREE.MeshStandardMaterial;
  pants: THREE.MeshStandardMaterial;
  shirt: THREE.MeshStandardMaterial;
  shoes: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  lip: THREE.MeshStandardMaterial;
  iris: THREE.MeshStandardMaterial;
  tie?: THREE.MeshStandardMaterial;
  /** Body scale / proportions */
  scale: number;
  shoulderW: number;
  hairStyle: "short" | "side" | "buzz" | "pony" | "wave";
};

function fabric(color: string, rough = 0.72): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.04 });
}

function makeSkin(hex: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: hex, roughness: 0.58, metalness: 0.02 });
}

const OUTFITS: Palette[] = [
  {
    jacket: fabric("#1a3a6e", 0.68),
    pants: fabric("#152a4a", 0.74),
    shirt: fabric("#f4f6f8", 0.55),
    shoes: fabric("#1a1a1a", 0.42),
    hair: fabric("#1c1410", 0.88),
    skin: makeSkin("#d4a88a"),
    lip: fabric("#b56a62", 0.55),
    iris: fabric("#3a4a38"),
    tie: fabric("#2a5080", 0.5),
    scale: 1,
    shoulderW: 1,
    hairStyle: "short",
  },
  {
    jacket: fabric("#6a6e74", 0.7),
    pants: fabric("#3a3e44", 0.75),
    shirt: fabric("#f7f7f5", 0.55),
    shoes: fabric("#222226", 0.42),
    hair: fabric("#4a3424", 0.88),
    skin: makeSkin("#c99578"),
    lip: fabric("#a86858", 0.55),
    iris: fabric("#4a3020"),
    tie: fabric("#8b2e2e", 0.5),
    scale: 1.03,
    shoulderW: 1.06,
    hairStyle: "side",
  },
  {
    jacket: fabric("#1d74d6", 0.65),
    pants: fabric("#2a2e33", 0.75),
    shirt: fabric("#0e4ea8", 0.6),
    shoes: fabric("#1a1a1a", 0.42),
    hair: fabric("#1a1210", 0.88),
    skin: makeSkin("#dbb094"),
    lip: fabric("#c07068", 0.52),
    iris: fabric("#2a3a50"),
    scale: 0.97,
    shoulderW: 0.92,
    hairStyle: "wave",
  },
  {
    jacket: fabric("#2c3036", 0.7),
    pants: fabric("#1e2228", 0.76),
    shirt: fabric("#e8eaed", 0.55),
    shoes: fabric("#18181c", 0.42),
    hair: fabric("#3d2a1c", 0.88),
    skin: makeSkin("#c9a07f"),
    lip: fabric("#a06055", 0.55),
    iris: fabric("#2a2820"),
    scale: 1.01,
    shoulderW: 1.02,
    hairStyle: "buzz",
  },
  {
    jacket: fabric("#d8dce0", 0.62),
    pants: fabric("#1a3558", 0.74),
    shirt: fabric("#fafbfc", 0.52),
    shoes: fabric("#2a2a2e", 0.45),
    hair: fabric("#1a1412", 0.88),
    skin: makeSkin("#e0b898"),
    lip: fabric("#c87870", 0.5),
    iris: fabric("#3a5060"),
    tie: fabric("#1d74d6", 0.5),
    scale: 0.98,
    shoulderW: 0.95,
    hairStyle: "pony",
  },
];

function mesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function hand(
  parent: THREE.Object3D,
  skin: THREE.Material,
  opts: { palmRX?: number; open?: number } = {},
) {
  const g = new THREE.Group();
  parent.add(g);
  const open = opts.open ?? 0.35;
  g.rotation.x = opts.palmRX ?? 0.15;

  // Palm
  mesh(g, new THREE.BoxGeometry(0.055, 0.018, 0.07), skin, 0, -0.012, 0.01).scale.set(1, 1, 1);
  mesh(g, new THREE.SphereGeometry(0.022, 10, 8), skin, 0, -0.008, -0.01);

  // Fingers (4 + thumb)
  const fingers: Array<[number, number, number]> = [
    [-0.02, 0.055, 0.12],
    [-0.007, 0.06, 0.08],
    [0.007, 0.062, 0.05],
    [0.02, 0.055, 0.1],
  ];
  for (const [fx, len, curl] of fingers) {
    const fg = new THREE.Group();
    fg.position.set(fx, -0.02, 0.04);
    fg.rotation.x = open + curl * 0.4;
    g.add(fg);
    mesh(fg, new THREE.CapsuleGeometry(0.0055, len * 0.55, 3, 6), skin, 0, -len * 0.35, 0);
    const tip = new THREE.Group();
    tip.position.set(0, -len * 0.7, 0);
    tip.rotation.x = 0.35 + curl * 0.2;
    fg.add(tip);
    mesh(tip, new THREE.CapsuleGeometry(0.005, len * 0.35, 3, 6), skin, 0, -len * 0.2, 0);
  }
  // Thumb
  const th = new THREE.Group();
  th.position.set(-0.028, -0.005, 0.005);
  th.rotation.set(0.4, 0, 0.9);
  g.add(th);
  mesh(th, new THREE.CapsuleGeometry(0.0065, 0.028, 3, 6), skin, 0, -0.02, 0);
}

/** Articulated limb: upper + lower segment with joint. */
function arm(
  parent: THREE.Object3D,
  material: THREE.Material,
  skin: THREE.Material,
  opts: {
    sx: number;
    sy: number;
    sz: number;
    upperLen: number;
    lowerLen: number;
    r: number;
    shoulderRX: number;
    shoulderRY?: number;
    shoulderRZ: number;
    elbowRX: number;
    wristRX?: number;
    handOpen?: number;
  },
) {
  const shoulder = new THREE.Group();
  shoulder.position.set(opts.sx, opts.sy, opts.sz);
  shoulder.rotation.x = opts.shoulderRX;
  shoulder.rotation.y = opts.shoulderRY ?? 0;
  shoulder.rotation.z = opts.shoulderRZ;
  parent.add(shoulder);

  // Deltoid puff
  mesh(shoulder, new THREE.SphereGeometry(opts.r * 1.35, 12, 10), material, 0, -0.01, 0);

  mesh(
    shoulder,
    new THREE.CapsuleGeometry(opts.r, Math.max(0.02, opts.upperLen - opts.r * 2), 6, 14),
    material,
    0,
    -opts.upperLen / 2,
    0,
  );

  const elbow = new THREE.Group();
  elbow.position.set(0, -opts.upperLen, 0);
  elbow.rotation.x = opts.elbowRX;
  shoulder.add(elbow);
  mesh(elbow, new THREE.SphereGeometry(opts.r * 0.95, 10, 8), material, 0, 0, 0);

  mesh(
    elbow,
    new THREE.CapsuleGeometry(opts.r * 0.9, Math.max(0.02, opts.lowerLen - opts.r * 1.8), 5, 12),
    material,
    0,
    -opts.lowerLen / 2,
    0,
  );

  // Cuff / shirt peek
  mesh(
    elbow,
    new THREE.CylinderGeometry(opts.r * 0.95, opts.r * 0.95, 0.018, 12),
    skin,
    0,
    -opts.lowerLen + 0.01,
    0,
  );

  const wrist = new THREE.Group();
  wrist.position.set(0, -opts.lowerLen - 0.01, 0);
  wrist.rotation.x = opts.wristRX ?? 0.1;
  elbow.add(wrist);
  hand(wrist, skin, { open: opts.handOpen ?? 0.3 });
}

function leg(
  parent: THREE.Object3D,
  material: THREE.Material,
  shoes: THREE.Material,
  opts: {
    sx: number;
    sy: number;
    sz: number;
    thighLen: number;
    shinLen: number;
    r: number;
    hipRX: number;
    hipRZ?: number;
    kneeRX: number;
    footZ?: number;
  },
) {
  const hip = new THREE.Group();
  hip.position.set(opts.sx, opts.sy, opts.sz);
  hip.rotation.x = opts.hipRX;
  hip.rotation.z = opts.hipRZ ?? 0;
  parent.add(hip);

  mesh(
    hip,
    new THREE.CapsuleGeometry(opts.r, Math.max(0.02, opts.thighLen - opts.r * 2), 6, 14),
    material,
    0,
    -opts.thighLen / 2,
    0,
  );

  const knee = new THREE.Group();
  knee.position.set(0, -opts.thighLen, 0);
  knee.rotation.x = opts.kneeRX;
  hip.add(knee);
  mesh(knee, new THREE.SphereGeometry(opts.r * 0.92, 10, 8), material, 0, 0, 0.01);

  mesh(
    knee,
    new THREE.CapsuleGeometry(opts.r * 0.88, Math.max(0.02, opts.shinLen - opts.r * 1.8), 5, 12),
    material,
    0,
    -opts.shinLen / 2,
    0,
  );

  // Sock peek
  mesh(
    knee,
    new THREE.CylinderGeometry(opts.r * 0.78, opts.r * 0.82, 0.04, 12),
    fabric("#e8e8e8", 0.8),
    0,
    -opts.shinLen + 0.02,
    0,
  );

  const ankle = new THREE.Group();
  ankle.position.set(0, -opts.shinLen, 0);
  ankle.rotation.x = -opts.hipRX - opts.kneeRX;
  knee.add(ankle);

  // Dress shoe: sole + upper + heel
  const fz = opts.footZ ?? 0.06;
  mesh(ankle, new THREE.BoxGeometry(0.078, 0.018, 0.24), fabric("#0e0e10", 0.9), 0, -0.028, fz);
  mesh(ankle, new THREE.BoxGeometry(0.074, 0.038, 0.18), shoes, 0, -0.005, fz - 0.01);
  mesh(ankle, new THREE.SphereGeometry(0.032, 10, 8), shoes, 0, 0.005, fz + 0.06).scale.set(1.1, 0.85, 1.2);
  mesh(ankle, new THREE.BoxGeometry(0.07, 0.035, 0.055), shoes, 0, -0.005, fz - 0.085);
  // Laces hint
  mesh(ankle, new THREE.BoxGeometry(0.02, 0.004, 0.06), fabric("#f0f0f0", 0.7), 0, 0.018, fz + 0.02);
}

function buildHair(
  parent: THREE.Object3D,
  hair: THREE.Material,
  y: number,
  z: number,
  style: Palette["hairStyle"],
) {
  const base = mesh(
    parent,
    new THREE.SphereGeometry(0.11, 28, 18, 0, Math.PI * 2, 0, 1.4),
    hair,
    0,
    y + 0.038,
    z - 0.01,
  );
  base.scale.set(1.04, 0.98, 1.08);

  if (style === "short") {
    mesh(parent, new THREE.SphereGeometry(0.1, 20, 12, 0, Math.PI * 2, 0, 0.9), hair, 0, y + 0.055, z - 0.03).scale.set(
      1.05,
      0.7,
      1.05,
    );
  } else if (style === "side") {
    mesh(parent, new THREE.SphereGeometry(0.09, 16, 12), hair, -0.04, y + 0.05, z - 0.02).scale.set(1.2, 0.85, 1.1);
    mesh(parent, new THREE.BoxGeometry(0.08, 0.04, 0.06), hair, 0.06, y + 0.02, z + 0.02, 0, 0, -0.3);
  } else if (style === "buzz") {
    base.scale.set(1.0, 0.92, 1.02);
    mesh(parent, new THREE.SphereGeometry(0.105, 20, 14, 0, Math.PI * 2, 0, 1.55), hair, 0, y + 0.02, z).scale.set(
      1.02,
      0.88,
      1.02,
    );
  } else if (style === "wave") {
    mesh(parent, new THREE.SphereGeometry(0.095, 18, 14), hair, -0.05, y + 0.04, z).scale.set(1.15, 1.05, 1.1);
    mesh(parent, new THREE.SphereGeometry(0.095, 18, 14), hair, 0.05, y + 0.045, z).scale.set(1.15, 1.1, 1.1);
    mesh(parent, new THREE.SphereGeometry(0.08, 14, 12), hair, 0, y + 0.07, z - 0.02);
  } else if (style === "pony") {
    mesh(parent, new THREE.SphereGeometry(0.1, 18, 14), hair, 0, y + 0.05, z - 0.02).scale.set(1.08, 0.95, 1.1);
    // Ponytail
    const pony = new THREE.Group();
    pony.position.set(0, y + 0.02, z - 0.1);
    pony.rotation.x = 0.35;
    parent.add(pony);
    mesh(pony, new THREE.CylinderGeometry(0.022, 0.018, 0.06, 10), hair, 0, -0.02, 0);
    mesh(pony, new THREE.CapsuleGeometry(0.028, 0.14, 4, 10), hair, 0, -0.12, 0.01);
  }
}

function buildHead(
  parent: THREE.Object3D,
  skin: THREE.Material,
  hair: THREE.Material,
  lip: THREE.Material,
  iris: THREE.Material,
  style: Palette["hairStyle"],
  y: number,
  z = 0,
) {
  const headG = new THREE.Group();
  headG.position.set(0, y, z);
  parent.add(headG);

  // Cranial vault + jaw
  const cranium = mesh(headG, new THREE.SphereGeometry(0.098, 32, 24), skin, 0, 0.02, 0);
  cranium.scale.set(0.93, 1.05, 0.96);
  mesh(headG, new THREE.SphereGeometry(0.072, 20, 16), skin, 0, -0.04, 0.01).scale.set(1.05, 0.85, 0.95);

  // Cheekbones
  mesh(headG, new THREE.SphereGeometry(0.028, 12, 10), skin, -0.055, -0.01, 0.045);
  mesh(headG, new THREE.SphereGeometry(0.028, 12, 10), skin, 0.055, -0.01, 0.045);

  // Ears
  mesh(headG, new THREE.SphereGeometry(0.024, 12, 10), skin, -0.092, 0, -0.005).scale.set(0.55, 1.15, 0.7);
  mesh(headG, new THREE.SphereGeometry(0.024, 12, 10), skin, 0.092, 0, -0.005).scale.set(0.55, 1.15, 0.7);

  // Nose bridge + tip
  mesh(headG, new THREE.BoxGeometry(0.014, 0.04, 0.02), skin, 0, -0.005, 0.078);
  mesh(headG, new THREE.SphereGeometry(0.014, 12, 10), skin, 0, -0.025, 0.092);
  mesh(headG, new THREE.SphereGeometry(0.008, 8, 6), skin, -0.01, -0.028, 0.088);
  mesh(headG, new THREE.SphereGeometry(0.008, 8, 6), skin, 0.01, -0.028, 0.088);

  // Eye sockets (slight indent via darker lids)
  for (const side of [-1, 1] as const) {
    const ex = side * 0.032;
    // White + iris + pupil + highlight
    mesh(headG, new THREE.SphereGeometry(0.014, 14, 12), mat.white, ex, 0.012, 0.082);
    mesh(headG, new THREE.SphereGeometry(0.008, 12, 10), iris, ex, 0.012, 0.093);
    mesh(headG, new THREE.SphereGeometry(0.004, 8, 6), mat.black, ex, 0.012, 0.099);
    mesh(headG, new THREE.SphereGeometry(0.0025, 6, 4), mat.white, ex - 0.003, 0.015, 0.101);
    // Upper / lower lid
    mesh(headG, new THREE.BoxGeometry(0.028, 0.005, 0.008), skin, ex, 0.026, 0.086);
    mesh(headG, new THREE.BoxGeometry(0.026, 0.004, 0.006), skin, ex, -0.002, 0.088);
  }

  // Brows
  mesh(headG, new THREE.BoxGeometry(0.032, 0.005, 0.007), hair, -0.032, 0.035, 0.086, 0, 0, 0.12);
  mesh(headG, new THREE.BoxGeometry(0.032, 0.005, 0.007), hair, 0.032, 0.035, 0.086, 0, 0, -0.12);

  // Mouth
  mesh(headG, new THREE.BoxGeometry(0.032, 0.006, 0.008), lip, 0, -0.048, 0.086);
  mesh(headG, new THREE.BoxGeometry(0.028, 0.004, 0.006), fabric("#9a5048", 0.6), 0, -0.052, 0.087);

  buildHair(headG, hair, 0, 0, style);

  // Neck with slight forward
  mesh(parent, new THREE.CylinderGeometry(0.036, 0.044, 0.11, 16), skin, 0, y - 0.145, z * 0.25);
  // Adam's apple hint
  mesh(parent, new THREE.SphereGeometry(0.012, 8, 6), skin, 0, y - 0.13, z * 0.25 + 0.03);
}

function buildTorsoDetail(
  root: THREE.Group,
  p: Palette,
  hipY: number,
  torsoY: number,
  torsoZ: number,
  sit: boolean,
) {
  const sw = p.shoulderW;
  // Soft torso volumes
  mesh(root, new THREE.CapsuleGeometry(0.125 * sw, sit ? 0.24 : 0.28, 8, 18), p.jacket, 0, torsoY, torsoZ).scale.set(
    1.12 * sw,
    1,
    0.82,
  );
  // Waist taper
  mesh(root, new THREE.SphereGeometry(0.12 * sw, 16, 12), p.jacket, 0, torsoY - 0.16, torsoZ).scale.set(1.05, 0.55, 0.8);

  // Shirt placket + buttons
  mesh(root, new THREE.BoxGeometry(0.05, sit ? 0.28 : 0.34, 0.01), p.shirt, 0, torsoY - 0.02, torsoZ + 0.105);
  for (const by of sit ? [0.08, 0, -0.08] : [0.12, 0.04, -0.04, -0.12]) {
    mesh(root, new THREE.CylinderGeometry(0.004, 0.004, 0.004, 8), fabric("#d0d4d8"), 0, torsoY + by, torsoZ + 0.112);
  }

  if (p.tie) {
    mesh(root, new THREE.BoxGeometry(0.03, sit ? 0.2 : 0.26, 0.012), p.tie, 0, torsoY - 0.02, torsoZ + 0.116);
    mesh(root, new THREE.BoxGeometry(0.048, 0.028, 0.012), p.tie, 0, torsoY + (sit ? 0.14 : 0.16), torsoZ + 0.116);
    // Knot
    mesh(root, new THREE.BoxGeometry(0.036, 0.028, 0.016), p.tie, 0, torsoY + (sit ? 0.12 : 0.14), torsoZ + 0.118);
  }

  // Lapels
  mesh(root, new THREE.BoxGeometry(0.065, 0.15, 0.018), p.jacket, -0.075 * sw, torsoY + 0.14, torsoZ + 0.095, 0, 0, 0.38);
  mesh(root, new THREE.BoxGeometry(0.065, 0.15, 0.018), p.jacket, 0.075 * sw, torsoY + 0.14, torsoZ + 0.095, 0, 0, -0.38);
  // Collar
  mesh(root, new THREE.BoxGeometry(0.13, 0.028, 0.075), p.shirt, 0, torsoY + 0.22, torsoZ + 0.03);

  // Breast pocket
  mesh(root, new THREE.BoxGeometry(0.055, 0.06, 0.008), p.jacket, 0.08 * sw, torsoY + 0.02, torsoZ + 0.1);
  mesh(root, new THREE.BoxGeometry(0.055, 0.006, 0.009), p.shirt, 0.08 * sw, torsoY + 0.05, torsoZ + 0.102);

  // Shoulders
  mesh(root, new THREE.SphereGeometry(0.052 * sw, 14, 12), p.jacket, -0.175 * sw, torsoY + 0.2, torsoZ);
  mesh(root, new THREE.SphereGeometry(0.052 * sw, 14, 12), p.jacket, 0.175 * sw, torsoY + 0.2, torsoZ);

  // Belt
  mesh(root, new THREE.BoxGeometry(0.3 * sw, 0.035, 0.15), fabric("#1a1a1a", 0.55), 0, hipY + 0.05, torsoZ * 0.5);
  mesh(root, new THREE.BoxGeometry(0.04, 0.045, 0.02), fabric("#c0c4c8", 0.35), 0, hipY + 0.05, torsoZ * 0.5 + 0.07);
}

function buildStanding(root: THREE.Group, p: Palette) {
  const s = p.scale;
  const hipY = 0.98 * s;
  const sw = p.shoulderW;

  leg(root, p.pants, p.shoes, {
    sx: -0.09 * sw,
    sy: hipY,
    sz: 0.015,
    thighLen: 0.42 * s,
    shinLen: 0.42 * s,
    r: 0.05 * s,
    hipRX: 0.05,
    hipRZ: 0.04,
    kneeRX: 0.08,
    footZ: 0.055,
  });
  leg(root, p.pants, p.shoes, {
    sx: 0.09 * sw,
    sy: hipY,
    sz: -0.02,
    thighLen: 0.42 * s,
    shinLen: 0.42 * s,
    r: 0.05 * s,
    hipRX: -0.03,
    hipRZ: -0.025,
    kneeRX: 0.04,
    footZ: 0.055,
  });

  mesh(root, new THREE.SphereGeometry(0.115 * sw, 18, 14), p.pants, 0, hipY - 0.02, 0).scale.set(1.15, 0.68, 0.88);

  buildTorsoDetail(root, p, hipY, 1.22 * s, 0.01, false);

  // Conversational: weight shift, one hand gesturing
  arm(root, p.jacket, p.skin, {
    sx: -0.195 * sw,
    sy: 1.42 * s,
    sz: 0.02,
    upperLen: 0.28 * s,
    lowerLen: 0.26 * s,
    r: 0.035 * s,
    shoulderRX: 0.35,
    shoulderRY: 0.1,
    shoulderRZ: 0.4,
    elbowRX: 0.65,
    wristRX: 0.2,
    handOpen: 0.45,
  });
  arm(root, p.jacket, p.skin, {
    sx: 0.195 * sw,
    sy: 1.42 * s,
    sz: 0.02,
    upperLen: 0.28 * s,
    lowerLen: 0.26 * s,
    r: 0.035 * s,
    shoulderRX: -0.1,
    shoulderRZ: -0.5,
    elbowRX: 0.95,
    wristRX: -0.15,
    handOpen: 0.2,
  });

  buildHead(root, p.skin, p.hair, p.lip, p.iris, p.hairStyle, 1.62 * s, 0.025);
}

function buildSitting(root: THREE.Group, p: Palette) {
  const s = p.scale;
  // Seat top ~0.50 m — hips sit slightly above cushion
  const hipY = 0.52 * s;
  const sw = p.shoulderW;

  leg(root, p.pants, p.shoes, {
    sx: -0.09 * sw,
    sy: hipY,
    sz: 0.02,
    thighLen: 0.4 * s,
    shinLen: 0.4 * s,
    r: 0.05 * s,
    hipRX: Math.PI / 2 - 0.08,
    hipRZ: 0.04,
    kneeRX: -(Math.PI / 2 - 0.28),
    footZ: 0.07,
  });
  leg(root, p.pants, p.shoes, {
    sx: 0.09 * sw,
    sy: hipY,
    sz: 0.02,
    thighLen: 0.4 * s,
    shinLen: 0.4 * s,
    r: 0.05 * s,
    hipRX: Math.PI / 2 + 0.04,
    hipRZ: -0.03,
    kneeRX: -(Math.PI / 2 - 0.18),
    footZ: 0.07,
  });

  mesh(root, new THREE.SphereGeometry(0.125 * sw, 16, 12), p.pants, 0, hipY + 0.01, -0.02).scale.set(1.18, 0.62, 0.95);

  const torsoY = hipY + 0.34;
  const torsoZ = -0.04;
  buildTorsoDetail(root, p, hipY, torsoY, torsoZ, true);

  // Arms resting toward table / lap
  arm(root, p.jacket, p.skin, {
    sx: -0.175 * sw,
    sy: hipY + 0.52,
    sz: 0.02,
    upperLen: 0.26 * s,
    lowerLen: 0.24 * s,
    r: 0.033 * s,
    shoulderRX: 1.05,
    shoulderRZ: 0.4,
    elbowRX: 0.75,
    wristRX: 0.25,
    handOpen: 0.15,
  });
  arm(root, p.jacket, p.skin, {
    sx: 0.175 * sw,
    sy: hipY + 0.52,
    sz: 0.04,
    upperLen: 0.26 * s,
    lowerLen: 0.24 * s,
    r: 0.033 * s,
    shoulderRX: 0.85,
    shoulderRZ: -0.3,
    elbowRX: 0.55,
    wristRX: 0.1,
    handOpen: 0.35,
  });

  buildHead(root, p.skin, p.hair, p.lip, p.iris, p.hairStyle, hipY + 0.74, -0.01);
}

/** Přirozenější figurína s klouby, obličejem a gesty. */
export function createFigureCad(options: FigureOptions = {}): CadHandle {
  const pose = options.pose ?? "stand";
  const outfit = options.outfit ?? 0;
  const p = OUTFITS[outfit] ?? OUTFITS[0];

  const root = new THREE.Group();
  root.name = `figure-cad-${pose}-${outfit}`;

  if (pose === "sit") buildSitting(root, p);
  else buildStanding(root, p);

  const h = (pose === "sit" ? 1.38 : 1.8) * p.scale;
  const dimensionGroup = buildDimensionGroup(
    footprintDims(0.42 * p.shoulderW, pose === "sit" ? 0.58 : 0.38, h, 0.1),
  );
  root.add(dimensionGroup);

  return {
    root,
    setShowDimensions(visible) {
      dimensionGroup.visible = !!visible;
    },
    dispose() {
      disposeCadRoot(root);
    },
  };
}
