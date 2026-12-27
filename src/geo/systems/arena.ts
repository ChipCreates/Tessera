import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";

export const ARENA_HALF = 7;

/** Ground slab plus low invisible walls that keep the pile in frame. */
export function buildArena(scene: THREE.Scene, world: RAPIER.World): void {
  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA_HALF * 2 + 4, 1, ARENA_HALF * 2 + 4),
    new THREE.MeshStandardMaterial({ color: 0x212e3d, roughness: 0.95, metalness: 0 }),
  );
  ground.name = "ground";
  ground.position.y = -0.5;
  ground.receiveShadow = true;
  scene.add(ground);
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(ARENA_HALF + 2, 0.5, ARENA_HALF + 2)
      .setTranslation(0, -0.5, 0)
      .setFriction(0.9),
  );
  const walls: Array<[number, number, number, number]> = [
    [ARENA_HALF + 0.5, 0, 0.5, ARENA_HALF + 1],
    [-ARENA_HALF - 0.5, 0, 0.5, ARENA_HALF + 1],
    [0, ARENA_HALF + 0.5, ARENA_HALF + 1, 0.5],
    [0, -ARENA_HALF - 0.5, ARENA_HALF + 1, 0.5],
  ];
  for (const [x, z, hx, hz] of walls) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, 2, hz).setTranslation(x, 2, z));
  }
}
