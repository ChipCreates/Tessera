import type * as THREE from 'three';

/**
 * Remove an Object3D subtree from a scene (if provided) and safely dispose
 * all unique geometries, materials, and standard PBR texture maps inside it.
 */
export function disposeObjectTree(
  root: THREE.Object3D,
  scene?: THREE.Scene,
  opts: { disposeMaps?: boolean } = {},
): void {
  scene?.remove(root);
  const { disposeMaps = true } = opts;
  const disposedMats = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    mesh.geometry?.dispose();
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (!raw) return;
    const mats = Array.isArray(raw) ? raw : [raw];
    for (const m of mats) {
      if (disposedMats.has(m)) continue;
      disposedMats.add(m);
      if (disposeMaps) {
        const std = m as THREE.MeshStandardMaterial;
        for (const tex of [std.map, std.normalMap, std.bumpMap, std.roughnessMap, std.emissiveMap]) {
          if (tex && !disposedTextures.has(tex)) {
            disposedTextures.add(tex);
            tex.dispose();
          }
        }
      }
      m.dispose();
    }
  });
}
