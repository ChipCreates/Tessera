// Pure math helpers for Tower 3D height and stability measurement.
// Kept free of Three.js / Rapier runtime imports so vitest can test them directly.

import type { BlockKind } from '../host';

export interface QuatLike {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/** Max linear speed (m/s) for a block to count as settled toward tower height. */
export const SETTLED_MAX_LINVEL = 0.35;
/** Max angular speed (rad/s) for a block to count as settled toward tower height. */
export const SETTLED_MAX_ANGVEL = 0.6;
/** Min elapsed sim time (s) after drop before a block can count as settled
 *  (prevents freshly spawned blocks at v=0 in mid-air from spiking peak height). */
export const SETTLED_MIN_AGE = 0.45;
/** Number of blocks that may fall off the plinth before the tower collapses. */
export const MAX_FALLEN_BLOCKS = 5;
/** Y coordinate below which a block is considered fallen off the plinth. */
export const FALLEN_Y_THRESHOLD = -1.2;

/** True when a block has fallen off the plinth into the loss zone. */
export function hasBlockFallen(
  posY: number,
  posX: number,
  posZ: number,
  baseHalf: number,
): boolean {
  if (posY < FALLEN_Y_THRESHOLD) return true;
  const farMargin = baseHalf + 4.5;
  return Math.abs(posX) > farMargin || Math.abs(posZ) > farMargin;
}

/**
 * Compute the exact world-space top Y of a rotated block using the Y row of
 * its quaternion rotation matrix and the local collider extents from blocks.ts.
 */
export function blockTopY(kind: BlockKind, posY: number, q: QuatLike, scale = 1): number {
  if (kind === 'sphere') return posY + 0.55 * scale;

  // Y row of the 3×3 rotation matrix for unit quaternion q
  const ryx = 2 * (q.x * q.y + q.w * q.z);
  const ryy = 1 - 2 * (q.x * q.x + q.z * q.z);
  const ryz = 2 * (q.y * q.z - q.w * q.x);

  if (kind === 'cylinder') {
    const hh = 0.6 * scale;
    const r = 0.5 * scale;
    const sinTilt = Math.sqrt(Math.max(0, 1 - ryy * ryy));
    return posY + Math.abs(ryy) * hh + sinTilt * r;
  }

  if (kind === 'lpiece') {
    const footCenterY = ryy * (-0.6 * scale);
    const footHalfY =
      Math.abs(ryx) * (0.9 * scale) +
      Math.abs(ryy) * (0.3 * scale) +
      Math.abs(ryz) * (0.45 * scale);
    const legCenterY = ryx * (-0.6 * scale) + ryy * (0.3 * scale);
    const legHalfY =
      Math.abs(ryx) * (0.3 * scale) +
      Math.abs(ryy) * (0.6 * scale) +
      Math.abs(ryz) * (0.45 * scale);
    return posY + Math.max(footCenterY + footHalfY, legCenterY + legHalfY);
  }

  let hx = 0.5 * scale;
  let hy = 0.5 * scale;
  let hz = 0.5 * scale;
  if (kind === 'plank') {
    hx = 1.2 * scale;
    hy = 0.14 * scale;
    hz = 0.45 * scale;
  } else if (kind === 'beam') {
    hx = 0.225 * scale;
    hy = 1.3 * scale;
    hz = 0.225 * scale;
  } else if (kind === 'wedge') {
    hx = 0.6 * scale;
    hy = 0.6 * scale;
    hz = 0.5 * scale;
  }

  return posY + Math.abs(ryx) * hx + Math.abs(ryy) * hy + Math.abs(ryz) * hz;
}

/**
 * Distance from a block's local center down to its lowest rotated world-space point.
 * Used by Tower 3D so pieces drop from a consistent clearance above the target surface.
 */
export function blockBottomExtent(kind: BlockKind, q: QuatLike, scale = 1): number {
  if (kind !== 'lpiece') {
    return blockTopY(kind, 0, q, scale);
  }
  const ryx = 2 * (q.x * q.y + q.w * q.z);
  const ryy = 1 - 2 * (q.x * q.x + q.z * q.z);
  const ryz = 2 * (q.y * q.z - q.w * q.x);
  const footCenterY = ryy * (-0.6 * scale);
  const footHalfY =
    Math.abs(ryx) * (0.9 * scale) +
    Math.abs(ryy) * (0.3 * scale) +
    Math.abs(ryz) * (0.45 * scale);
  const legCenterY = ryx * (-0.6 * scale) + ryy * (0.3 * scale);
  const legHalfY =
    Math.abs(ryx) * (0.3 * scale) +
    Math.abs(ryy) * (0.6 * scale) +
    Math.abs(ryz) * (0.45 * scale);
  return -Math.min(footCenterY - footHalfY, legCenterY - legHalfY);
}

export interface SettledBlockInfo {
  kind: BlockKind;
  x: number;
  y: number;
  z: number;
  top: number;
  q: QuatLike;
}

/**
 * Orientation-agnostic Bridge Span detector for Geo Sandbox Challenge 3:
 * returns true when any settled Plank sits horizontally at y >= 1.0 m with
 * supporting blocks beneath both ends along the plank's own rotated long axis.
 */
export function detectBridgeSpan(settledBlocks: SettledBlockInfo[]): boolean {
  for (const b of settledBlocks) {
    if (b.kind !== 'plank' || b.y < 1.0) continue;
    // World-space direction of plank's local +X (2.4m long axis)
    const { x: qx, y: qy, z: qz, w: qw } = b.q;
    const ax = 1 - 2 * (qy * qy + qz * qz);
    const az = 2 * (qx * qz - qw * qy);
    const horizLen = Math.hypot(ax, az);
    // Reject nearly vertical planks
    if (horizLen < 0.5) continue;
    const ux = ax / horizLen;
    const uz = az / horizLen;
    const px = -uz;
    const pz = ux;

    let supportNeg = false;
    let supportPos = false;
    for (const s of settledBlocks) {
      if (s === b || s.y >= b.y - 0.15) continue;
      if (Math.abs(s.top - (b.y - 0.14)) > 0.45) continue;
      const dx = s.x - b.x;
      const dz = s.z - b.z;
      const across = Math.abs(dx * px + dz * pz);
      if (across > 1.1) continue;
      const along = dx * ux + dz * uz;
      if (along <= -0.25 && along >= -1.6) supportNeg = true;
      if (along >= 0.25 && along <= 1.6) supportPos = true;
    }
    if (supportNeg && supportPos) return true;
  }
  return false;
}

/** True when a rigid body has had time to fall and is calm enough to count as settled tower height. */
export function isBlockSettled(linvel: Vec3Like, angvel: Vec3Like, ageSec = SETTLED_MIN_AGE): boolean {
  if (ageSec < SETTLED_MIN_AGE) return false;
  const linSq = linvel.x * linvel.x + linvel.y * linvel.y + linvel.z * linvel.z;
  const angSq = angvel.x * angvel.x + angvel.y * angvel.y + angvel.z * angvel.z;
  return (
    linSq <= SETTLED_MAX_LINVEL * SETTLED_MAX_LINVEL &&
    angSq <= SETTLED_MAX_ANGVEL * SETTLED_MAX_ANGVEL
  );
}
