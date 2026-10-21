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
  arrowSide: number;
  arrowBack: number;
};

const STYLE_DEFAULT: DimStyle = {
  color: 0x1d9bf0,
  opacity: 1,
  labelBg: "rgba(8,18,32,0.94)",
  labelStroke: "rgba(56,189,248,0.95)",
  labelFg: "#7dd3fc",
  spriteScale: [0.85, 0.22],
  arrowSide: 0.08,
  arrowBack: 0.14,
};

const STYLE_WARN: DimStyle = {
  color: 0xf59e0b,
  opacity: 1,
  labelBg: "rgba(40,20,0,0.95)",
  labelStroke: "rgba(251,191,36,0.95)",
  labelFg: "#fde68a",
  // Menší než obálkové kóty — přesahy bývají krátké (desítky cm).
  spriteScale: [0.62, 0.18],
  arrowSide: 0.055,
  arrowBack: 0.1,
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

/**
 * CAD dimension overlay group (name `dimensions`, raycast-disabled).
 * Overall envelope style: bold cyan (or amber warn) lines + large mm labels.
 */
export function buildDimensionGroup(lines: DimLine[], visible = false): THREE.Group {
  const group = new THREE.Group();
  group.name = "dimensions";

  const matCache = new Map<string, THREE.LineBasicMaterial>();
  const lineMatFor = (warn?: boolean) => {
    const key = warn ? "warn" : "ok";
    let mat = matCache.get(key);
    if (!mat) {
      const style = warn ? STYLE_WARN : STYLE_DEFAULT;
      mat = new THREE.LineBasicMaterial({
        color: style.color,
        transparent: true,
        opacity: style.opacity,
        depthTest: false,
      });
      matCache.set(key, mat);
    }
    return mat;
  };

  function arrowHead(from: THREE.Vector3, to: THREE.Vector3, style: DimStyle, mat: THREE.LineBasicMaterial) {
    const dir = new THREE.Vector3().subVectors(to, from);
    if (dir.length() < 1e-4) return;
    dir.normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(dir);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0).cross(dir);
    side.normalize().multiplyScalar(style.arrowSide);
    const back = dir.clone().multiplyScalar(-style.arrowBack);
    const tip = to.clone();
    const geo = new THREE.BufferGeometry().setFromPoints([
      tip,
      tip.clone().add(back).add(side),
      tip,
      tip.clone().add(back).sub(side),
    ]);
    group.add(new THREE.LineSegments(geo, mat));
  }

  for (const line of lines) {
    const style = line.warn ? STYLE_WARN : STYLE_DEFAULT;
    const mat = lineMatFor(line.warn);
    const pts: THREE.Vector3[] = [];
    if (line.ext1) {
      pts.push(line.ext1, line.p1);
    }
    pts.push(line.p1, line.p2);
    if (line.ext2) {
      pts.push(line.p2, line.ext2);
    }
    const seg = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mat);
    seg.renderOrder = 19;
    group.add(seg);
    arrowHead(line.p1, line.p2, style, mat);
    arrowHead(line.p2, line.p1, style, mat);
    const mid = new THREE.Vector3().addVectors(line.p1, line.p2).multiplyScalar(0.5);
    mid.y += 0.08;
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
      mm: `přesah ${mm.front}`,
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
      mm: `přesah ${mm.back}`,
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
      mm: `přesah ${mm.right}`,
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
      mm: `přesah ${mm.left}`,
      warn: true,
    });
  }

  // pad unused but keeps signature flexible for callers
  void pad;
  return lines;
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
