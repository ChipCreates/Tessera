import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

export const ARENA_HALF = 8;

/** Builds the Geo Sandbox arena floor, recessed grid, and containment rim. */
export function buildArena(scene: THREE.Scene, world: RAPIER.World): THREE.Group {
  const group = new THREE.Group();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_HALF * 2, ARENA_HALF * 2),
    new THREE.MeshStandardMaterial({
      color: 0x1d293a,
      roughness: 0.92,
      metalness: 0.05,
    }),
  );
  ground.name = 'ground';
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const grid = new THREE.GridHelper(ARENA_HALF * 2, ARENA_HALF * 2, 0x3b516e, 0x243448);
  grid.position.y = 0.02;
  group.add(grid);

  world.createCollider(
    RAPIER.ColliderDesc.cuboid(ARENA_HALF, 0.5, ARENA_HALF)
      .setTranslation(0, -0.5, 0)
      .setFriction(0.8),
  );

  // Low perimeter walls keep blocks inside the sandbox arena.
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x162030,
    roughness: 0.72,
    metalness: 0.25,
  });
  const wallH = 1.6;
  const wallT = 0.45;
  const walls: Array<[number, number, number, number, number]> = [
    [0, -ARENA_HALF - wallT / 2, ARENA_HALF * 2 + wallT * 2, wallH, wallT],
    [0, ARENA_HALF + wallT / 2, ARENA_HALF * 2 + wallT * 2, wallH, wallT],
    [-ARENA_HALF - wallT / 2, 0, wallT, wallH, ARENA_HALF * 2],
    [ARENA_HALF + wallT / 2, 0, wallT, wallH, ARENA_HALF * 2],
  ];
  for (const [x, z, w, h, d] of walls) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    m.position.set(x, h / 2 - 0.02, z);
    m.receiveShadow = true;
    group.add(m);
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, h / 2, z),
    );
  }
  scene.add(group);
  return group;
}
