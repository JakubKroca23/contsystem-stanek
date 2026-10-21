import * as THREE from "three";
import { mat } from "@/components/scene/materials";
import { buildDimensionGroup, disposeCadRoot, footprintDims } from "./dimensions";
import { box, cyl, sphere } from "./primitives";
import type { CadHandle } from "./types";

/** Figurína ~175 cm — měřítko návštěvníka. */
export function createFigureCad(): CadHandle {
  const root = new THREE.Group();
  root.name = "figure-cad";

  // Shoes
  box(root, 0.1, 0.06, 0.26, mat.black, -0.09, 0.04, 0.02);
  box(root, 0.1, 0.06, 0.26, mat.black, 0.09, 0.04, 0.02);
  // Legs
  cyl(root, 0.055, 0.06, 0.42, mat.cloth, -0.09, 0.3, 0, 14);
  cyl(root, 0.055, 0.06, 0.42, mat.cloth, 0.09, 0.3, 0, 14);
  // Trouser crease hints
  box(root, 0.004, 0.36, 0.002, mat.blueDeep, -0.09, 0.32, 0.055, false);
  box(root, 0.004, 0.36, 0.002, mat.blueDeep, 0.09, 0.32, 0.055, false);
  // Hips / belt
  box(root, 0.32, 0.08, 0.18, mat.blackSoft, 0, 0.54, 0);
  // Torso (shirt)
  box(root, 0.34, 0.48, 0.2, mat.cloth, 0, 0.82, 0);
  box(root, 0.3, 0.02, 0.18, mat.white, 0, 1.02, 0.02, false);
  // Collar
  box(root, 0.16, 0.04, 0.12, mat.white, 0, 1.08, 0.02, false);
  // Arms
  cyl(root, 0.04, 0.045, 0.42, mat.cloth, -0.24, 0.78, 0, 12);
  cyl(root, 0.04, 0.045, 0.42, mat.cloth, 0.24, 0.78, 0, 12);
  sphere(root, 0.045, mat.skin, -0.24, 0.54, 0, 14);
  sphere(root, 0.045, mat.skin, 0.24, 0.54, 0, 14);
  // Neck + head
  cyl(root, 0.04, 0.045, 0.1, mat.skin, 0, 1.14, 0, 12, false);
  sphere(root, 0.11, mat.skin, 0, 1.32, 0, 20);
  // Hair / cap
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 18, 14, 0, Math.PI * 2, 0, 1.2),
    mat.black,
  );
  hair.position.set(0, 1.36, 0);
  hair.castShadow = true;
  root.add(hair);
  // Eyes
  sphere(root, 0.012, mat.blackSoft, -0.035, 1.34, 0.09, 8);
  sphere(root, 0.012, mat.blackSoft, 0.035, 1.34, 0.09, 8);

  const dims = footprintDims(0.4, 0.4, 1.75, 0.12);
  // Extra stature line labeled 1750 already via footprint h
  const dimensionGroup = buildDimensionGroup(dims);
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
