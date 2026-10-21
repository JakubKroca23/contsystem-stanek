import * as THREE from "three";
import { mat, canvasTexture } from "@/components/scene/materials";
import { buildDimensionGroup, disposeCadRoot, type DimLine } from "./dimensions";
import { box, cyl, plane, torus } from "./primitives";
import type { CadHandle } from "./types";

/**
 * EPAL EUR pallet 1200 × 800 × 144 mm.
 * Local: X = width 800 mm, Z = length 1200 mm, Y up.
 * Stack: bottom boards → 9 blocks → 3 stringers → 5 top boards.
 */
function woodMat(
  base: string,
  grainDark: string,
  roughness = 0.78,
): THREE.MeshStandardMaterial {
  const map = canvasTexture(256, 256, (ctx, c) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = grainDark;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 28; i += 1) {
      const x = 8 + i * 9 + (i % 3) * 2;
      ctx.globalAlpha = 0.18 + (i % 5) * 0.04;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 3, 80, x - 4, 160, x + 2, 256);
      ctx.stroke();
    }
    // Wear blotches
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = grainDark;
    for (let i = 0; i < 10; i += 1) {
      ctx.beginPath();
      ctx.ellipse(40 + (i * 37) % 200, 30 + (i * 53) % 200, 18, 10, i, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, [2, 2]);
  return new THREE.MeshStandardMaterial({
    map,
    color: "#ffffff",
    roughness,
    metalness: 0.02,
  });
}

function makeEurStamp(): THREE.MeshStandardMaterial {
  const map = canvasTexture(256, 160, (ctx) => {
    ctx.clearRect(0, 0, 256, 160);
    // Oval EUR mark burned into wood
    ctx.strokeStyle = "#3a2a18";
    ctx.fillStyle = "rgba(40,28,14,0.55)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(128, 80, 108, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2a1c10";
    ctx.font = "bold 56px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("EUR", 128, 72);
    ctx.font = "600 22px sans-serif";
    ctx.fillText("EPAL", 128, 118);
  });
  return new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 0.85,
    metalness: 0,
  });
}

function makeIppcStamp(): THREE.MeshStandardMaterial {
  const map = canvasTexture(320, 140, (ctx) => {
    ctx.clearRect(0, 0, 320, 140);
    ctx.strokeStyle = "#3a2a18";
    ctx.fillStyle = "rgba(40,28,14,0.5)";
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, 304, 124);
    ctx.fillRect(8, 8, 304, 124);
    ctx.fillStyle = "#2a1c10";
    ctx.font = "700 36px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("IPPC", 100, 48);
    ctx.font = "600 28px monospace";
    ctx.fillText("HT", 220, 48);
    ctx.font = "600 22px monospace";
    ctx.fillText("CZ-14526", 160, 100);
  });
  return new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 0.85,
    metalness: 0,
  });
}

function addNails(
  parent: THREE.Object3D,
  positions: Array<[number, number, number]>,
  nailMat: THREE.Material,
) {
  for (const [x, y, z] of positions) {
    cyl(parent, 0.0045, 0.0055, 0.004, nailMat, x, y, z, 6, false);
  }
}

function buildEuroPallet(parent: THREE.Group): THREE.Material[] {
  const owned: THREE.Material[] = [];
  const woodLight = woodMat("#c4a574", "#6e4f2e", 0.82);
  const woodMid = woodMat("#b08a58", "#5a3d22", 0.86);
  const woodDark = woodMat("#8f6b3e", "#3f2a16", 0.88);
  const woodBlock = woodMat("#9a7344", "#4a3018", 0.9);
  owned.push(woodLight, woodMid, woodDark, woodBlock);

  // EPAL nominals (m)
  const L = 1.2;
  const W = 0.8;
  const boardT = 0.022;
  const blockH = 0.078;
  const stringerT = 0.022;
  const topY = boardT + blockH + stringerT + boardT; // 0.144

  // Stringer / block X positions (800 mm width)
  const xOuter = 0.35; // ~350 mm from center → outer face near ±400
  const xs = [-xOuter, 0, xOuter];
  // Block / board Z positions (1200 mm length)
  const zOuter = 0.5275;
  const zs = [-zOuter, 0, zOuter];

  // ——— 1) Bottom boards (3 × along length, floor contact) ———
  const bottomW = 0.1;
  for (let i = 0; i < xs.length; i += 1) {
    const m = i === 1 ? woodDark : woodMid;
    box(parent, bottomW, boardT, L, m, xs[i], boardT / 2, 0);
    // Lead-in chamfer strips on outer long edges (fork entry hint)
    if (i !== 1) {
      const side = Math.sign(xs[i]);
      box(parent, 0.012, 0.008, L * 0.92, woodDark, xs[i] + side * 0.048, 0.004, 0, false);
    }
  }

  // ——— 2) Nine blocks 100×145×78 ———
  const blockX = 0.1;
  const blockZ = 0.145;
  for (const x of xs) {
    for (const z of zs) {
      box(parent, blockX, blockH, blockZ, woodBlock, x, boardT + blockH / 2, z);
      // Slight bevel undercut on block bottom edge (worn)
      box(parent, blockX * 0.92, 0.006, blockZ * 0.92, woodDark, x, boardT + 0.003, z, false);
    }
  }

  // ——— 3) Stringers on blocks (3 × along length) ———
  const stringerW = 0.1;
  const stringerY = boardT + blockH + stringerT / 2;
  for (let i = 0; i < xs.length; i += 1) {
    box(parent, stringerW, stringerT, L, i === 1 ? woodMid : woodLight, xs[i], stringerY, 0);
  }

  // ——— 4) Top deck — 5 boards across width (800 mm) ———
  const topBoards = [
    { z: -zOuter, w: 0.145 },
    { z: -0.325, w: 0.1 },
    { z: 0, w: 0.145 },
    { z: 0.325, w: 0.1 },
    { z: zOuter, w: 0.145 },
  ];
  const topBoardY = boardT + blockH + stringerT + boardT / 2;
  topBoards.forEach((board, index) => {
    const m = index % 2 === 0 ? woodLight : woodMid;
    box(parent, W, boardT, board.w, m, 0, topBoardY, board.z);
    // Edge wear on outer boards
    if (index === 0 || index === 4) {
      box(parent, W * 0.98, 0.003, 0.008, woodDark, 0, topY - 0.001, board.z + Math.sign(board.z) * (board.w / 2 - 0.004), false);
    }
    // Nail heads over each stringer (3×2 typical)
    const nails: Array<[number, number, number]> = [];
    for (const x of xs) {
      nails.push([x - 0.018, topY + 0.001, board.z - board.w * 0.22]);
      nails.push([x + 0.018, topY + 0.001, board.z + board.w * 0.22]);
      nails.push([x, topY + 0.001, board.z]);
    }
    addNails(parent, nails, mat.nail);
  });

  // End-grain caps on stringer ends (short faces)
  for (const x of xs) {
    for (const z of [-L / 2 + 0.001, L / 2 - 0.001]) {
      box(parent, stringerW * 0.95, stringerT * 0.9, 0.004, woodDark, x, stringerY, z, false);
    }
  }

  // EUR oval on center block (+X face) + IPPC on corner block
  const eurMat = makeEurStamp();
  const ippcMat = makeIppcStamp();
  owned.push(eurMat, ippcMat);

  const eurGeo = new THREE.PlaneGeometry(0.11, 0.07);
  const eur = new THREE.Mesh(eurGeo, eurMat);
  eur.position.set(xOuter + blockX / 2 + 0.001, boardT + blockH / 2, 0);
  eur.rotation.y = Math.PI / 2;
  parent.add(eur);

  const eurBack = new THREE.Mesh(eurGeo.clone(), eurMat);
  eurBack.position.set(-xOuter - blockX / 2 - 0.001, boardT + blockH / 2, 0);
  eurBack.rotation.y = -Math.PI / 2;
  parent.add(eurBack);

  const ippc = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.055), ippcMat);
  ippc.position.set(0, boardT + blockH / 2, zOuter + blockZ / 2 + 0.001);
  parent.add(ippc);

  // Side fork-entry chamfers between blocks (visual recesses on long sides)
  for (const x of [-W / 2 + 0.01, W / 2 - 0.01]) {
    for (const z of [-0.26, 0.26]) {
      box(parent, 0.008, 0.05, 0.22, woodDark, x, boardT + 0.04, z, false);
    }
  }

  return owned;
}

/** Tapered fork tine: thick at heel, thin tip with bottom bevel (matches product photo). */
function addTaperedTine(
  parent: THREE.Object3D,
  x: number,
  yBottom: number,
  zHeel: number,
  length: number,
  width: number,
  hHeel: number,
  hTip: number,
  material: THREE.Material,
) {
  const shape = new THREE.Shape();
  // Profile in XY → extruded in Z (width), then rotated so length runs along world Z.
  shape.moveTo(0, 0);
  shape.lineTo(length, 0);
  shape.lineTo(length, hTip);
  shape.lineTo(length * 0.14, hHeel);
  shape.lineTo(0, hHeel);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -width / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Shape X = length → world +Z (tip), so tines lie on the pallet deck.
  mesh.rotation.y = -Math.PI / 2;
  mesh.position.set(x, yBottom, zHeel);
  parent.add(mesh);
  return mesh;
}

function makeVallyLogoMat(): THREE.MeshStandardMaterial {
  const map = canvasTexture(640, 200, (ctx) => {
    ctx.clearRect(0, 0, 640, 200);
    // Hexagon + S-mark like the product sticker
    ctx.fillStyle = "#1a4a34";
    ctx.beginPath();
    const cx = 90;
    const cy = 100;
    const r = 52;
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#0d2a1c";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = "#d6e34a";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0.45, Math.PI * 1.7);
    ctx.stroke();
    ctx.fillStyle = "#d6e34a";
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a4a34";
    ctx.font = "700 92px Arial, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("Vally", 160, 108);
  });
  return new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 0.45,
    metalness: 0.05,
  });
}

/**
 * Jeřábové paletové vidle VALLY (podle produktové fotky):
 * žluté závěsné rameno s aretačními zuby + oko, zelený stožár, vidlice s náběhem.
 */
function buildVallyForks(parent: THREE.Group, owned: THREE.Material[]): void {
  const deck = 0.144;
  const forkLen = 1.15;
  const forkW = 0.1;
  const spread = 0.28;
  // Heel / mast at −Z end of pallet, tips toward +Z — tines rest on the deck.
  const heelZ = -0.55;
  const mastZ = heelZ - 0.04;

  // ——— Fork tines on top of EUR deck ———
  for (const x of [-spread, spread]) {
    addTaperedTine(parent, x, deck + 0.003, heelZ, forkLen, forkW, 0.048, 0.016, mat.vallyGreen);
    box(parent, forkW, 0.14, 0.07, mat.vallyGreenDark, x, deck + 0.09, heelZ - 0.01);
  }

  // ——— Carriage / crossbar (behind heel, clear of deck boards) ———
  const carriageY = deck + 0.2;
  box(parent, 0.78, 0.16, 0.12, mat.vallyGreen, 0, carriageY, heelZ - 0.02);
  box(parent, 0.82, 0.04, 0.14, mat.vallyGreenDark, 0, carriageY + 0.09, heelZ - 0.02);
  for (const x of [-0.2, 0.2]) {
    box(parent, 0.04, 0.1, 0.08, mat.vallyGreenDark, x, carriageY - 0.02, heelZ + 0.04, false);
  }
  for (const x of [-0.22, 0.22]) {
    cyl(parent, 0.012, 0.012, 0.05, mat.chrome, x, carriageY + 0.14, heelZ - 0.02, 10, false);
    box(parent, 0.055, 0.012, 0.012, mat.red, x, carriageY + 0.17, heelZ - 0.02, false);
    box(parent, 0.012, 0.012, 0.055, mat.red, x, carriageY + 0.17, heelZ - 0.02, false);
  }

  // ——— Green vertical mast ———
  const mastH = 1.15;
  const mastY = deck + 0.28 + mastH / 2;
  box(parent, 0.11, mastH, 0.12, mat.vallyGreen, 0, mastY, mastZ);
  // Inner sleeve / telescopic look
  box(parent, 0.08, mastH * 0.92, 0.09, mat.vallyGreenDark, 0, mastY + 0.02, mastZ, false);
  // Side grab rails
  for (const x of [-0.07, 0.07]) {
    box(parent, 0.014, mastH * 0.75, 0.014, mat.vallyGreenDark, x, mastY, mastZ + 0.07, false);
  }
  // Base collar on carriage
  box(parent, 0.18, 0.08, 0.16, mat.vallyGreenDark, 0, deck + 0.3, mastZ);

  // Silver locking lever (right side of mast, near top)
  const leverY = mastY + mastH * 0.28;
  box(parent, 0.08, 0.025, 0.025, mat.chrome, 0.1, leverY, mastZ, false);
  cyl(parent, 0.01, 0.01, 0.09, mat.chrome, 0.16, leverY, mastZ, 10, false);
  const leverKnob = cyl(parent, 0.018, 0.014, 0.03, mat.chrome, 0.2, leverY, mastZ, 10, false);
  leverKnob.rotation.z = Math.PI / 2;

  // ——— Yellow suspension boom (horizontal, toward −Z / rear) ———
  const boomLen = 0.72;
  const boomY = mastY + mastH / 2 - 0.04;
  const boomZ0 = mastZ;
  const boomZ1 = mastZ - boomLen;
  const boomMidZ = (boomZ0 + boomZ1) / 2;
  // Main yellow beam
  box(parent, 0.1, 0.1, boomLen, mat.vallyYellow, 0, boomY, boomMidZ);
  // Sleeve where yellow joins green mast
  box(parent, 0.14, 0.14, 0.12, mat.vallyYellowDark, 0, boomY, boomZ0 - 0.02);
  // Notched top rail (rectangular teeth for CG adjustment)
  const notchCount = 9;
  const notchSpan = boomLen - 0.12;
  for (let i = 0; i < notchCount; i += 1) {
    const t = i / (notchCount - 1);
    const z = boomZ0 - 0.06 - t * notchSpan;
    box(parent, 0.07, 0.028, 0.028, mat.vallyYellowDark, 0, boomY + 0.062, z, false);
    // Gap tooth
    if (i < notchCount - 1) {
      const zGap = z - notchSpan / (notchCount - 1) / 2;
      box(parent, 0.05, 0.018, 0.018, mat.vallyYellow, 0, boomY + 0.058, zGap, false);
    }
  }
  // Sliding yellow carriage + lifting eye
  const eyeZ = boomMidZ - 0.08;
  box(parent, 0.12, 0.06, 0.1, mat.vallyYellow, 0, boomY + 0.08, eyeZ);
  box(parent, 0.04, 0.08, 0.04, mat.vallyYellowDark, 0, boomY + 0.14, eyeZ, false);
  const eye = torus(parent, 0.055, 0.014, mat.vallyYellow, 0, boomY + 0.22, eyeZ);
  eye.rotation.y = Math.PI / 2;
  // Small shackle pin
  cyl(parent, 0.01, 0.01, 0.05, mat.chrome, 0, boomY + 0.22, eyeZ, 8, false);

  // End cap on yellow boom
  box(parent, 0.11, 0.11, 0.03, mat.vallyYellowDark, 0, boomY, boomZ1);

  // Vally logo on both sides of yellow boom
  const logoMat = makeVallyLogoMat();
  owned.push(logoMat);
  for (const side of [1, -1] as const) {
    plane(
      parent,
      0.42,
      0.11,
      logoMat,
      side * 0.052,
      boomY,
      boomMidZ - 0.05,
      side === 1 ? Math.PI / 2 : -Math.PI / 2,
    );
  }
}

/**
 * Jeřábové paletové vidle VALLY 2000-600 na europaletě.
 * Skupina vystředěná; paleta posunutá dopředu (jako dřív).
 */
export function createPalletForksCad(): CadHandle {
  const root = new THREE.Group();
  root.name = "pallet-forks-cad";
  const owned: THREE.Material[] = [];

  const assembly = new THREE.Group();
  assembly.position.set(0, 0, 0.22);
  root.add(assembly);

  owned.push(...buildEuroPallet(assembly));
  buildVallyForks(assembly, owned);

  const dims: DimLine[] = [
    {
      p1: new THREE.Vector3(-0.4, 0.03, 0.95),
      p2: new THREE.Vector3(0.4, 0.03, 0.95),
      ext1: new THREE.Vector3(-0.4, 0.03, 0.7),
      ext2: new THREE.Vector3(0.4, 0.03, 0.7),
      mm: 800,
    },
    {
      p1: new THREE.Vector3(0.55, 0.03, -0.38),
      p2: new THREE.Vector3(0.55, 0.03, 0.82),
      ext1: new THREE.Vector3(0.4, 0.03, -0.38),
      ext2: new THREE.Vector3(0.4, 0.03, 0.82),
      mm: 1200,
    },
    {
      p1: new THREE.Vector3(-0.55, 0.03, -0.5),
      p2: new THREE.Vector3(-0.55, 0.03, 0.65),
      ext1: new THREE.Vector3(-0.35, 0.03, -0.5),
      ext2: new THREE.Vector3(-0.35, 0.03, 0.65),
      mm: 1150,
    },
    {
      p1: new THREE.Vector3(0.7, 0, 0),
      p2: new THREE.Vector3(0.7, 0.144, 0),
      ext1: new THREE.Vector3(0.4, 0, 0),
      ext2: new THREE.Vector3(0.4, 0.144, 0),
      mm: 144,
    },
    {
      p1: new THREE.Vector3(0.75, 0.14, -0.6),
      p2: new THREE.Vector3(0.75, 1.72, -0.6),
      ext1: new THREE.Vector3(0.4, 0.14, -0.6),
      ext2: new THREE.Vector3(0.2, 1.72, -0.6),
      mm: 1580,
    },
  ];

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
