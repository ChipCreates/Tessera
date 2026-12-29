import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

export const ARENA_HALF = 8;

/** Subtle procedural dark slate tabletop texture matching the material swatches. */
function createSlateFloorMap(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#242930';
  ctx.fillRect(0, 0, s, s);
  let seed = 9182;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const rx = 12 + rng() * 52;
    const ry = 6 + rng() * 24;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(62,70,82,0.16)' : 'rgba(20,24,29,0.2)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Builds the Geo Sandbox arena floor, recessed grid, and containment rim. */
export function buildArena(scene: THREE.Scene, world: RAPIER.World): THREE.Group {
  const group = new THREE.Group();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_HALF * 2, ARENA_HALF * 2),
    new THREE.MeshStandardMaterial({
      map: createSlateFloorMap(),
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.08,
    }),
  );
  ground.name = 'ground';
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const grid = new THREE.GridHelper(ARENA_HALF * 2, ARENA_HALF * 2, 0x4b5563, 0x2e3540);
  grid.position.y = 0.02;
  const gm = grid.material as THREE.Material;
  gm.transparent = true;
  gm.opacity = 0.35;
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
