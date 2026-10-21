"use client";

import { useEffect, useMemo, useRef } from "react";
import { useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { publicPath } from "@/lib/public-path";
import { buildDimensionGroup, disposeCadRoot, type DimLine } from "@/lib/cad/dimensions";
import { canvasTexture } from "./materials";

const FLAG_URL = publicPath("/models/vlajka_contsystem.glb");
/** Model base is at Y = −0.4 m — lift so it sits on the booth floor. */
const Y_LIFT = 0.4;

/** Cloth bounds in model space (from GLB). Tip at −X, pole at X≈0. */
const CLOTH = { x0: -0.8, x1: 0, y0: 0, y1: 3.4 };

function flagDimensions(): DimLine[] {
  return [
    {
      p1: new THREE.Vector3(-0.8, 0.03, 0.35),
      p2: new THREE.Vector3(0.2, 0.03, 0.35),
      ext1: new THREE.Vector3(-0.8, 0.03, 0.2),
      ext2: new THREE.Vector3(0.2, 0.03, 0.2),
      mm: 1000,
    },
    {
      p1: new THREE.Vector3(0.4, 0.4, 0),
      p2: new THREE.Vector3(0.4, 3.8, 0),
      ext1: new THREE.Vector3(0.2, 0.4, 0),
      ext2: new THREE.Vector3(0.2, 3.8, 0),
      mm: 3400,
    },
    {
      p1: new THREE.Vector3(0.55, 0, 0),
      p2: new THREE.Vector3(0.55, 3.8, 0),
      ext1: new THREE.Vector3(0.2, 0, 0),
      ext2: new THREE.Vector3(0.2, 3.8, 0),
      mm: 3800,
    },
  ];
}

function imageSize(image: CanvasImageSource) {
  const el = image as HTMLImageElement;
  return {
    w: el.naturalWidth || el.width || 1,
    h: el.naturalHeight || el.height || 1,
  };
}

/**
 * ContSystem print is a full feather silhouette laid horizontal:
 * long axis = ContSystem text (left→right, tip on the right), short axis = across.
 * Standing flag: long axis → height (Y), short axis → tip←pole (X).
 */
function remapClothToFlagArt(mesh: THREE.Mesh, clothIndex: number) {
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (!pos || !uv) return;

  const clothVerts = new Set<number>();
  const index = geo.index;
  if (geo.groups.length > 0) {
    for (const g of geo.groups) {
      if (g.materialIndex !== clothIndex) continue;
      for (let i = g.start; i < g.start + g.count; i += 1) {
        clothVerts.add(index ? index.getX(i) : i);
      }
    }
  }
  if (clothVerts.size === 0) {
    for (let i = 0; i < pos.count; i += 1) {
      if (Math.abs(pos.getZ(i)) < 0.03 && pos.getX(i) <= 0.02) clothVerts.add(i);
    }
  }

  const spanX = CLOTH.x1 - CLOTH.x0 || 1;
  const spanY = CLOTH.y1 - CLOTH.y0 || 1;
  for (const i of clothVerts) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Texture U (long / ContSystem) follows flag height; tip of print (U=1) → top.
    const u = THREE.MathUtils.clamp((y - CLOTH.y0) / spanY, 0, 1);
    // Texture V (short) follows tip←pole; V=0 near pole (+X), V=1 toward tip (−X).
    const v = THREE.MathUtils.clamp((CLOTH.x1 - x) / spanX, 0, 1);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/** Full ContSystem flag art — keep black fill + white ContSystem + contour. */
function contsystemClothMap(logo: CanvasImageSource) {
  const { w, h } = imageSize(logo);
  return canvasTexture(w, h, (ctx) => {
    ctx.fillStyle = "#0a0a0c";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(logo, 0, 0, w, h);
  });
}

/** Comet: white cloth, logo enlarged + stretched. Same UV as ContSystem. */
function cometClothMap(logo: CanvasImageSource) {
  // Wide canvas: U = along flag height, V = across (matches remapClothToFlagArt).
  return canvasTexture(2048, 512, (ctx, canvas) => {
    ctx.fillStyle = "#f7f8fa";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const { w: iw, h: ih } = imageSize(logo);
    // A bit more size + stretch along the flag.
    const maxAlong = canvas.width * 0.78;
    const maxAcross = canvas.height * 0.66;
    const scale = Math.min(maxAlong / iw, maxAcross / ih);
    const stretch = 1.14;
    const dw = iw * scale * stretch;
    const dh = ih * scale;
    ctx.drawImage(logo, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
  });
}

function findClothIndex(mats: THREE.MeshStandardMaterial[]) {
  let i = mats.findIndex((m) => m.name === "cloth");
  if (i < 0) i = mats.findIndex((m) => m.color.r < 0.08 && m.color.g < 0.08 && m.color.b < 0.08);
  if (i < 0 && mats.length > 1) i = 1;
  return i;
}

function prepareFlagClone(
  scene: THREE.Object3D,
  variant: "cs" | "comet",
  logoImage: CanvasImageSource,
): { root: THREE.Group; owned: THREE.Material[] } {
  const root = new THREE.Group();
  root.name = variant === "cs" ? "flag-cs-glb" : "flag-comet-glb";

  const clone = scene.clone(true);
  const owned: THREE.Material[] = [];
  const map = variant === "cs" ? contsystemClothMap(logoImage) : cometClothMap(logoImage);

  clone.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const mats = srcMats.map((m) => {
      const c = (m as THREE.MeshStandardMaterial).clone();
      owned.push(c);
      return c;
    });
    mesh.material = mats.length === 1 ? mats[0] : mats;

    const clothIndex = findClothIndex(mats);
    if (clothIndex < 0) return;

    mesh.geometry = mesh.geometry.clone();
    remapClothToFlagArt(mesh, clothIndex);

    const cloth = mats[clothIndex];
    cloth.side = THREE.DoubleSide;
    cloth.roughness = 0.82;
    cloth.metalness = 0.02;
    cloth.color.set("#ffffff");
    cloth.map = map;
    cloth.needsUpdate = true;
  });

  const body = new THREE.Group();
  body.position.y = Y_LIFT;
  body.add(clone);
  root.add(body);

  return { root, owned };
}

function FlagGlb({
  variant,
  selected,
}: {
  variant: "cs" | "comet";
  selected?: boolean;
}) {
  const { scene } = useGLTF(FLAG_URL);
  const logoUrl =
    variant === "cs"
      ? publicPath("/brand/contsystem-flag.png")
      : publicPath("/brand/comet-logo.png");
  const logoTex = useTexture(logoUrl);
  const selectedRef = useRef(!!selected);
  selectedRef.current = !!selected;

  const img = logoTex.image as HTMLImageElement | undefined;
  const ready = !!(img && (img.naturalWidth || img.width));

  const { root, owned, dimensionGroup } = useMemo(() => {
    const prepared = prepareFlagClone(scene, variant, logoTex.image as CanvasImageSource);
    const dimensionGroup = buildDimensionGroup(flagDimensions());
    prepared.root.add(dimensionGroup);
    return { ...prepared, dimensionGroup };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, variant, logoTex, ready]);

  useEffect(() => {
    return () => {
      disposeCadRoot(root, owned);
    };
  }, [root, owned]);

  useEffect(() => {
    dimensionGroup.visible = !!selected;
  }, [selected, dimensionGroup]);

  dimensionGroup.visible = selectedRef.current;

  return <primitive object={root} />;
}

export function CadFlagContsystem({ selected }: { selected?: boolean }) {
  return <FlagGlb variant="cs" selected={selected} />;
}

export function CadFlagComet({ selected }: { selected?: boolean }) {
  return <FlagGlb variant="comet" selected={selected} />;
}

useGLTF.preload(FLAG_URL);
useTexture.preload(publicPath("/brand/contsystem-flag.png"));
useTexture.preload(publicPath("/brand/comet-logo.png"));
