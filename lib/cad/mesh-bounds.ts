import * as THREE from "three";
import { BOOTH_D, BOOTH_W } from "@/lib/layout";

export type BoothAabb = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
};

export type LocalAabb = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
};

const _box = new THREE.Box3();
const _corner = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _localMat = new THREE.Matrix4();

function skipObject(obj: THREE.Object3D) {
  if (!obj.visible) return true;
  if (obj.name === "dimensions") return true;
  let p: THREE.Object3D | null = obj;
  while (p) {
    if (p.name === "dimensions") return true;
    p = p.parent;
  }
  return false;
}

/** Expand box by transformed geometry AABB corners (rigid approx; OK for CAD + skinned bind box). */
function expandByMesh(box: THREE.Box3, mesh: THREE.Mesh, matrixWorld: THREE.Matrix4) {
  const geom = mesh.geometry;
  if (!geom) return;
  if (!geom.boundingBox) geom.computeBoundingBox();
  const bb = geom.boundingBox;
  if (!bb || bb.isEmpty()) return;
  const min = bb.min;
  const max = bb.max;
  for (let ix = 0; ix < 2; ix += 1) {
    for (let iy = 0; iy < 2; iy += 1) {
      for (let iz = 0; iz < 2; iz += 1) {
        _corner.set(ix ? max.x : min.x, iy ? max.y : min.y, iz ? max.z : min.z);
        _corner.applyMatrix4(matrixWorld);
        box.expandByPoint(_corner);
      }
    }
  }
}

/**
 * World AABB of visible meshes under `root`, converted to booth-local metres
 * (origin = stánek 0,0 — odečti boothShift).
 */
export function computeBoothAabb(
  root: THREE.Object3D | null | undefined,
  boothShift: { x: number; z: number },
): BoothAabb | null {
  if (!root) return null;
  root.updateWorldMatrix(true, true);
  _box.makeEmpty();
  root.traverse((obj) => {
    if (skipObject(obj)) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    expandByMesh(_box, mesh, mesh.matrixWorld);
  });
  if (_box.isEmpty()) return null;
  return {
    minX: _box.min.x - boothShift.x,
    maxX: _box.max.x - boothShift.x,
    minZ: _box.min.z - boothShift.z,
    maxZ: _box.max.z - boothShift.z,
    minY: _box.min.y,
    maxY: _box.max.y,
  };
}

/**
 * AABB v lokálu `frame` (typicky RemotePoseLerp group) — pro W×D×H kóty modelu.
 */
export function computeLocalAabb(
  root: THREE.Object3D | null | undefined,
  frame: THREE.Object3D | null | undefined,
): LocalAabb | null {
  if (!root || !frame) return null;
  root.updateWorldMatrix(true, true);
  frame.updateWorldMatrix(true, true);
  _mat.copy(frame.matrixWorld).invert();
  _box.makeEmpty();
  root.traverse((obj) => {
    if (skipObject(obj)) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geom = mesh.geometry;
    if (!geom) return;
    if (!geom.boundingBox) geom.computeBoundingBox();
    const bb = geom.boundingBox;
    if (!bb || bb.isEmpty()) return;
    const min = bb.min;
    const max = bb.max;
    _localMat.multiplyMatrices(_mat, mesh.matrixWorld);
    for (let ix = 0; ix < 2; ix += 1) {
      for (let iy = 0; iy < 2; iy += 1) {
        for (let iz = 0; iz < 2; iz += 1) {
          _corner.set(ix ? max.x : min.x, iy ? max.y : min.y, iz ? max.z : min.z);
          _corner.applyMatrix4(_localMat);
          _box.expandByPoint(_corner);
        }
      }
    }
  });
  if (_box.isEmpty()) return null;
  return {
    minX: _box.min.x,
    maxX: _box.max.x,
    minY: _box.min.y,
    maxY: _box.max.y,
    minZ: _box.min.z,
    maxZ: _box.max.z,
  };
}

export function boothAabbOverflow(aabb: BoothAabb) {
  return {
    left: Math.max(0, -aabb.minX),
    right: Math.max(0, aabb.maxX - BOOTH_W),
    back: Math.max(0, -aabb.minZ),
    front: Math.max(0, aabb.maxZ - BOOTH_D),
  };
}

export function boothAabbOutside(aabb: BoothAabb, eps = 0.04) {
  const o = boothAabbOverflow(aabb);
  return o.left > eps || o.right > eps || o.front > eps || o.back > eps;
}
