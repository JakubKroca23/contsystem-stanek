import * as THREE from "three";
import { mat } from "@/components/scene/materials";
import { buildDimensionGroup, disposeCadRoot, footprintDims, type DimLine } from "./dimensions";
import { box, cyl, torus } from "./primitives";
import type { CadHandle } from "./types";

function finish(root: THREE.Group, dims: DimLine[], owned: THREE.Material[] = []): CadHandle {
  const dimensionGroup = buildDimensionGroup(dims);
  root.add(dimensionGroup);
  return {
    root,
    setShowDimensions(visible) {
      dimensionGroup.visible = !!visible;
    },
    dispose() {
      disposeCadRoot(root, owned);
    },
  };
}

/** Kulatý konferenční stůl Ø800 × 750 mm. */
export function createTableCad(): CadHandle {
  const root = new THREE.Group();
  root.name = "table-cad";

  // Laminate top with slight bevel ring
  cyl(root, 0.4, 0.4, 0.032, mat.wood, 0, 0.734, 0, 48);
  cyl(root, 0.388, 0.388, 0.01, mat.woodDark, 0, 0.712, 0, 40, false);
  // Chrome under-ring
  cyl(root, 0.37, 0.37, 0.012, mat.chrome, 0, 0.7, 0, 40, false);
  // Column with mid collar
  cyl(root, 0.038, 0.048, 0.62, mat.chrome, 0, 0.38, 0, 20);
  cyl(root, 0.055, 0.055, 0.028, mat.chrome, 0, 0.52, 0, 20, false);
  cyl(root, 0.052, 0.052, 0.022, mat.silverDark, 0, 0.28, 0, 16, false);
  // Star base / disc foot
  cyl(root, 0.23, 0.25, 0.028, mat.chrome, 0, 0.04, 0, 32, true, true);
  cyl(root, 0.2, 0.2, 0.01, mat.silverDark, 0, 0.022, 0, 28, false, true);
  // Felt pads
  for (const a of [0, 90, 180, 270]) {
    const rad = (a * Math.PI) / 180;
    cyl(root, 0.018, 0.018, 0.006, mat.blackSoft, Math.cos(rad) * 0.18, 0.005, Math.sin(rad) * 0.18, 10, false);
  }

  const dims: DimLine[] = [
    {
      p1: new THREE.Vector3(-0.4, 0.03, 0.52),
      p2: new THREE.Vector3(0.4, 0.03, 0.52),
      ext1: new THREE.Vector3(-0.4, 0.03, 0.4),
      ext2: new THREE.Vector3(0.4, 0.03, 0.4),
      mm: 800,
    },
    {
      p1: new THREE.Vector3(-0.55, 0, 0),
      p2: new THREE.Vector3(-0.55, 0.75, 0),
      ext1: new THREE.Vector3(-0.4, 0, 0),
      ext2: new THREE.Vector3(-0.15, 0.75, 0),
      mm: 750,
    },
  ];
  return finish(root, dims);
}

/** Kovová konferenční židle. */
export function createChairCad(): CadHandle {
  const root = new THREE.Group();
  root.name = "chair-cad";

  const legPositions: Array<[number, number]> = [
    [-0.175, -0.175],
    [0.175, -0.175],
    [0.175, 0.175],
    [-0.175, 0.175],
  ];
  for (const [x, z] of legPositions) {
    cyl(root, 0.012, 0.014, 0.46, mat.chrome, x, 0.23, z, 10);
    cyl(root, 0.016, 0.016, 0.008, mat.blackSoft, x, 0.004, z, 8, false);
  }
  // Cross braces
  box(root, 0.35, 0.01, 0.012, mat.chrome, 0, 0.18, -0.175, false);
  box(root, 0.35, 0.01, 0.012, mat.chrome, 0, 0.18, 0.175, false);
  box(root, 0.012, 0.01, 0.35, mat.chrome, -0.175, 0.18, 0, false);
  box(root, 0.012, 0.01, 0.35, mat.chrome, 0.175, 0.18, 0, false);

  // Seat cushion + edge piping
  box(root, 0.42, 0.045, 0.42, mat.black, 0, 0.48, 0);
  box(root, 0.4, 0.012, 0.4, mat.blackSoft, 0, 0.508, 0, false);
  // Backrest
  box(root, 0.42, 0.38, 0.032, mat.black, 0, 0.72, -0.195);
  box(root, 0.38, 0.04, 0.02, mat.blackSoft, 0, 0.88, -0.195, false);
  // Back frame tubes
  box(root, 0.016, 0.36, 0.016, mat.chrome, -0.18, 0.68, -0.175, false);
  box(root, 0.016, 0.36, 0.016, mat.chrome, 0.18, 0.68, -0.175, false);
  box(root, 0.376, 0.014, 0.014, mat.chrome, 0, 0.86, -0.175, false);

  return finish(root, footprintDims(0.46, 0.5, 0.86, 0.1));
}

/** Pult 1000 × 500 × 1100 mm s policí a logem ContSystem. */
export function createCounterCad(): CadHandle {
  const root = new THREE.Group();
  root.name = "counter-cad";
  const owned: THREE.Material[] = [];

  // Body carcass
  box(root, 1.0, 1.0, 0.48, mat.whiteDark, 0, 0.52, 0);
  // Top deck with slight overhang
  box(root, 1.06, 0.036, 0.54, mat.white, 0, 1.062, 0);
  // Front toe kick
  box(root, 1.02, 0.08, 0.04, mat.blue, 0, 0.04, 0.24);
  // Side panels
  box(root, 0.018, 0.96, 0.46, mat.white, -0.491, 0.52, 0, false);
  box(root, 0.018, 0.96, 0.46, mat.white, 0.491, 0.52, 0, false);
  // Internal shelf
  box(root, 0.92, 0.02, 0.4, mat.white, 0, 0.42, 0.02, false);
  // Front fascia recess (logo plane přidává CadCounter přes useTexture)
  box(root, 0.94, 0.55, 0.012, mat.white, 0, 0.7, 0.245, false);
  // Blue accent stripe under fascia
  box(root, 0.96, 0.018, 0.014, mat.blueDeep, 0, 0.42, 0.248, false);

  // Cable grommet on top
  cyl(root, 0.028, 0.028, 0.01, mat.blackSoft, 0.38, 1.084, -0.12, 16, false);

  return finish(root, footprintDims(1.0, 0.5, 1.1, 0.12), owned);
}

/** Barová židle. */
export function createStoolCad(): CadHandle {
  const root = new THREE.Group();
  root.name = "stool-cad";

  cyl(root, 0.19, 0.21, 0.028, mat.chrome, 0, 0.03, 0, 28, true, true);
  cyl(root, 0.024, 0.03, 0.76, mat.chrome, 0, 0.42, 0, 16);
  torus(root, 0.145, 0.012, mat.chrome, 0, 0.3, 0, Math.PI / 2);
  // Footrest spokes
  for (const a of [0, 60, 120, 180, 240, 300]) {
    const rad = (a * Math.PI) / 180;
    const spoke = box(root, 0.14, 0.01, 0.012, mat.chrome, Math.cos(rad) * 0.07, 0.3, Math.sin(rad) * 0.07, false);
    spoke.rotation.y = -rad;
  }
  cyl(root, 0.17, 0.17, 0.048, mat.black, 0, 0.82, 0, 28);
  box(root, 0.3, 0.26, 0.035, mat.blackSoft, 0, 0.98, -0.11);
  // Back supports
  box(root, 0.014, 0.22, 0.014, mat.chrome, -0.12, 0.95, -0.12, false);
  box(root, 0.014, 0.22, 0.014, mat.chrome, 0.12, 0.95, -0.12, false);

  return finish(root, footprintDims(0.38, 0.38, 1.02, 0.1));
}
