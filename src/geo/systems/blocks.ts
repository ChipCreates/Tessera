import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { materialFor } from "./textures";

export type BlockKind = "box" | "cylinder" | "sphere" | "plank" | "wedge" | "lpiece" | "beam";

export interface Block {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  kind: BlockKind;
  /** Kilograms, from volume x material density. */
  mass: number;
  material: MaterialName;
}

export type MaterialName = "wood" | "stone" | "steel" | "rubber" | "glass" | "energy";

/** Density kg/m3-ish, friction, restitution, color. Materials behave, not just skin. */
export const MATERIALS: Record<MaterialName, { density: number; friction: number; restitution: number; color: number; roughness: number }> = {
  wood:   { density: 0.6, friction: 0.8,  restitution: 0.05, color: 0xb07a45, roughness: 0.85 },
  stone:  { density: 2.4, friction: 0.9,  restitution: 0.02, color: 0x8a8f96, roughness: 0.95 },
  steel:  { density: 7.8, friction: 0.45, restitution: 0.15, color: 0x5a6b7a, roughness: 0.35 },
  rubber: { density: 1.1, friction: 1.0,  restitution: 0.75, color: 0x33383f, roughness: 0.9 },
  glass:  { density: 2.5, friction: 0.25, restitution: 0.1,  color: 0x9fd4e8, roughness: 0.1 },
  energy: { density: 0.4, friction: 0.35, restitution: 0.35, color: 0x22d3ee, roughness: 0.2 },
};
const MATERIAL_NAMES = Object.keys(MATERIALS) as MaterialName[];

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Owns every dynamic block: spawn, clear, and mesh<->body sync.
 * Modes (Blast, Tower, ...) will define rules on top of this foundation;
 * they do not get their own physics.
 */
export class Blocks {
  readonly list: Block[] = [];

  constructor(
    private scene: THREE.Scene,
    private world: RAPIER.World,
  ) {}

  get count(): number {
    return this.list.length;
  }

  spawn(kind: BlockKind, pos: THREE.Vector3, forceMaterial?: MaterialName): Block {
    const s = rand(0.8, 1.3);
    const rotation = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(rand(-0.3, 0.3), rand(0, Math.PI * 2), rand(-0.3, 0.3)),
    );
    const material = forceMaterial ?? MATERIAL_NAMES[Math.floor(Math.random() * MATERIAL_NAMES.length)];
    const mat = MATERIALS[material];
    // Mass from volume x density: bigger and denser bodies push harder,
    // resist being pushed, and carry more momentum into a stack.
    const volume =
      kind === "sphere" ? (4 / 3) * Math.PI * (0.55 * s) ** 3
      : kind === "cylinder" ? Math.PI * (0.5 * s) ** 2 * (1.2 * s)
      : kind === "plank" ? 2.4 * 0.28 * 0.9 * s ** 3
      : kind === "beam" ? 0.45 * 2.6 * 0.45 * s ** 3
      : kind === "wedge" ? 0.5 * s ** 3
      : kind === "lpiece" ? (1.8 * 0.6 + 0.6 * 1.2) * 0.9 * s ** 3
      : s ** 3;
    const mass = volume * mat.density;
    // Gravity accelerates everything equally; what differs is air drag.
    // Light bodies get more linear damping (floatier), heavy ones almost
    // none, plus a small gravity-scale spread so big blocks visibly
    // out-fall small ones. Game feel, tuned, not a physics lecture.
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setRotation(rotation)
        .setLinearDamping(THREE.MathUtils.clamp(0.35 / (mass + 0.15), 0.01, 0.6))
        .setAngularDamping(0.15)
        .setGravityScale(THREE.MathUtils.clamp(0.88 + mass * 0.06, 0.88, 1.18)),
    );
    let geo: THREE.BufferGeometry;
    const descs: RAPIER.ColliderDesc[] = [];
    if (kind === "cylinder") {
      geo = new THREE.CylinderGeometry(0.5 * s, 0.5 * s, 1.2 * s, 24);
      descs.push(RAPIER.ColliderDesc.cylinder(0.6 * s, 0.5 * s));
    } else if (kind === "sphere") {
      geo = new THREE.SphereGeometry(0.55 * s, 24, 18);
      descs.push(RAPIER.ColliderDesc.ball(0.55 * s));
    } else if (kind === "plank") {
      geo = new THREE.BoxGeometry(2.4 * s, 0.28 * s, 0.9 * s);
      descs.push(RAPIER.ColliderDesc.cuboid(1.2 * s, 0.14 * s, 0.45 * s));
    } else if (kind === "beam") {
      geo = new THREE.BoxGeometry(0.45 * s, 2.6 * s, 0.45 * s);
      descs.push(RAPIER.ColliderDesc.cuboid(0.225 * s, 1.3 * s, 0.225 * s));
    } else if (kind === "wedge") {
      geo = wedgeGeometry(s);
      const hull = RAPIER.ColliderDesc.convexHull(wedgePoints(s));
      if (hull) descs.push(hull);
    } else if (kind === "lpiece") {
      geo = lGeometry(s);
      descs.push(
        RAPIER.ColliderDesc.cuboid(0.9 * s, 0.3 * s, 0.45 * s).setTranslation(0, -0.6 * s, 0),
        RAPIER.ColliderDesc.cuboid(0.3 * s, 0.9 * s, 0.45 * s).setTranslation(-0.6 * s, 0, 0),
      );
    } else {
      geo = new THREE.BoxGeometry(s, s, s);
      descs.push(RAPIER.ColliderDesc.cuboid(s / 2, s / 2, s / 2));
    }
    for (const desc of descs) {
      this.world.createCollider(
        desc.setFriction(mat.friction).setRestitution(mat.restitution).setDensity(mat.density),
        body,
      );
    }
    let meshMat = materialFor(material);
    if (material === "energy") {
      // Per-block neon hue: cyan, magenta, amber, violet.
      meshMat = meshMat.clone();
      const hues = [0x00cfff, 0xff2bd6, 0xff8a00, 0x7c3aed, 0xff2b6a, 0x00ffa3];
      meshMat.emissive = new THREE.Color(hues[Math.floor(Math.random() * hues.length)]);
    }
    const mesh = new THREE.Mesh(geo, meshMat);
    mesh.castShadow = mesh.receiveShadow = true;
    const block: Block = { mesh, body, kind, mass, material };
    mesh.userData.block = block;
    this.scene.add(mesh);
    this.list.push(block);
    return block;
  }

  spawnMixed(n: number, height: number): void {
    const kinds: BlockKind[] = ["box", "cylinder", "sphere", "plank", "wedge", "lpiece", "beam"];
    for (let i = 0; i < n; i++) {
      this.spawn(
        kinds[i % kinds.length],
        new THREE.Vector3(rand(-4, 4), height + i * 0.8, rand(-4, 4)),
      );
    }
  }

  clear(): void {
    for (const { mesh, body } of this.list) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      // Materials are shared per type (textures.ts) — never dispose here.
      this.world.removeRigidBody(body);
    }
    this.list.length = 0;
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

/** Wedge vertices: right-triangle prism, slope facing +x. */
function wedgePoints(s: number): Float32Array {
  const a = 0.6 * s, b = 0.6 * s, c = 0.5 * s;
  return new Float32Array([
    -a, -b, -c,  a, -b, -c,  -a, b, -c,
    -a, -b,  c,  a, -b,  c,  -a, b,  c,
  ]);
}

function wedgeGeometry(s: number): THREE.BufferGeometry {
  const a = 0.6 * s, b = 0.6 * s, c = 0.5 * s;
  const v: number[] = [
    // bottom
    -a,-b,-c,  a,-b,c,  a,-b,-c,   -a,-b,-c,  -a,-b,c,  a,-b,c,
    // back (vertical)
    -a,-b,-c,  -a,b,-c,  -a,b,c,   -a,-b,-c,  -a,b,c,  -a,-b,c,
    // slope
    a,-b,-c,  a,-b,c,  -a,b,c,     a,-b,-c,  -a,b,c,  -a,b,-c,
    // side -z
    -a,-b,-c,  a,-b,-c,  -a,b,-c,
    // side +z
    -a,-b,c,  -a,b,c,  a,-b,c,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  // Planar UVs from x/y so textures land sensibly on every face.
  const uv: number[] = [];
  for (let i = 0; i < v.length; i += 3) uv.push(v[i] / s + 0.5, v[i + 1] / s + 0.5);
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** L-piece: two boxes merged into one geometry (compound collider to match). */
function lGeometry(s: number): THREE.BufferGeometry {
  const foot = new THREE.BoxGeometry(1.8 * s, 0.6 * s, 0.9 * s);
  foot.translate(0, -0.6 * s, 0);
  const leg = new THREE.BoxGeometry(0.6 * s, 1.8 * s, 0.9 * s);
  leg.translate(-0.6 * s, 0, 0);
  return mergeGeometries([foot, leg]);
}

function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], norm: number[] = [], uv: number[] = [];
  for (const g of geos) {
    const flat = g.toNonIndexed();
    pos.push(...flat.getAttribute("position").array);
    norm.push(...flat.getAttribute("normal").array);
    uv.push(...flat.getAttribute("uv").array);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}
