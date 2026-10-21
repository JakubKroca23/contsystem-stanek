import * as THREE from "three";
import { mat } from "@/components/scene/materials";
import { buildDimensionGroup, disposeCadRoot, footprintDims } from "./dimensions";
import { box, cyl, sphere } from "./primitives";
import type { CadHandle } from "./types";

export type FigurePose = "stand" | "sit";
export type FigureOutfit = 0 | 1 | 2 | 3 | 4;

export type FigureOptions = {
  pose?: FigurePose;
  /** 0 navy suit · 1 grey suit · 2 ContSystem blue · 3 charcoal + white · 4 burgundy accent */
  outfit?: FigureOutfit;
};

type Palette = {
  jacket: THREE.Material;
  pants: THREE.Material;
  shirt: THREE.Material;
  shoes: THREE.Material;
  hair: THREE.Material;
  skin: THREE.Material;
  tie?: THREE.Material;
};

const OUTFITS: Palette[] = [
  // Navy business
  {
    jacket: mat.cloth,
    pants: mat.blueDeep,
    shirt: mat.white,
    shoes: mat.black,
    hair: mat.black,
    skin: mat.skin,
    tie: mat.blueDeep,
  },
  // Grey suit
  {
    jacket: mat.silverDark,
    pants: mat.blackSoft,
    shirt: mat.white,
    shoes: mat.black,
    hair: mat.woodDark,
    skin: mat.skin,
    tie: mat.red,
  },
  // ContSystem host (blue polo + dark pants)
  {
    jacket: mat.blue,
    pants: mat.blackSoft,
    shirt: mat.blueDeep,
    shoes: mat.black,
    hair: mat.black,
    skin: mat.skin,
  },
  // Charcoal + open collar
  {
    jacket: mat.blackSoft,
    pants: mat.black,
    shirt: mat.whiteDark,
    shoes: mat.black,
    hair: mat.woodDark,
    skin: mat.skin,
  },
  // Light blazer
  {
    jacket: mat.whiteDark,
    pants: mat.blueDeep,
    shirt: mat.white,
    shoes: mat.blackSoft,
    hair: mat.black,
    skin: mat.skin,
    tie: mat.blue,
  },
];

function addLimb(
  parent: THREE.Object3D,
  material: THREE.Material,
  opts: {
    x: number;
    y: number;
    z: number;
    len: number;
    r: number;
    rotX?: number;
    rotZ?: number;
    segments?: number;
  },
) {
  const g = new THREE.Group();
  g.position.set(opts.x, opts.y, opts.z);
  g.rotation.x = opts.rotX ?? 0;
  g.rotation.z = opts.rotZ ?? 0;
  const mesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(opts.r, Math.max(0.02, opts.len - opts.r * 2), 4, opts.segments ?? 10),
    material,
  );
  mesh.position.y = -opts.len / 2;
  mesh.castShadow = true;
  g.add(mesh);
  parent.add(g);
  return g;
}

function buildStanding(root: THREE.Group, p: Palette) {
  // Shoes
  box(root, 0.09, 0.05, 0.24, p.shoes, -0.09, 0.035, 0.03);
  box(root, 0.09, 0.05, 0.24, p.shoes, 0.09, 0.035, 0.03);
  // Legs
  addLimb(root, p.pants, { x: -0.09, y: 0.52, z: 0, len: 0.48, r: 0.048, segments: 12 });
  addLimb(root, p.pants, { x: 0.09, y: 0.52, z: 0, len: 0.48, r: 0.048, segments: 12 });
  // Hips
  box(root, 0.3, 0.1, 0.17, p.pants, 0, 0.56, 0);
  box(root, 0.32, 0.03, 0.18, mat.blackSoft, 0, 0.62, 0, false);
  // Torso / jacket
  box(root, 0.34, 0.42, 0.2, p.jacket, 0, 0.88, 0);
  // Shirt placket
  box(root, 0.06, 0.36, 0.01, p.shirt, 0, 0.88, 0.1, false);
  if (p.tie) box(root, 0.035, 0.28, 0.012, p.tie, 0, 0.9, 0.105, false);
  // Lapels
  box(root, 0.08, 0.2, 0.015, p.jacket, -0.1, 1.02, 0.1, false);
  box(root, 0.08, 0.2, 0.015, p.jacket, 0.1, 1.02, 0.1, false);
  // Collar
  box(root, 0.16, 0.035, 0.1, p.shirt, 0, 1.1, 0.02, false);
  // Arms — slight natural bend / gesture
  addLimb(root, p.jacket, { x: -0.22, y: 1.05, z: 0.02, len: 0.38, r: 0.038, rotZ: 0.22, rotX: 0.15, segments: 10 });
  addLimb(root, p.jacket, { x: 0.22, y: 1.05, z: 0.02, len: 0.38, r: 0.038, rotZ: -0.35, rotX: -0.25, segments: 10 });
  // Hands
  sphere(root, 0.038, p.skin, -0.3, 0.72, 0.08, 12);
  sphere(root, 0.038, p.skin, 0.32, 0.78, 0.12, 12);
  // Neck + head
  cyl(root, 0.038, 0.042, 0.09, p.skin, 0, 1.16, 0, 12, false);
  sphere(root, 0.105, p.skin, 0, 1.33, 0.01, 22);
  // Ears
  sphere(root, 0.028, p.skin, -0.1, 1.33, 0, 8);
  sphere(root, 0.028, p.skin, 0.1, 1.33, 0, 8);
  // Hair
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 20, 14, 0, Math.PI * 2, 0, 1.25),
    p.hair,
  );
  hair.position.set(0, 1.38, -0.01);
  hair.castShadow = true;
  root.add(hair);
  // Eyes + brows
  sphere(root, 0.011, mat.white, -0.032, 1.35, 0.09, 8);
  sphere(root, 0.011, mat.white, 0.032, 1.35, 0.09, 8);
  sphere(root, 0.006, mat.blackSoft, -0.032, 1.35, 0.098, 6);
  sphere(root, 0.006, mat.blackSoft, 0.032, 1.35, 0.098, 6);
  box(root, 0.028, 0.004, 0.006, p.hair, -0.032, 1.375, 0.09, false);
  box(root, 0.028, 0.004, 0.006, p.hair, 0.032, 1.375, 0.09, false);
}

function buildSitting(root: THREE.Group, p: Palette) {
  // Seated on ~0.46 m chair: hips ~0.48, feet on floor
  const hipY = 0.48;

  // Shoes forward under table
  box(root, 0.085, 0.045, 0.22, p.shoes, -0.08, 0.03, 0.28);
  box(root, 0.085, 0.045, 0.22, p.shoes, 0.08, 0.03, 0.28);
  // Lower legs (shin) vertical-ish
  addLimb(root, p.pants, { x: -0.08, y: 0.28, z: 0.22, len: 0.32, r: 0.045, rotX: 0.15, segments: 10 });
  addLimb(root, p.pants, { x: 0.08, y: 0.28, z: 0.22, len: 0.32, r: 0.045, rotX: 0.2, segments: 10 });
  // Thighs horizontal
  addLimb(root, p.pants, { x: -0.08, y: hipY + 0.02, z: 0.02, len: 0.34, r: 0.05, rotX: Math.PI / 2 - 0.08, segments: 10 });
  addLimb(root, p.pants, { x: 0.08, y: hipY + 0.02, z: 0.02, len: 0.34, r: 0.05, rotX: Math.PI / 2 + 0.05, segments: 10 });
  // Hips / seat
  box(root, 0.32, 0.12, 0.22, p.pants, 0, hipY, -0.06);
  // Torso upright
  box(root, 0.33, 0.4, 0.19, p.jacket, 0, hipY + 0.32, -0.08);
  box(root, 0.06, 0.32, 0.01, p.shirt, 0, hipY + 0.32, 0.02, false);
  if (p.tie) box(root, 0.03, 0.24, 0.01, p.tie, 0, hipY + 0.34, 0.025, false);
  box(root, 0.15, 0.03, 0.09, p.shirt, 0, hipY + 0.52, -0.05, false);
  // Arms resting / talking — one on table lean
  addLimb(root, p.jacket, {
    x: -0.2,
    y: hipY + 0.48,
    z: -0.02,
    len: 0.34,
    r: 0.036,
    rotZ: 0.4,
    rotX: 0.9,
    segments: 10,
  });
  addLimb(root, p.jacket, {
    x: 0.2,
    y: hipY + 0.48,
    z: 0.02,
    len: 0.34,
    r: 0.036,
    rotZ: -0.25,
    rotX: 0.55,
    segments: 10,
  });
  sphere(root, 0.036, p.skin, -0.28, hipY + 0.28, 0.22, 10);
  sphere(root, 0.036, p.skin, 0.28, hipY + 0.35, 0.18, 10);
  // Head
  cyl(root, 0.036, 0.04, 0.08, p.skin, 0, hipY + 0.56, -0.06, 10, false);
  sphere(root, 0.1, p.skin, 0, hipY + 0.72, -0.04, 20);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 18, 12, 0, Math.PI * 2, 0, 1.2),
    p.hair,
  );
  hair.position.set(0, hipY + 0.76, -0.06);
  hair.castShadow = true;
  root.add(hair);
  sphere(root, 0.01, mat.white, -0.03, hipY + 0.74, 0.05, 6);
  sphere(root, 0.01, mat.white, 0.03, hipY + 0.74, 0.05, 6);
  sphere(root, 0.0055, mat.blackSoft, -0.03, hipY + 0.74, 0.058, 5);
  sphere(root, 0.0055, mat.blackSoft, 0.03, hipY + 0.74, 0.058, 5);
}

/** Detailní figurína — stání / sezení, varianty oblečení. */
export function createFigureCad(options: FigureOptions = {}): CadHandle {
  const pose = options.pose ?? "stand";
  const outfit = options.outfit ?? 0;
  const p = OUTFITS[outfit] ?? OUTFITS[0];

  const root = new THREE.Group();
  root.name = `figure-cad-${pose}-${outfit}`;

  if (pose === "sit") buildSitting(root, p);
  else buildStanding(root, p);

  const h = pose === "sit" ? 1.35 : 1.75;
  const dimensionGroup = buildDimensionGroup(footprintDims(0.45, pose === "sit" ? 0.55 : 0.4, h, 0.1));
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
