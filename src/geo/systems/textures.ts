import * as THREE from 'three';
import type { MaterialName } from '../host';
import { detectSoftwareGl } from '../core/sceneSetup';

const loader = new THREE.TextureLoader();

function loadTex(url: string, srgb = false): THREE.Texture {
  const t = loader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

/** Subtle procedural stoneware/porcelain speckle map so ceramic looks kiln-fired, not flat plastic. */
function createCeramicMaps(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;
  const grad = cCtx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#de855f');
  grad.addColorStop(0.5, '#d4744d');
  grad.addColorStop(1, '#c56742');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#282828'; // glossy glaze base (~0.16 roughness)
  rCtx.fillRect(0, 0, size, size);

  // Subtle mineral flecks typical of artisan stoneware glaze
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 0.6 + Math.random() * 1.4;
    cCtx.fillStyle = Math.random() > 0.4 ? 'rgba(65,38,24,0.28)' : 'rgba(255,235,215,0.18)';
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    rCtx.fillStyle = 'rgba(110,110,110,0.45)';
    rCtx.beginPath();
    rCtx.arc(x, y, r * 1.2, 0, Math.PI * 2);
    rCtx.fill();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;
  return { map, roughnessMap };
}

function createGlassMaterial(isSoftwareGl: boolean): THREE.MeshPhysicalMaterial {
  // Pure physical optical glass — reflections come from the Harbor HDRI IBL,
  // refraction from transmission + IOR 1.52 (no painted cartoon stripes).
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(isSoftwareGl ? 0xbae6fd : 0xffffff),
    roughness: 0.04,
    metalness: 0.0,
    transmission: isSoftwareGl ? 0 : 0.92,
    thickness: 1.4,
    ior: 1.52,
    attenuationColor: new THREE.Color(0x88cfe8),
    attenuationDistance: 2.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    specularIntensity: 1.0,
    envMapIntensity: isSoftwareGl ? 2.2 : 1.75,
    transparent: isSoftwareGl,
    opacity: isSoftwareGl ? 0.48 : 1.0,
  });
}

function createEnergyMaterial(): THREE.MeshPhysicalMaterial {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#080b12';
  ctx.fillRect(0, 0, 256, 256);

  // Crisp glowing inner frame + subtle cross-core energy channels
  const core = ctx.createRadialGradient(128, 128, 6, 128, 128, 118);
  core.addColorStop(0, 'rgba(255,255,255,0.92)');
  core.addColorStop(0.35, 'rgba(215,215,215,0.45)');
  core.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 7;
  ctx.strokeRect(14, 14, 228, 228);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(14, 128);
  ctx.lineTo(242, 128);
  ctx.moveTo(128, 14);
  ctx.lineTo(128, 242);
  ctx.stroke();

  const emissiveMap = new THREE.CanvasTexture(c);
  emissiveMap.colorSpace = THREE.NoColorSpace;
  emissiveMap.anisotropy = 8;
  return new THREE.MeshPhysicalMaterial({
    color: 0x0b111c,
    roughness: 0.14,
    metalness: 0.25,
    emissive: 0x22d3ee,
    emissiveMap,
    emissiveIntensity: 1.55,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });
}

// Solid starter pieces (material progression): crisp opaque matte-satin
// architectural blocks with subtle studio sheen (zero translucency).
export const SOLID_PALETTE = [0xf59e0b, 0x38bdf8, 0x34d399, 0xf472b6, 0xa78bfa, 0xfacc15, 0xfb7185, 0x4ade80];
const solidCache = new Map<number, THREE.MeshPhysicalMaterial>();
export function solidMaterialFor(color: number): THREE.MeshPhysicalMaterial {
  const hit = solidCache.get(color);
  if (hit) return hit;
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.44,
    metalness: 0.0,
    transparent: false,
    opacity: 1,
    clearcoat: 0.22,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.72,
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
    const { map, roughnessMap } = createCeramicMaps();
    mat = new THREE.MeshPhysicalMaterial({
      map,
      roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      clearcoat: 0.95,
      clearcoatRoughness: 0.07,
      specularIntensity: 1.0,
      envMapIntensity: 1.35,
    });
  } else if (name === 'glass') {
    mat = createGlassMaterial(isSoftwareGl);
  } else {
    // Use normalMap ONLY (no double-perturbing bumpMap) with calibrated per-material
    // normalScale and physically accurate metalness / roughness / clearcoat.
    const normalStrength =
      name === 'stone' ? 0.85 : name === 'wood' ? 0.52 : name === 'rubber' ? 0.48 : 0.34;
    mat = new THREE.MeshPhysicalMaterial({
      map: loadTex(`${import.meta.env.BASE_URL}textures/${name}_diff.jpg`, true),
      normalMap: loadTex(`${import.meta.env.BASE_URL}textures/${name}_nor.jpg`, false),
      normalScale: new THREE.Vector2(normalStrength, normalStrength),
      roughnessMap: loadTex(`${import.meta.env.BASE_URL}textures/${name}_rough.jpg`, false),
      roughness: name === 'steel' ? 0.82 : name === 'wood' ? 0.94 : 1.0,
      metalness: name === 'steel' ? 0.96 : 0.0,
      specularIntensity:
        name === 'steel' ? 1.0 : name === 'wood' ? 0.55 : name === 'stone' ? 0.28 : 0.18,
      envMapIntensity:
        name === 'steel' ? 2.15 : name === 'wood' ? 0.95 : name === 'stone' ? 0.48 : 0.32,
      clearcoat: name === 'wood' ? 0.26 : 0.0,
      clearcoatRoughness: 0.32,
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
