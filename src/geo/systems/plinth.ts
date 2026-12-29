import * as THREE from 'three';
import { materialFor } from './textures';
import type { MaterialName } from '../host';

/**
 * Solid arena presentation (Chip, 2026-12-28): Blast is "Tetris meets
 * Jenga" — odd-shaped pieces stacking into a tower on a solid plinth,
 * not blocks floating inside a wireframe cage. These helpers build the
 * stepped stone/wood plinths, ground, and the one slim height gauge
 * that replaces the old corner posts / height rings / guide struts.
 * Gameplay surfaces stay at y = 0; everything here is below or outside
 * the playable footprint.
 */

/** PBR material cloned from the shared set, tinted, textures repeated. */
export function plinthMaterial(
  name: MaterialName,
  tint: number,
  repeat = 2,
): THREE.MeshPhysicalMaterial {
  if (name === 'stone') {
    return new THREE.MeshPhysicalMaterial({
      color: tint,
      roughness: 0.82,
      metalness: 0.04,
      clearcoat: 0.18,
      clearcoatRoughness: 0.5,
      envMapIntensity: 0.55,
    });
  }
  const mat = materialFor(name).clone();
  mat.color = new THREE.Color(tint);
  for (const key of ['map', 'normalMap', 'bumpMap', 'roughnessMap'] as const) {
    const tex = mat[key];
    if (tex) {
      const copy = tex.clone();
      copy.wrapS = copy.wrapT = THREE.RepeatWrapping;
      copy.repeat.set(repeat, repeat);
      copy.needsUpdate = true;
      mat[key] = copy;
    }
  }
  return mat;
}

function solid(
  group: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/** Dark ground disc so the plinth and tower shadows have somewhere to land. */
export function addGround(group: THREE.Group, radius: number): void {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 48),
    new THREE.ShadowMaterial({ opacity: 0.38 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.17;
  ground.receiveShadow = true;
  group.add(ground);
}

/**
 * Stepped rectangular plinth (cube/pyramid): stone base step, wood
 * middle step, stone deck whose top is the y = 0 play surface, with a
 * low solid rim around the footprint so the boundary reads as a table
 * edge, not a cage.
 */
export function addRectPlinth(group: THREE.Group, w: number, d: number): void {
  const stoneDark = plinthMaterial('stone', 0x2c333d, 3);
  const wood = plinthMaterial('wood', 0x96754e, 3);
  const stoneDeck = plinthMaterial('stone', 0x39424e, 2);
  solid(group, new THREE.BoxGeometry(w + 3.4, 0.5, d + 3.4), stoneDark, 0, -0.92, 0);
  solid(group, new THREE.BoxGeometry(w + 2.1, 0.42, d + 2.1), wood, 0, -0.46, 0);
  solid(group, new THREE.BoxGeometry(w + 0.8, 0.26, d + 0.8), stoneDeck, 0, -0.13, 0);
  // Low rim/trim around the play footprint.
  const rimMat = plinthMaterial('wood', 0x8a6238, 2);
  const rimH = 0.14;
  const rimT = 0.22;
  const rx = w / 2 + rimT / 2;
  const rz = d / 2 + rimT / 2;
  solid(group, new THREE.BoxGeometry(w + rimT * 2, rimH, rimT), rimMat, 0, rimH / 2, -rz);
  solid(group, new THREE.BoxGeometry(w + rimT * 2, rimH, rimT), rimMat, 0, rimH / 2, rz);
  solid(group, new THREE.BoxGeometry(rimT, rimH, d), rimMat, -rx, rimH / 2, 0);
  solid(group, new THREE.BoxGeometry(rimT, rimH, d), rimMat, rx, rimH / 2, 0);
}

/** Stepped circular plinth (cylinder): same language, round. */
export function addRoundPlinth(group: THREE.Group, outerR: number): void {
  const stoneDark = plinthMaterial('stone', 0x2c333d, 4);
  const wood = plinthMaterial('wood', 0x96754e, 4);
  const stoneDeck = plinthMaterial('stone', 0x39424e, 3);
  solid(group, new THREE.CylinderGeometry(outerR + 1.7, outerR + 1.95, 0.5, 56), stoneDark, 0, -0.92, 0);
  solid(group, new THREE.CylinderGeometry(outerR + 1.0, outerR + 1.15, 0.42, 56), wood, 0, -0.46, 0);
  solid(group, new THREE.CylinderGeometry(outerR + 0.42, outerR + 0.5, 0.26, 56), stoneDeck, 0, -0.13, 0);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(outerR + 0.16, 0.09, 10, 72),
    plinthMaterial('wood', 0x8a6238, 6),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.05;
  rim.castShadow = true;
  rim.receiveShadow = true;
  group.add(rim);
}

/**
 * One slim height gauge standing off a back corner — the only vertical
 * reference left. Ticks every 6 layers; no cage, no rings.
 */
export function addHeightGauge(
  group: THREE.Group,
  x: number,
  z: number,
  height: number,
): void {
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x232c3a,
    roughness: 0.45,
    metalness: 0.7,
    transparent: true,
    opacity: 0.38,
  });
  const tickMat = new THREE.MeshStandardMaterial({
    color: 0xd8b36a,
    roughness: 0.4,
    metalness: 0.6,
    emissive: 0x664d14,
    emissiveIntensity: 0.15,
  });
  solid(group, new THREE.BoxGeometry(0.09, height, 0.09), postMat, x, height / 2 - 0.25, z);
  for (let y = 6; y <= height; y += 6) {
    solid(group, new THREE.BoxGeometry(0.42, 0.07, 0.1), tickMat, x + 0.2, y, z);
  }
  solid(group, new THREE.BoxGeometry(0.3, 0.14, 0.3), tickMat, x, height + 0.05, z);
}

/** Short corner bollards on the deck — boundary you can see, not a cage. */
export function addCornerBollards(group: THREE.Group, w: number, d: number): void {
  const mat = plinthMaterial('wood', 0x8a6238, 1);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xd8b36a,
    roughness: 0.35,
    metalness: 0.7,
  });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * (w / 2 + 0.11);
      const z = sz * (d / 2 + 0.11);
      solid(group, new THREE.CylinderGeometry(0.13, 0.16, 0.85, 12), mat, x, 0.42, z);
      solid(group, new THREE.SphereGeometry(0.15, 14, 10), capMat, x, 0.92, z);
    }
  }
}
