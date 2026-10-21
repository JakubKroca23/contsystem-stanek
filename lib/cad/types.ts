import type * as THREE from "three";

export type CadHandle = {
  root: THREE.Object3D;
  setShowDimensions: (visible: boolean) => void;
  dispose: () => void;
};
