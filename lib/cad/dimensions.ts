import * as THREE from "three";

export type DimLine = {
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  ext1?: THREE.Vector3 | null;
  ext2?: THREE.Vector3 | null;
  /** Value shown on the label (mm). */
  mm: number | string;
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeLabel(text: string | number) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "rgba(15,23,42,0.92)";
  ctx.strokeStyle = "rgba(56,189,248,0.7)";
  ctx.lineWidth = 3;
  roundRect(ctx, 8, 8, 240, 48, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#38bdf8";
  ctx.font = "700 28px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${text} mm`, 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  spr.scale.set(0.55, 0.14, 1);
  return spr;
}

/**
 * CAD dimension overlay group (name `dimensions`, raycast-disabled).
 * Matches the vehicle CAD style: cyan lines, arrowheads, mm labels.
 */
export function buildDimensionGroup(lines: DimLine[]): THREE.Group {
  const group = new THREE.Group();
  group.name = "dimensions";
  const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });

  function arrowHead(from: THREE.Vector3, to: THREE.Vector3) {
    const dir = new THREE.Vector3().subVectors(to, from);
    if (dir.length() < 1e-4) return;
    dir.normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(dir);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0).cross(dir);
    side.normalize().multiplyScalar(0.05);
    const back = dir.clone().multiplyScalar(-0.1);
    const tip = to.clone();
    const geo = new THREE.BufferGeometry().setFromPoints([
      tip,
      tip.clone().add(back).add(side),
      tip,
      tip.clone().add(back).sub(side),
    ]);
    group.add(new THREE.LineSegments(geo, lineMat));
  }

  for (const line of lines) {
    const pts: THREE.Vector3[] = [];
    if (line.ext1) {
      pts.push(line.ext1, line.p1);
    }
    pts.push(line.p1, line.p2);
    if (line.ext2) {
      pts.push(line.p2, line.ext2);
    }
    group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
    arrowHead(line.p1, line.p2);
    arrowHead(line.p2, line.p1);
    const mid = new THREE.Vector3().addVectors(line.p1, line.p2).multiplyScalar(0.5);
    mid.y += 0.06;
    const spr = makeLabel(line.mm);
    spr.position.copy(mid);
    group.add(spr);
  }

  group.visible = false;
  group.traverse((obj) => {
    obj.raycast = () => {};
  });
  return group;
}

/** Overall footprint dimensions: width (X), depth (Z), height (Y). */
export function footprintDims(w: number, d: number, h: number, pad = 0.12): DimLine[] {
  const hw = w / 2;
  const hd = d / 2;
  const zOut = hd + pad;
  const xOut = hw + pad;
  return [
    {
      p1: new THREE.Vector3(-hw, 0.03, zOut),
      p2: new THREE.Vector3(hw, 0.03, zOut),
      ext1: new THREE.Vector3(-hw, 0.03, hd),
      ext2: new THREE.Vector3(hw, 0.03, hd),
      mm: Math.round(w * 1000),
    },
    {
      p1: new THREE.Vector3(xOut, 0.03, -hd),
      p2: new THREE.Vector3(xOut, 0.03, hd),
      ext1: new THREE.Vector3(hw, 0.03, -hd),
      ext2: new THREE.Vector3(hw, 0.03, hd),
      mm: Math.round(d * 1000),
    },
    {
      p1: new THREE.Vector3(-xOut, 0, 0),
      p2: new THREE.Vector3(-xOut, h, 0),
      ext1: new THREE.Vector3(-hw, 0, 0),
      ext2: new THREE.Vector3(-hw * 0.2, h, 0),
      mm: Math.round(h * 1000),
    },
  ];
}

export function disposeCadRoot(root: THREE.Object3D, ownedMaterials: THREE.Material[] = []) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
    }
    const line = obj as THREE.LineSegments;
    if (line.isLineSegments) {
      line.geometry?.dispose();
      const m = line.material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else m?.dispose();
    }
    const spr = obj as THREE.Sprite;
    if (spr.isSprite) {
      const m = spr.material;
      m.map?.dispose();
      m.dispose();
    }
  });
  for (const m of ownedMaterials) {
    const mat = m as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    mat.dispose();
  }
}
