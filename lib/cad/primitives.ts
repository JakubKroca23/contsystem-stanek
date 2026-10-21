import * as THREE from "three";

export function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  cast = true,
  receive = true,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

export function cyl(
  parent: THREE.Object3D,
  rTop: number,
  rBot: number,
  h: number,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  segments = 24,
  cast = true,
  receive = true,
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segments), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

export function sphere(
  parent: THREE.Object3D,
  r: number,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  segments = 20,
) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, segments, segments), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

export function torus(
  parent: THREE.Object3D,
  radius: number,
  tube: number,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rotX = 0,
) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 28), material);
  mesh.position.set(x, y, z);
  mesh.rotation.x = rotX;
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

export function plane(
  parent: THREE.Object3D,
  w: number,
  h: number,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rotY = 0,
) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  parent.add(mesh);
  return mesh;
}
