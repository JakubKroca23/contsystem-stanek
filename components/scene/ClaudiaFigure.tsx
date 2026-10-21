"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { publicPath } from "@/lib/public-path";

const CLAUDIA_URL = publicPath("/models/claudia/claudia.glb");
const DIF_URL = publicPath("/models/claudia/dif.jpg");
const NORM_URL = publicPath("/models/claudia/norm.jpg");
const GLOSS_URL = publicPath("/models/claudia/gloss.jpg");

/** GLB už má cm→m na armature (jako Eric); vnější scale by rozbil skinning. */
const STAND_SCALE = 1;

type Pose = "stand" | "sit";

const POSE_BONES = [
  "hip",
  "spine_01",
  "spine_02",
  "spine_03",
  "shoulder_l",
  "shoulder_r",
  "upperarm_l",
  "upperarm_r",
  "lowerarm_l",
  "lowerarm_r",
  "hand_l",
  "hand_r",
  "upperleg_l",
  "upperleg_r",
  "lowerleg_l",
  "lowerleg_r",
  "foot_l",
  "foot_r",
] as const;

type RestPose = {
  rot: Map<string, THREE.Euler>;
  pos: Map<string, THREE.Vector3>;
};

function findBone(root: THREE.Object3D, name: string): THREE.Bone | null {
  let found: THREE.Bone | null = null;
  root.traverse((obj) => {
    if (found) return;
    if ((obj as THREE.Bone).isBone && obj.name === name) found = obj as THREE.Bone;
  });
  return found;
}

function captureRest(root: THREE.Object3D): RestPose {
  const rot = new Map<string, THREE.Euler>();
  const pos = new Map<string, THREE.Vector3>();
  for (const name of POSE_BONES) {
    const bone = findBone(root, name);
    if (!bone) continue;
    rot.set(name, bone.rotation.clone());
    pos.set(name, bone.position.clone());
  }
  return { rot, pos };
}

function resetBones(root: THREE.Object3D, rest: RestPose) {
  for (const name of POSE_BONES) {
    const bone = findBone(root, name);
    const r = rest.rot.get(name);
    const p = rest.pos.get(name);
    if (!bone || !r || !p) continue;
    bone.rotation.copy(r);
    bone.position.copy(p);
  }
}

function addRot(root: THREE.Object3D, name: string, xDeg: number, yDeg: number, zDeg: number) {
  const bone = findBone(root, name);
  if (!bone) return;
  bone.rotation.x += THREE.MathUtils.degToRad(xDeg);
  bone.rotation.y += THREE.MathUtils.degToRad(yDeg);
  bone.rotation.z += THREE.MathUtils.degToRad(zDeg);
}

function flushSkeleton(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) mesh.skeleton.update();
  });
}

function applyPose(root: THREE.Object3D, pose: Pose, rest: RestPose) {
  resetBones(root, rest);

  addRot(root, "upperarm_l", 0, 78, 0);
  addRot(root, "upperarm_r", 0, 78, 0);
  addRot(root, "lowerarm_l", 0, 10, 12);
  addRot(root, "lowerarm_r", 0, 10, -12);
  addRot(root, "shoulder_l", 0, 0, 6);
  addRot(root, "shoulder_r", 0, 0, -6);

  if (pose === "stand") {
    addRot(root, "upperleg_l", 0, 0, 2);
    addRot(root, "upperleg_r", 0, 0, -2);
    flushSkeleton(root);
    return;
  }

  // Sed: obě nohy dopředu (stejný znaménko — zrcadlené ± ohýbá jednu dozadu)
  addRot(root, "upperleg_l", 0, 0, 85);
  addRot(root, "lowerleg_l", 0, 0, -95);
  addRot(root, "foot_l", 0, 0, 22);
  addRot(root, "upperleg_r", 0, 0, 85);
  addRot(root, "lowerleg_r", 0, 0, -95);
  addRot(root, "foot_r", 0, 0, 22);
  addRot(root, "spine_01", 0, 0, 10);
  addRot(root, "spine_02", 0, 0, 6);
  addRot(root, "upperarm_l", 0, -8, -28);
  addRot(root, "upperarm_r", 0, -8, 28);
  addRot(root, "lowerarm_l", 0, 35, 20);
  addRot(root, "lowerarm_r", 0, 35, -20);

  const hip = findBone(root, "hip");
  // Kosti jsou stále v cm lokálně (scale na armature).
  if (hip) hip.position.y -= 45;

  flushSkeleton(root);
}

/** Gloss → roughness s dolní mezí, ať kůže/látka nejsou voskově lesklé. */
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
    const inv = 255 - data.data[i];
    const v = Math.min(255, Math.round(140 + inv * 0.45));
    data.data[i] = v;
    data.data[i + 1] = v;
    data.data[i + 2] = v;
  }
  ctx.putImageData(data, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function ClaudiaFigure({
  selected,
  figurePose = "stand",
}: {
  selected?: boolean;
  figurePose?: Pose;
}) {
  const { scene } = useGLTF(CLAUDIA_URL);
  const [dif, norm, gloss] = useTexture([DIF_URL, NORM_URL, GLOSS_URL]);
  const restRef = useRef<RestPose | null>(null);
  const roughnessRef = useRef<THREE.CanvasTexture | null>(null);

  const clone = useMemo(() => {
    const c = cloneSkinned(scene);
    c.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      // Stíny skinned meshů při orbitě hodně stojí.
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      // GLB z FBX má V osu opačně než glTF textury (flipY=false) → atlas sedí až po invertu.
      const uv = mesh.geometry.getAttribute("uv");
      if (uv && !mesh.geometry.userData.uvVFlipped) {
        for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - uv.getY(i));
        uv.needsUpdate = true;
        mesh.geometry.userData.uvVFlipped = true;
      }
    });
    return c;
  }, [scene]);

  useLayoutEffect(() => {
    for (const tex of [dif, norm, gloss]) {
      tex.flipY = false;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
    }
    dif.colorSpace = THREE.SRGBColorSpace;
    norm.colorSpace = THREE.NoColorSpace;
    gloss.colorSpace = THREE.NoColorSpace;

    roughnessRef.current?.dispose();
    const roughnessMap = invertGlossToRoughness(gloss);
    roughnessRef.current = roughnessMap;

    // Bez alphaMap — mask01 je jen oblečení; s alphaTest zmizí tělo.
    const mat = new THREE.MeshStandardMaterial({
      map: dif,
      normalMap: norm,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap,
      metalness: 0,
      roughness: 0.9,
      envMapIntensity: 0.25,
    });

    clone.traverse((obj) => {
      const mesh = obj as THREE.SkinnedMesh;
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

useGLTF.preload(CLAUDIA_URL);
