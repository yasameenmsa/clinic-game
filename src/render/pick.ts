import * as THREE from 'three';

/** Raycast from a normalized device pointer and return the nearest pickId, if any. */
export function pickAt(
  root: THREE.Object3D,
  camera: THREE.Camera,
  pointer: THREE.Vector2,
): string | null {
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(root, true);
  for (const hit of hits) {
    let node: THREE.Object3D | null = hit.object;
    while (node) {
      const pickId = node.userData['pickId'];
      if (typeof pickId === 'string') {
        return pickId;
      }
      node = node.parent;
    }
  }
  return null;
}
