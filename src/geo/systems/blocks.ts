import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { CRYSTAL_PALETTE, SOLID_PALETTE, materialFor, solidMaterialFor } from './textures';
import type { BlockKind, MaterialName } from '../host';

export interface Block {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  kind: BlockKind;
  mass: number;
  material: MaterialName;
}

export const MATERIAL_PHYSICS: Record<
  MaterialName,
  { density: number; friction: number; restitution: number; color: number; roughness: number }
> = {
  solid:  { density: 0.9, friction: 0.8,  restitution: 0.05, color: 0xf59e0b, roughness: 0.42 },
  wood:   { density: 0.6, friction: 0.8,  restitution: 0.05, color: 0xb07a45, roughness: 0.85 },
  stone:   { density: 2.4, friction: 0.9,  restitution: 0.02, color: 0x8a8f96, roughness: 0.95 },
  steel:   { density: 7.8, friction: 0.45, restitution: 0.15, color: 0x5a6b7a, roughness: 0.35 },
  brass:   { density: 8.5, friction: 0.42, restitution: 0.14, color: 0xc8a252, roughness: 0.3 },
  rubber:  { density: 1.1, friction: 1.0,  restitution: 0.75, color: 0x33383f, roughness: 0.9 },
  glass:   { density: 2.5, friction: 0.25, restitution: 0.1,  color: 0x9fd4e8, roughness: 0.1 },
  crystal: { density: 2.6, friction: 0.22, restitution: 0.12, color: 0xa855f7, roughness: 0.04 },
  ceramic: { density: 2.2, friction: 0.35, restitution: 0.08, color: 0xd97b54, roughness: 0.16 },
  energy: { density: 0.4, friction: 0.35, restitution: 0.35, color: 0x22d3ee, roughness: 0.2 },
};

const MATERIAL_NAMES = Object.keys(MATERIAL_PHYSICS) as MaterialName[];
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Blocks {
  readonly list: Block[] = [];
  private _totalMass = 0;

  constructor(
    private scene: THREE.Scene,
    private world: RAPIER.World,
    private materialPool: MaterialName[] = MATERIAL_NAMES,
  ) {}

  get count(): number {
    return this.list.length;
  }

  get totalMass(): number {
    return this._totalMass;
  }

  spawn(
    kind: BlockKind,
    pos: THREE.Vector3,
    forceMaterial?: MaterialName,
    fixedScale?: number,
    upright = false,
    customQuat?: THREE.Quaternion,
  ): Block {
    const s = fixedScale ?? rand(0.82, 1.24);
    const rotation = customQuat
      ? customQuat.clone()
      : upright
        ? new THREE.Quaternion()
        : new THREE.Quaternion().setFromEuler(
            new THREE.Euler(rand(-0.25, 0.25), rand(0, Math.PI * 2), rand(-0.25, 0.25)),
          );
    const pool = this.materialPool.length > 0 ? this.materialPool : MATERIAL_NAMES;
    // River rocks are always natural dark stone (never bright solid/neon/crystal colors)
    const material: MaterialName =
      kind === 'riverrock'
        ? 'stone'
        : (forceMaterial ?? pool[Math.floor(Math.random() * pool.length)]);
    const mat = MATERIAL_PHYSICS[material];

    const volume =
      kind === 'sphere'
        ? (4 / 3) * Math.PI * (0.55 * s) ** 3
        : kind === 'riverrock'
          ? (4 / 3) * Math.PI * (0.58 * s) ** 3 * 0.72
          : kind === 'cylinder'
          ? Math.PI * (0.5 * s) ** 2 * (1.2 * s)
          : kind === 'plank'
            ? 2.4 * 0.28 * 0.9 * s ** 3
            : kind === 'beam'
              ? 0.45 * 2.6 * 0.45 * s ** 3
              : kind === 'wedge'
                ? 0.5 * s ** 3
                : kind === 'lpiece'
                  ? (1.8 * 0.6 + 0.6 * 1.2) * 0.9 * s ** 3
                  : s ** 3;
    const mass = volume * mat.density;

    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setRotation(rotation)
        .setLinearDamping(THREE.MathUtils.clamp(0.35 / (mass + 0.15), 0.02, 0.6))
        .setAngularDamping(0.18)
        .setGravityScale(THREE.MathUtils.clamp(0.9 + mass * 0.05, 0.9, 1.16)),
    );

    const { geo, descs, cached } = buildBlockGeometryAndColliders(kind, s);
    for (const desc of descs) {
      this.world.createCollider(
        desc.setFriction(mat.friction).setRestitution(mat.restitution).setDensity(mat.density),
        body,
      );
    }

    let meshMat: THREE.MeshPhysicalMaterial;
    let ownsMaterial = false;
    if (kind === 'riverrock') {
      // Smooth water-worn dark river pebbles (basalt, slate, charcoal, ironstone)
      const DARK_ROCK_PALETTE = [0x24282d, 0x2c3035, 0x35383c, 0x302d29, 0x282d32, 0x3c3f43];
      const rockColor = DARK_ROCK_PALETTE[Math.floor(Math.random() * DARK_ROCK_PALETTE.length)];
      meshMat = new THREE.MeshPhysicalMaterial({
        color: rockColor,
        roughness: rand(0.38, 0.56),
        metalness: 0.04,
        clearcoat: 0.24,
        clearcoatRoughness: 0.42,
        envMapIntensity: 0.72,
      });
      ownsMaterial = true;
    } else {
      meshMat =
        material === 'solid'
          ? solidMaterialFor(SOLID_PALETTE[Math.floor(Math.random() * SOLID_PALETTE.length)])
          : materialFor(material);
      if (material === 'energy') {
        meshMat = meshMat.clone();
        ownsMaterial = true;
        const hues = [0x00cfff, 0xff2bd6, 0xff8a00, 0x7c3aed, 0xff2b6a, 0x00ffa3];
        meshMat.emissive = new THREE.Color(hues[Math.floor(Math.random() * hues.length)]);
      } else if (material === 'crystal') {
        meshMat = meshMat.clone();
        ownsMaterial = true;
        const tint = new THREE.Color(
          CRYSTAL_PALETTE[Math.floor(Math.random() * CRYSTAL_PALETTE.length)],
        );
        meshMat.color = tint;
        meshMat.attenuationColor = tint;
        meshMat.emissive = tint;
      }
    }

    const mesh = new THREE.Mesh(geo, meshMat);
    mesh.castShadow = mesh.receiveShadow = true;
    const block: Block = { mesh, body, kind, mass, material };
    mesh.userData.block = block;
    mesh.userData.ownsMaterial = ownsMaterial;
    mesh.userData.cachedGeo = cached;
    this.scene.add(mesh);
    this.list.push(block);
    this._totalMass += mass;
    return block;
  }

  spawnMixed(n: number, height: number): void {
    const kinds: BlockKind[] = ['box', 'cylinder', 'sphere', 'plank', 'wedge', 'lpiece', 'beam', 'riverrock'];
    for (let i = 0; i < n; i++) {
      this.spawn(
        kinds[i % kinds.length],
        new THREE.Vector3(rand(-4, 4), height + i * 0.85, rand(-4, 4)),
      );
    }
  }

  clear(): void {
    for (const { mesh, body } of this.list) {
      this.scene.remove(mesh);
      if (!mesh.userData.cachedGeo) {
        mesh.geometry.dispose();
      }
      if (mesh.userData.ownsMaterial) {
        (mesh.material as THREE.Material).dispose();
      }
      this.world.removeRigidBody(body);
    }
    this.list.length = 0;
    this._totalMass = 0;
  }

  sync(): void {
    for (const { mesh, body } of this.list) {
      const p = body.translation();
      const q = body.rotation();
      mesh.position.set(p.x, p.y, p.z);
      mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
  }
}

const geoCache = new Map<string, THREE.BufferGeometry>();

function cachedGeo(key: string, create: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const hit = geoCache.get(key);
  if (hit) return hit;
  const g = create();
  geoCache.set(key, g);
  return g;
}

export function disposeGeometryCache(): void {
  for (const g of geoCache.values()) g.dispose();
  geoCache.clear();
}

export function createBlockPreviewGeometry(kind: BlockKind, s = 1.0): THREE.BufferGeometry {
  return buildBlockGeometryAndColliders(kind, s).geo.clone();
}

function buildBlockGeometryAndColliders(
  kind: BlockKind,
  s: number,
): { geo: THREE.BufferGeometry; descs: RAPIER.ColliderDesc[]; cached: boolean } {
  const descs: RAPIER.ColliderDesc[] = [];
  const qScale = Math.round(s * 20) / 20;
  const key = `${kind}:${qScale}`;
  let geo: THREE.BufferGeometry;
  let cached = true;

  if (kind === 'cylinder') {
    geo = cachedGeo(key, () => new THREE.CylinderGeometry(0.5 * qScale, 0.5 * qScale, 1.2 * qScale, 32));
    descs.push(RAPIER.ColliderDesc.cylinder(0.6 * qScale, 0.5 * qScale));
  } else if (kind === 'sphere') {
    geo = cachedGeo(key, () => new THREE.SphereGeometry(0.55 * qScale, 32, 24));
    descs.push(RAPIER.ColliderDesc.ball(0.55 * qScale));
  } else if (kind === 'plank') {
    geo = cachedGeo(key, () => new RoundedBoxGeometry(2.4 * qScale, 0.28 * qScale, 0.9 * qScale, 3, 0.045 * qScale));
    descs.push(RAPIER.ColliderDesc.cuboid(1.2 * qScale, 0.14 * qScale, 0.45 * qScale));
  } else if (kind === 'beam') {
    geo = cachedGeo(key, () => new RoundedBoxGeometry(0.45 * qScale, 2.6 * qScale, 0.45 * qScale, 3, 0.055 * qScale));
    descs.push(RAPIER.ColliderDesc.cuboid(0.225 * qScale, 1.3 * qScale, 0.225 * qScale));
  } else if (kind === 'riverrock') {
    cached = false;
    const { geo: rockGeo, points } = riverRockGeometry(s);
    geo = rockGeo;
    const hull = RAPIER.ColliderDesc.convexHull(points);
    if (hull) descs.push(hull);
    else descs.push(RAPIER.ColliderDesc.ball(0.48 * s));
  } else if (kind === 'wedge') {
    geo = cachedGeo(key, () => wedgeGeometry(qScale));
    const hull = RAPIER.ColliderDesc.convexHull(wedgePoints(qScale));
    if (hull) descs.push(hull);
  } else if (kind === 'lpiece') {
    geo = cachedGeo(key, () => lGeometry(qScale));
    descs.push(
      RAPIER.ColliderDesc.cuboid(0.9 * qScale, 0.3 * qScale, 0.45 * qScale).setTranslation(0, -0.6 * qScale, 0),
      RAPIER.ColliderDesc.cuboid(0.3 * qScale, 0.6 * qScale, 0.45 * qScale).setTranslation(-0.6 * qScale, 0.3 * qScale, 0),
    );
  } else {
    geo = cachedGeo(key, () => new RoundedBoxGeometry(qScale, qScale, qScale, 4, 0.08 * qScale));
    descs.push(RAPIER.ColliderDesc.cuboid(qScale / 2, qScale / 2, qScale / 2));
  }
  return { geo, descs, cached };
}

function riverRockGeometry(s: number): { geo: THREE.BufferGeometry; points: Float32Array } {
  // Use indexed SphereGeometry (NOT non-indexed IcosahedronGeometry) so
  // computeVertexNormals() averages shared vertices into silky-smooth normals
  // with zero flat triangle faceting.
  const geo = new THREE.SphereGeometry(0.62 * s, 36, 26);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const seed = Math.random() * 100;
  const sx = rand(0.88, 1.32);
  const sy = rand(0.52, 0.78);
  const sz = rand(0.82, 1.24);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const wobble =
      1 +
      0.08 * Math.sin(x * 2.6 + seed) * Math.cos(z * 2.4 - seed * 0.4) +
      0.06 * Math.sin(y * 3.1 + seed * 1.3);
    pos.setXYZ(i, x * sx * wobble, y * sy * wobble, z * sz * wobble);
  }
  geo.computeVertexNormals();
  // Subsample vertices for a lightweight, fast Rapier convexHull collider
  const hullGeo = new THREE.IcosahedronGeometry(0.62 * s, 1);
  const hPos = hullGeo.getAttribute('position') as THREE.BufferAttribute;
  const pts = new Float32Array(hPos.count * 3);
  for (let i = 0; i < hPos.count; i++) {
    const x = hPos.getX(i);
    const y = hPos.getY(i);
    const z = hPos.getZ(i);
    const wobble =
      1 +
      0.08 * Math.sin(x * 2.6 + seed) * Math.cos(z * 2.4 - seed * 0.4) +
      0.06 * Math.sin(y * 3.1 + seed * 1.3);
    pts[i * 3] = x * sx * wobble;
    pts[i * 3 + 1] = y * sy * wobble;
    pts[i * 3 + 2] = z * sz * wobble;
  }
  hullGeo.dispose();
  return { geo, points: pts };
}

function wedgePoints(s: number): Float32Array {
  const a = 0.6 * s, b = 0.6 * s, c = 0.5 * s;
  return new Float32Array([
    -a, -b, -c, a, -b, -c, -a, b, -c,
    -a, -b, c, a, -b, c, -a, b, c,
  ]);
}

function wedgeGeometry(s: number): THREE.BufferGeometry {
  // Single watertight chamfered triangular prism via ExtrudeGeometry.
  // The old hand-coded vertex list had EVERY face wound inside-out, causing
  // backface culling to make facets vanish and flake out as you orbited.
  const a = 0.6 * s;
  const b = 0.6 * s;
  const c = 0.5 * s;
  const bv = 0.04 * s;
  const shape = new THREE.Shape();
  shape.moveTo(-a + bv, -b + bv);
  shape.lineTo(a - bv * 1.4, -b + bv);
  shape.lineTo(-a + bv, b - bv * 1.4);
  shape.closePath();

  const depth = c * 2 - bv * 2;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bv,
    bevelSize: bv,
    bevelSegments: 2,
    curveSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / s + 0.5, uv.getY(i) / s + 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}

function lGeometry(s: number): THREE.BufferGeometry {
  // Single watertight extruded L-shape with chamfered bevels — eliminates every
  // internal coplanar face & elbow Z-fighting seam that merged boxes produced.
  const bv = 0.045 * s;
  const shape = new THREE.Shape();
  // Footprint matches colliders: x in [-0.9s, +0.9s], y in [-0.9s, +0.9s]
  shape.moveTo(-0.9 * s + bv, -0.9 * s + bv);
  shape.lineTo(0.9 * s - bv, -0.9 * s + bv);
  shape.lineTo(0.9 * s - bv, -0.3 * s - bv);
  shape.lineTo(-0.3 * s - bv, -0.3 * s - bv);
  shape.lineTo(-0.3 * s - bv, 0.9 * s - bv);
  shape.lineTo(-0.9 * s + bv, 0.9 * s - bv);
  shape.closePath();

  const depth = 0.9 * s - bv * 2;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bv,
    bevelSize: bv,
    bevelSegments: 3,
    curveSegments: 4,
  });
  geo.translate(0, 0, -depth / 2);
  // Normalize UVs cleanly to block scale so PBR grain never stretches
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / s + 0.5, uv.getY(i) / s + 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}
