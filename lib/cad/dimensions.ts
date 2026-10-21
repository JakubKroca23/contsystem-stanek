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
  spriteScale: [0.85, 0.22],
  lineHalf: 0.012,
  arrowSide: 0.055,
  arrowBack: 0.12,
};

const STYLE_WARN: DimStyle = {
  color: 0xf59e0b,
  opacity: 1,
  labelBg: "rgba(40,20,0,0.95)",
  labelStroke: "rgba(251,191,36,0.95)",
  labelFg: "#fde68a",
  spriteScale: [0.7, 0.2],
  lineHalf: 0.014,
  arrowSide: 0.06,
  arrowBack: 0.13,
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
  c.width = 320;
  c.height = 80;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = style.labelBg;
  ctx.strokeStyle = style.labelStroke;
  ctx.lineWidth = 4;
  roundRect(ctx, 6, 6, 308, 68, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = style.labelFg;
  ctx.font = "800 32px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const label = typeof text === "number" ? `${text} mm` : String(text);
  ctx.fillText(label, 160, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }),
  );
  spr.scale.set(style.spriteScale[0], style.spriteScale[1], 1);
  spr.renderOrder = 20;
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
  mesh.renderOrder = 19;
  group.add(mesh);
}

/** Filled triangular arrowhead at `to`, pointing along from→to. */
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
  const ref = Math.abs(dir.y) > 0.85 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(ref, dir);
  if (side.lengthSq() < 1e-8) side.set(0, 0, 1).cross(dir);
  side.normalize().multiplyScalar(style.arrowSide);
  const back = dir.clone().multiplyScalar(-style.arrowBack);
  const tip = to.clone();
  const left = tip.clone().add(back).add(side);
  const right = tip.clone().add(back).sub(side);
  // Slight lift so the flat triangle reads from above.
  const lift = ref.clone().normalize().multiplyScalar(halfLift(style));
  tip.add(lift);
  left.add(lift);
  right.add(lift);
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array([
    tip.x,
    tip.y,
    tip.z,
    left.x,
    left.y,
    left.z,
    right.x,
    right.y,
    right.z,
  ]);
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex([0, 1, 2]);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 20;
  group.add(mesh);
}

function halfLift(style: DimStyle) {
  return style.lineHalf * 0.35;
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
    // Inset bar so it meets the arrow bases cleanly.
    const inset = Math.min(style.arrowBack * 0.92, len * 0.4);
    const a = line.p1.clone().addScaledVector(dir, inset);
    const b = line.p2.clone().addScaledVector(dir, -inset);
    if (line.ext1) addBar(group, line.ext1, line.p1, style.lineHalf * 0.7, mat);
    if (line.ext2) addBar(group, line.p2, line.ext2, style.lineHalf * 0.7, mat);
    addBar(group, a, b, style.lineHalf, mat);
    addSolidArrow(group, line.p1, line.p2, style, mat);
    addSolidArrow(group, line.p2, line.p1, style, mat);
    const mid = new THREE.Vector3().addVectors(line.p1, line.p2).multiplyScalar(0.5);
    mid.y += 0.1;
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
export function footprintDims(w: number, d: number, h: number, pad = 0.18): DimLine[] {
  const hw = w / 2;
  const hd = d / 2;
  const zOut = hd + pad;
  const xOut = hw + pad;
  return [
    {
      p1: new THREE.Vector3(-hw, 0.04, zOut),
      p2: new THREE.Vector3(hw, 0.04, zOut),
      ext1: new THREE.Vector3(-hw, 0.04, hd),
      ext2: new THREE.Vector3(hw, 0.04, hd),
      mm: Math.round(w * 1000),
    },
    {
      p1: new THREE.Vector3(xOut, 0.04, -hd),
      p2: new THREE.Vector3(xOut, 0.04, hd),
      ext1: new THREE.Vector3(hw, 0.04, -hd),
      ext2: new THREE.Vector3(hw, 0.04, hd),
      mm: Math.round(d * 1000),
    },
    {
      p1: new THREE.Vector3(-xOut, 0, 0),
      p2: new THREE.Vector3(-xOut, h, 0),
      ext1: new THREE.Vector3(-hw, 0, 0),
      ext2: new THREE.Vector3(-hw * 0.15, h, 0),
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

/** Kóty přesahu v lokálních souřadnicích objektu (osa X šířka, Z hloubka). */
export function overflowDims(w: number, d: number, over: FootprintOverflow, pad = 0.28): DimLine[] {
  const hw = w / 2;
  const hd = d / 2;
  const lines: DimLine[] = [];
  const mm = footprintOverflowMm(over);

  if (mm.front > 0) {
    const z0 = hd;
    const z1 = hd + over.front;
    lines.push({
      p1: new THREE.Vector3(0, 0.06, z0),
      p2: new THREE.Vector3(0, 0.06, z1),
      ext1: new THREE.Vector3(-hw * 0.35, 0.06, z0),
      ext2: new THREE.Vector3(-hw * 0.35, 0.06, z1),
      mm: `přesah ${mm.front} mm`,
      warn: true,
    });
  }
  if (mm.back > 0) {
    const z0 = -hd;
    const z1 = -hd - over.back;
    lines.push({
      p1: new THREE.Vector3(0, 0.06, z0),
      p2: new THREE.Vector3(0, 0.06, z1),
      ext1: new THREE.Vector3(hw * 0.35, 0.06, z0),
      ext2: new THREE.Vector3(hw * 0.35, 0.06, z1),
      mm: `přesah ${mm.back} mm`,
      warn: true,
    });
  }
  if (mm.right > 0) {
    const x0 = hw;
    const x1 = hw + over.right;
    lines.push({
      p1: new THREE.Vector3(x0, 0.06, 0),
      p2: new THREE.Vector3(x1, 0.06, 0),
      ext1: new THREE.Vector3(x0, 0.06, -hd * 0.35),
      ext2: new THREE.Vector3(x1, 0.06, -hd * 0.35),
      mm: `přesah ${mm.right} mm`,
      warn: true,
    });
  }
  if (mm.left > 0) {
    const x0 = -hw;
    const x1 = -hw - over.left;
    lines.push({
      p1: new THREE.Vector3(x0, 0.06, 0),
      p2: new THREE.Vector3(x1, 0.06, 0),
      ext1: new THREE.Vector3(x0, 0.06, hd * 0.35),
      ext2: new THREE.Vector3(x1, 0.06, hd * 0.35),
      mm: `přesah ${mm.left} mm`,
      warn: true,
    });
  }

  void pad;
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
