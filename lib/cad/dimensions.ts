import * as THREE from "three";

export type DimLine = {
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  ext1?: THREE.Vector3 | null;
  ext2?: THREE.Vector3 | null;
  /** Value shown on the label (mm or text). */
  mm: number | string;
  /** Warning / overflow styling. */
  warn?: boolean;
};

export type DimStyle = {
  color: number;
  opacity: number;
  labelBg: string;
  labelStroke: string;
  labelFg: string;
  spriteScale: [number, number];
  /** Half-thickness of the mesh bar between arrowheads (m). */
  lineHalf: number;
  /** Arrowhead base half-width (m). */
  arrowSide: number;
  /** Arrowhead length along the dim line (m). */
  arrowBack: number;
};

const STYLE_DEFAULT: DimStyle = {
  color: 0x1d9bf0,
  opacity: 1,
  labelBg: "rgba(8,18,32,0.94)",
  labelStroke: "rgba(56,189,248,0.95)",
  labelFg: "#7dd3fc",
  spriteScale: [0.9, 0.24],
  lineHalf: 0.018,
  arrowSide: 0.07,
  arrowBack: 0.16,
};

const STYLE_WARN: DimStyle = {
  color: 0xf59e0b,
  opacity: 1,
  labelBg: "rgba(40,20,0,0.96)",
  labelStroke: "rgba(251,191,36,1)",
  labelFg: "#fde68a",
  spriteScale: [0.95, 0.26],
  lineHalf: 0.022,
  arrowSide: 0.085,
  arrowBack: 0.18,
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

function makeLabel(text: string | number, style: DimStyle) {
  const c = document.createElement("canvas");
  c.width = 360;
  c.height = 88;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = style.labelBg;
  ctx.strokeStyle = style.labelStroke;
  ctx.lineWidth = 5;
  roundRect(ctx, 6, 6, 348, 76, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = style.labelFg;
  ctx.font = "800 34px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const label = typeof text === "number" ? `${text} mm` : String(text);
  ctx.fillText(label, 180, 46);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }),
  );
  spr.scale.set(style.spriteScale[0], style.spriteScale[1], 1);
  spr.renderOrder = 30;
  return spr;
}

function meshMat(style: DimStyle) {
  return new THREE.MeshBasicMaterial({
    color: style.color,
    transparent: true,
    opacity: style.opacity,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

/** Thick bar between two points (BoxGeometry — linewidth is unreliable in WebGL). */
function addBar(
  group: THREE.Group,
  a: THREE.Vector3,
  b: THREE.Vector3,
  half: number,
  mat: THREE.MeshBasicMaterial,
) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-5) return;
  dir.normalize();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(half * 2, half * 2, len), mat);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  mesh.renderOrder = 28;
  group.add(mesh);
}

/**
 * Filled triangular arrowhead (same idea as TransformArrows) at `to`.
 * Built in the plane perpendicular to `ref` so it reads from above on the floor.
 */
function addSolidArrow(
  group: THREE.Group,
  from: THREE.Vector3,
  to: THREE.Vector3,
  style: DimStyle,
  mat: THREE.MeshBasicMaterial,
) {
  const dir = new THREE.Vector3().subVectors(to, from);
  if (dir.length() < 1e-4) return;
  dir.normalize();

  // Prefer floor-plane arrows (Y up); for vertical dims use X as side reference.
  const vertical = Math.abs(dir.y) > 0.85;
  const sideDir = new THREE.Vector3();
  if (vertical) {
    sideDir.set(1, 0, 0).cross(dir);
    if (sideDir.lengthSq() < 1e-8) sideDir.set(0, 0, 1).cross(dir);
  } else {
    sideDir.set(0, 1, 0).cross(dir);
    if (sideDir.lengthSq() < 1e-8) sideDir.set(1, 0, 0).cross(dir);
  }
  sideDir.normalize();

  const tip = to.clone();
  const base = tip.clone().addScaledVector(dir, -style.arrowBack);
  const left = base.clone().addScaledVector(sideDir, style.arrowSide);
  const right = base.clone().addScaledVector(sideDir, -style.arrowSide);
  // Raise slightly so the triangle isn't z-fighting the floor bar.
  const liftY = vertical ? 0 : style.lineHalf + 0.01;
  tip.y += liftY;
  left.y += liftY;
  right.y += liftY;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([tip.x, tip.y, tip.z, left.x, left.y, left.z, right.x, right.y, right.z], 3),
  );
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 29;
  group.add(mesh);
}

/**
 * CAD dimension overlay group (name `dimensions`, raycast-disabled).
 * Solid arrowheads + mesh bars (visible line weight).
 */
export function buildDimensionGroup(lines: DimLine[], visible = false): THREE.Group {
  const group = new THREE.Group();
  group.name = "dimensions";

  const matCache = new Map<string, THREE.MeshBasicMaterial>();
  const matFor = (warn?: boolean) => {
    const key = warn ? "warn" : "ok";
    let mat = matCache.get(key);
    if (!mat) {
      mat = meshMat(warn ? STYLE_WARN : STYLE_DEFAULT);
      matCache.set(key, mat);
    }
    return mat;
  };

  for (const line of lines) {
    const style = line.warn ? STYLE_WARN : STYLE_DEFAULT;
    const mat = matFor(line.warn);
    const full = new THREE.Vector3().subVectors(line.p2, line.p1);
    const len = full.length();
    if (len < 1e-4) continue;
    const dir = full.clone().normalize();
    const inset = Math.min(style.arrowBack * 0.95, len * 0.42);
    const a = line.p1.clone().addScaledVector(dir, inset);
    const b = line.p2.clone().addScaledVector(dir, -inset);
    if (line.ext1) addBar(group, line.ext1, line.p1, style.lineHalf * 0.65, mat);
    if (line.ext2) addBar(group, line.p2, line.ext2, style.lineHalf * 0.65, mat);
    addBar(group, a, b, style.lineHalf, mat);
    addSolidArrow(group, line.p1, line.p2, style, mat);
    addSolidArrow(group, line.p2, line.p1, style, mat);
    const mid = new THREE.Vector3().addVectors(line.p1, line.p2).multiplyScalar(0.5);
    mid.y += 0.14;
    const spr = makeLabel(line.mm, style);
    spr.position.copy(mid);
    group.add(spr);
  }

  group.visible = visible;
  group.traverse((obj) => {
    obj.raycast = () => {};
  });
  return group;
}

/** Overall footprint dimensions: width (X), depth (Z), height (Y). */
export function footprintDims(w: number, d: number, h: number, pad = 0.22): DimLine[] {
  const hw = w / 2;
  const hd = d / 2;
  const zOut = hd + pad;
  const xOut = hw + pad;
  return [
    {
      p1: new THREE.Vector3(-hw, 0.05, zOut),
      p2: new THREE.Vector3(hw, 0.05, zOut),
      ext1: new THREE.Vector3(-hw, 0.05, hd),
      ext2: new THREE.Vector3(hw, 0.05, hd),
      mm: Math.round(w * 1000),
    },
    {
      p1: new THREE.Vector3(xOut, 0.05, -hd),
      p2: new THREE.Vector3(xOut, 0.05, hd),
      ext1: new THREE.Vector3(hw, 0.05, -hd),
      ext2: new THREE.Vector3(hw, 0.05, hd),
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

/** Přesahy obálky přes stánek (metry); 0 = uvnitř. */
export type FootprintOverflow = {
  left: number;
  right: number;
  front: number;
  back: number;
};

export function footprintOverflowMm(over: FootprintOverflow) {
  return {
    left: Math.round(over.left * 1000),
    right: Math.round(over.right * 1000),
    front: Math.round(over.front * 1000),
    back: Math.round(over.back * 1000),
  };
}

/** @deprecated Prefer booth-space overflow kóty in EnvelopeDims. */
export function overflowDims(w: number, d: number, over: FootprintOverflow, pad = 0.28): DimLine[] {
  const hw = w / 2;
  const hd = d / 2;
  const lines: DimLine[] = [];
  const mm = footprintOverflowMm(over);
  void pad;

  if (mm.front > 0) {
    lines.push({
      p1: new THREE.Vector3(0, 0.06, hd),
      p2: new THREE.Vector3(0, 0.06, hd + over.front),
      mm: `${mm.front} mm`,
      warn: true,
    });
  }
  if (mm.back > 0) {
    lines.push({
      p1: new THREE.Vector3(0, 0.06, -hd),
      p2: new THREE.Vector3(0, 0.06, -hd - over.back),
      mm: `${mm.back} mm`,
      warn: true,
    });
  }
  if (mm.right > 0) {
    lines.push({
      p1: new THREE.Vector3(hw, 0.06, 0),
      p2: new THREE.Vector3(hw + over.right, 0.06, 0),
      mm: `${mm.right} mm`,
      warn: true,
    });
  }
  if (mm.left > 0) {
    lines.push({
      p1: new THREE.Vector3(-hw, 0.06, 0),
      p2: new THREE.Vector3(-hw - over.left, 0.06, 0),
      mm: `${mm.left} mm`,
      warn: true,
    });
  }
  return lines;
}

export function disposeCadRoot(root: THREE.Object3D, ownedMaterials: THREE.Material[] = []) {
  const seen = new Set<THREE.Material>();
  const disposeMat = (m: THREE.Material | THREE.Material[]) => {
    const list = Array.isArray(m) ? m : [m];
    for (const mat of list) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      const std = mat as THREE.MeshStandardMaterial;
      std.map?.dispose?.();
      mat.dispose();
    }
  };
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      if (mesh.material) disposeMat(mesh.material);
    }
    const line = obj as THREE.LineSegments;
    if (line.isLineSegments) {
      line.geometry?.dispose();
      if (line.material) disposeMat(line.material);
    }
    const spr = obj as THREE.Sprite;
    if (spr.isSprite) {
      disposeMat(spr.material);
    }
  });
  for (const m of ownedMaterials) {
    disposeMat(m);
  }
}
