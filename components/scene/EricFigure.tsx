"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { publicPath } from "@/lib/public-path";

const ERIC_URL = publicPath("/models/eric/eric.glb");
const DIF_URL = publicPath("/models/eric/dif.jpg");
const NORM_URL = publicPath("/models/eric/norm.jpg");
const GLOSS_URL = publicPath("/models/eric/gloss.jpg");

/** Model world height ≈ 1.86 m → ~1.78 m standing. */
const STAND_SCALE = 1.78 / 1.86;

type Pose = "stand" | "sit";

const SIT_BONES = [
  "hip",
  "spine_01",
  "spine_02",
  "spine_03",
  "upperleg_l",
  "upperleg_r",
  "lowerleg_l",
  "lowerleg_r",
  "foot_l",
  "foot_r",
] as const;

function findBone(root: THREE.Object3D, name: string): THREE.Bone | null {
  let found: THREE.Bone | null = null;
  root.traverse((obj) => {
    if (found) return;
    if ((obj as THREE.Bone).isBone && obj.name === name) found = obj as THREE.Bone;
  });
  return found;
}

function captureRest(root: THREE.Object3D) {
  const rot = new Map<string, THREE.Euler>();
  const pos = new Map<string, THREE.Vector3>();
  for (const name of SIT_BONES) {
    const bone = findBone(root, name);
    if (!bone) continue;
    rot.set(name, bone.rotation.clone());
    pos.set(name, bone.position.clone());
  }
  return { rot, pos };
}

function applyPose(
  root: THREE.Object3D,
  pose: Pose,
  rest: ReturnType<typeof captureRest>,
) {
  for (const name of SIT_BONES) {
    const bone = findBone(root, name);
    const r = rest.rot.get(name);
    const p = rest.pos.get(name);
    if (!bone || !r || !p) continue;
    bone.rotation.copy(r);
    bone.position.copy(p);
  }

  if (pose !== "sit") {
    root.updateMatrixWorld(true);
    root.traverse((obj) => {
      const mesh = obj as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh) mesh.skeleton.update();
    });
    return;
  }

  const deg = THREE.MathUtils.degToRad;
  const ul = findBone(root, "upperleg_l");
  const ur = findBone(root, "upperleg_r");
  const ll = findBone(root, "lowerleg_l");
  const lr = findBone(root, "lowerleg_r");
  const fl = findBone(root, "foot_l");
  const fr = findBone(root, "foot_r");
  const s1 = findBone(root, "spine_01");
  const s2 = findBone(root, "spine_02");
  const hip = findBone(root, "hip");

  // Nohy podél lokálního ±X → ohyb v Z (stehno nahoru, koleno, chodidlo).
  if (ul) ul.rotation.z += deg(85);
  if (ll) ll.rotation.z += deg(-95);
  if (fl) fl.rotation.z += deg(20);
  if (ur) ur.rotation.z += deg(-85);
  if (lr) lr.rotation.z += deg(95);
  if (fr) fr.rotation.z += deg(-20);
  if (s1) s1.rotation.z += deg(12);
  if (s2) s2.rotation.z += deg(8);
  // Posazení pánve na výšku sedáku židle (~0.48–0.50 m po scale).
  if (hip) hip.position.y -= 45;

  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) mesh.skeleton.update();
  });
}

function invertGlossToRoughness(map: THREE.Texture): THREE.CanvasTexture {
  const img = map.image as HTMLImageElement | ImageBitmap;
  const w = ("naturalWidth" in img ? img.naturalWidth : img.width) || 1;
  const h = ("naturalHeight" in img ? img.naturalHeight : img.height) || 1;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img as CanvasImageSource, 0, 0);
  const data = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < data.data.length; i += 4) {
    data.data[i] = 255 - data.data[i];
    data.data[i + 1] = 255 - data.data[i + 1];
    data.data[i + 2] = 255 - data.data[i + 2];
  }
  ctx.putImageData(data, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function EricFigure({
  selected,
  figurePose = "stand",
}: {
  selected?: boolean;
  figurePose?: Pose;
}) {
  const { scene } = useGLTF(ERIC_URL);
  const [dif, norm, gloss] = useTexture([DIF_URL, NORM_URL, GLOSS_URL]);
  const restRef = useRef<ReturnType<typeof captureRest> | null>(null);
  const roughnessRef = useRef<THREE.CanvasTexture | null>(null);

  const clone = useMemo(() => {
    const c = cloneSkinned(scene);
    c.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    });
    return c;
  }, [scene]);

  useLayoutEffect(() => {
    dif.colorSpace = THREE.SRGBColorSpace;
    dif.flipY = false;
    dif.needsUpdate = true;
    norm.flipY = false;
    norm.needsUpdate = true;
    gloss.flipY = false;
    gloss.needsUpdate = true;

    roughnessRef.current?.dispose();
    const roughnessMap = invertGlossToRoughness(gloss);
    roughnessRef.current = roughnessMap;

    const mat = new THREE.MeshStandardMaterial({
      map: dif,
      normalMap: norm,
      roughnessMap,
      metalness: 0.04,
      roughness: 0.55,
      envMapIntensity: 0.9,
    });

    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = mat;
    });

    return () => {
      mat.dispose();
      roughnessMap.dispose();
      roughnessRef.current = null;
    };
  }, [clone, dif, gloss, norm]);

  useLayoutEffect(() => {
    if (!restRef.current) restRef.current = captureRest(clone);
    applyPose(clone, figurePose, restRef.current);
  }, [clone, figurePose]);

  useEffect(() => {
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat?.emissive) return;
      mat.emissive.set(selected ? "#12304a" : "#000000");
      mat.emissiveIntensity = selected ? 0.12 : 0;
    });
  }, [clone, selected]);

  return (
    <group scale={STAND_SCALE}>
      <primitive object={clone} />
    </group>
  );
}

useGLTF.preload(ERIC_URL);
