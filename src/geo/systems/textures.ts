import * as THREE from 'three';
import type { MaterialName } from '../host';
import { detectSoftwareGl } from '../core/sceneSetup';

const loader = new THREE.TextureLoader();

function loadTex(url: string, srgb = false): THREE.Texture {
  const t = loader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createGlassMaterial(isSoftwareGl: boolean): THREE.MeshPhysicalMaterial {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, 'rgba(190,232,248,0.95)');
  grad.addColorStop(0.45, 'rgba(128,195,228,0.9)');
  grad.addColorStop(0.55, 'rgba(225,248,255,0.95)');
  grad.addColorStop(1, 'rgba(110,180,218,0.9)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  for (const off of [-60, 40, 150]) {
    ctx.save();
    ctx.translate(off, 0);
    ctx.rotate(0.6);
    ctx.fillRect(0, -256, 22, 768);
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;

  return new THREE.MeshPhysicalMaterial({
    map,
    roughness: 0.06,
    metalness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.88,
    thickness: 1.2,
    ior: 1.5,
    attenuationColor: new THREE.Color(0x9fd8ef),
    attenuationDistance: 2.5,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    specularIntensity: 1.2,
    envMapIntensity: isSoftwareGl ? 2.0 : 1.6,
    transparent: true,
    opacity: isSoftwareGl ? 0.52 : 1,
  });
}

function createEnergyMaterial(): THREE.MeshPhysicalMaterial {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, '#e8e8e8');
  grad.addColorStop(1, '#c9c9c9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 236);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(10, 128);
  ctx.lineTo(246, 128);
  ctx.moveTo(128, 10);
  ctx.lineTo(128, 246);
  ctx.stroke();

  const core = ctx.createRadialGradient(128, 128, 8, 128, 128, 150);
  core.addColorStop(0, 'rgba(255,255,255,0.9)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 256, 256);

  const emissiveMap = new THREE.CanvasTexture(c);
  return new THREE.MeshPhysicalMaterial({
    color: 0x111522,
    roughness: 0.18,
    metalness: 0.0,
    emissive: 0x22d3ee,
    emissiveMap,
    emissiveIntensity: 1.65,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.4,
  });
}

// Solid starter pieces (material progression): uniform physics, solid
// colors for readability — no texture until real materials arrive.
export const SOLID_PALETTE = [0xf59e0b, 0x38bdf8, 0x34d399, 0xf472b6, 0xa78bfa, 0xfacc15, 0xfb7185, 0x4ade80];
const solidCache = new Map<number, THREE.MeshPhysicalMaterial>();
export function solidMaterialFor(color: number): THREE.MeshPhysicalMaterial {
  const hit = solidCache.get(color);
  if (hit) return hit;
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.42,
    metalness: 0.0,
    transparent: false,
    opacity: 1,
    clearcoat: 0.55,
    clearcoatRoughness: 0.3,
    envMapIntensity: 0.9,
  });
  solidCache.set(color, mat);
  return mat;
}

const cache = new Map<MaterialName, THREE.MeshPhysicalMaterial>();

export function materialFor(name: MaterialName): THREE.MeshPhysicalMaterial {
  const hit = cache.get(name);
  if (hit) return hit;

  const isSoftwareGl = detectSoftwareGl();
  let mat: THREE.MeshPhysicalMaterial;

  if (name === 'energy') {
    mat = createEnergyMaterial();
  } else if (name === 'solid') {
    mat = solidMaterialFor(SOLID_PALETTE[0]);
  } else if (name === 'ceramic') {
    // Glazed ceramic: hard, glossy, no PBR texture set in the repo —
    // clearcoat glaze over a warm terracotta-cream body.
    mat = new THREE.MeshPhysicalMaterial({
      color: 0xd97b54, roughness: 0.16, metalness: 0.0,
      clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.25,
      specularIntensity: 1.1,
    });
  } else if (name === 'glass') {
    mat = createGlassMaterial(isSoftwareGl);
  } else {
    mat = new THREE.MeshPhysicalMaterial({
      map: loadTex(`${import.meta.env.BASE_URL}textures/${name}_diff.jpg`, true),
      normalMap: loadTex(`${import.meta.env.BASE_URL}textures/${name}_nor.jpg`),
      bumpMap: loadTex(`${import.meta.env.BASE_URL}textures/${name}_bump.jpg`),
      bumpScale: name === 'stone' ? 2.0 : name === 'wood' ? 1.3 : 0.75,
      roughnessMap: loadTex(`${import.meta.env.BASE_URL}textures/${name}_rough.jpg`),
      roughness: 1,
      metalness: name === 'steel' ? 0.88 : 0.0,
      specularIntensity:
        name === 'steel' ? 1.3 : name === 'wood' ? 0.7 : name === 'stone' ? 0.45 : 0.3,
      envMapIntensity:
        name === 'steel' ? 1.8 : name === 'wood' ? 0.9 : name === 'stone' ? 0.6 : 0.4,
      clearcoat: name === 'wood' ? 0.5 : name === 'steel' ? 0.35 : 0,
      clearcoatRoughness: 0.25,
    });
  }
  cache.set(name, mat);
  return mat;
}

export const MATERIAL_META: Record<
  MaterialName,
  { label: string; swatch: string; densityHint: string }
> = {
  solid:  { label: 'Solid',  swatch: '#f59e0b', densityHint: 'Uniform · Starter' },
  wood:   { label: 'Wood',   swatch: '#b87d4b', densityHint: 'Light · High stack' },
  stone:  { label: 'Stone',  swatch: '#8f96a0', densityHint: 'Solid · Mid base' },
  steel:  { label: 'Steel',  swatch: '#6b7e94', densityHint: 'Heavy · Ballast' },
  rubber: { label: 'Rubber', swatch: '#475569', densityHint: 'Grippy · Bouncy' },
  glass:  { label: 'Glass',  swatch: '#7dd3fc', densityHint: 'Slick · Clear' },
  ceramic:{ label: 'Ceramic',swatch: '#d97b54', densityHint: 'Glazed · Slippery' },
  energy: { label: 'Energy', swatch: '#22d3ee', densityHint: 'Feather · Glow' },
};

function disposeMat(mat: THREE.MeshPhysicalMaterial): void {
  mat.map?.dispose();
  mat.normalMap?.dispose();
  mat.bumpMap?.dispose();
  mat.roughnessMap?.dispose();
  mat.emissiveMap?.dispose();
  mat.dispose();
}

/**
 * Dispose all cached materials & textures before WebGL context loss so the
 * next pipeline creates fresh GPU handles bound to its own context.
 */
export function disposeMaterialCache(): void {
  for (const mat of cache.values()) disposeMat(mat);
  cache.clear();
  for (const mat of solidCache.values()) disposeMat(mat);
  solidCache.clear();
}
