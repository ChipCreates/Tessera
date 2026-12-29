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

function finishTex(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

/** Deterministic fast PRNG so procedural materials look identical every session. */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Convert a heightfield canvas (0..255 grayscale) into a tangent-space normal map. */
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 1.6): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const dst = outCtx.createImageData(w, h);
  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x - 1, y) - sample(x + 1, y)) * strength;
      const dy = (sample(x, y - 1) - sample(x, y + 1)) * strength;
      const dz = 1;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * w + x) * 4;
      dst.data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      dst.data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst.data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst.data[idx + 3] = 255;
    }
  }
  outCtx.putImageData(dst, 0, 0);
  return outCanvas;
}

/** Pale dressed architectural limestone / travertine (matching approved swatch #2). */
function createLimestoneMaps(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const s = 512;
  const rng = makeRng(1042);
  const col = document.createElement('canvas');
  const hgt = document.createElement('canvas');
  const rgh = document.createElement('canvas');
  col.width = col.height = hgt.width = hgt.height = rgh.width = rgh.height = s;
  const cCtx = col.getContext('2d')!;
  const hCtx = hgt.getContext('2d')!;
  const rCtx = rgh.getContext('2d')!;

  cCtx.fillStyle = '#cfc5b4';
  cCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#909090';
  hCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#d4d4d4'; // matte dressed stone (~0.83)
  rCtx.fillRect(0, 0, s, s);

  // Soft cloudy mineral variation
  for (let i = 0; i < 650; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const rx = 8 + rng() * 34;
    const ry = 4 + rng() * 18;
    const light = rng() > 0.48;
    cCtx.fillStyle = light ? 'rgba(232,224,208,0.14)' : 'rgba(155,142,124,0.16)';
    cCtx.beginPath();
    cCtx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();

    hCtx.fillStyle = light ? 'rgba(175,175,175,0.18)' : 'rgba(105,105,105,0.22)';
    hCtx.beginPath();
    hCtx.ellipse(x, y, rx * 0.85, ry * 0.85, rng() * Math.PI, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Subtle horizontal travertine veins
  for (let i = 0; i < 42; i++) {
    const y = rng() * s;
    cCtx.strokeStyle = `rgba(128,116,98,${0.08 + rng() * 0.14})`;
    cCtx.lineWidth = 0.8 + rng() * 2.2;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    for (let x = 32; x <= s; x += 32) {
      cCtx.lineTo(x, y + (rng() - 0.5) * 6);
    }
    cCtx.stroke();
  }

  // Fine natural stone pits
  for (let i = 0; i < 900; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const r = 0.7 + rng() * 2.1;
    cCtx.fillStyle = `rgba(105,96,82,${0.18 + rng() * 0.25})`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
    hCtx.fillStyle = 'rgba(42,42,42,0.55)';
    hCtx.beginPath();
    hCtx.arc(x, y, r * 1.15, 0, Math.PI * 2);
    hCtx.fill();
    rCtx.fillStyle = 'rgba(242,242,242,0.45)';
    rCtx.beginPath();
    rCtx.arc(x, y, r * 1.2, 0, Math.PI * 2);
    rCtx.fill();
  }

  return {
    map: finishTex(col, true),
    normalMap: finishTex(heightToNormalCanvas(hgt, 1.55), false),
    roughnessMap: finishTex(rgh, false),
  };
}

/** Directional brushed stainless steel (matching approved swatch #3). */
function createBrushedSteelMaps(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const s = 512;
  const rng = makeRng(2088);
  const col = document.createElement('canvas');
  const hgt = document.createElement('canvas');
  const rgh = document.createElement('canvas');
  col.width = col.height = hgt.width = hgt.height = rgh.width = rgh.height = s;
  const cCtx = col.getContext('2d')!;
  const hCtx = hgt.getContext('2d')!;
  const rCtx = rgh.getContext('2d')!;

  const baseGrad = cCtx.createLinearGradient(0, 0, 0, s);
  baseGrad.addColorStop(0, '#c8cfd6');
  baseGrad.addColorStop(0.5, '#b6bec6');
  baseGrad.addColorStop(1, '#c3cad2');
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, s, s);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#525252'; // satin brushed sheen (~0.32 roughness)
  rCtx.fillRect(0, 0, s, s);

  // Fine horizontal anisotropic brushing streaks
  for (let y = 0; y < s; y++) {
    const shade = rng();
    const alpha = 0.06 + rng() * 0.14;
    cCtx.fillStyle = shade > 0.5 ? `rgba(245,250,255,${alpha})` : `rgba(110,120,132,${alpha})`;
    cCtx.fillRect(0, y, s, 1);

    const hv = Math.round(108 + shade * 42);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(0, y, s, 1);

    const rv = Math.round(62 + (1 - shade) * 54);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, s, 1);
  }

  return {
    map: finishTex(col, true),
    normalMap: finishTex(heightToNormalCanvas(hgt, 1.15), false),
    roughnessMap: finishTex(rgh, false),
  };
}

/** Fine micro-pebbled matte charcoal rubber (matching approved swatch #4). */
function createPebbledRubberMaps(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const s = 256;
  const rng = makeRng(3091);
  const col = document.createElement('canvas');
  const hgt = document.createElement('canvas');
  const rgh = document.createElement('canvas');
  col.width = col.height = hgt.width = hgt.height = rgh.width = rgh.height = s;
  const cCtx = col.getContext('2d')!;
  const hCtx = hgt.getContext('2d')!;
  const rCtx = rgh.getContext('2d')!;

  cCtx.fillStyle = '#2d3136';
  cCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#707070';
  hCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#e0e0e0'; // soft matte rubber (~0.88)
  rCtx.fillRect(0, 0, s, s);

  for (let i = 0; i < 4200; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const r = 0.8 + rng() * 1.1;
    const l = Math.round(38 + rng() * 18);
    cCtx.fillStyle = `rgba(${l},${l + 2},${l + 5},0.55)`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const hv = Math.round(125 + rng() * 95);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.6)`;
    hCtx.beginPath();
    hCtx.arc(x, y, r, 0, Math.PI * 2);
    hCtx.fill();
  }

  return {
    map: finishTex(col, true),
    normalMap: finishTex(heightToNormalCanvas(hgt, 1.35), false),
    roughnessMap: finishTex(rgh, false),
  };
}

/** Ivory-cream kiln-fired speckled stoneware ceramic (matching approved swatch #6). */
function createCeramicMaps(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const s = 512;
  const rng = makeRng(4410);
  const col = document.createElement('canvas');
  const rgh = document.createElement('canvas');
  col.width = col.height = rgh.width = rgh.height = s;
  const cCtx = col.getContext('2d')!;
  const rCtx = rgh.getContext('2d')!;

  const grad = cCtx.createRadialGradient(s * 0.5, s * 0.5, s * 0.14, s * 0.5, s * 0.5, s * 0.72);
  grad.addColorStop(0, '#eee6d6');
  grad.addColorStop(0.75, '#e2d4be');
  grad.addColorStop(1, '#c9ab88'); // subtle toasted stoneware edge warmth
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, s, s);

  rCtx.fillStyle = '#242424'; // glossy glaze (~0.14)
  rCtx.fillRect(0, 0, s, s);

  // Subtle kiln-fired glaze pooling clouds
  for (let i = 0; i < 220; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const r = 10 + rng() * 34;
    cCtx.fillStyle = rng() > 0.5 ? 'rgba(255,250,242,0.12)' : 'rgba(182,148,112,0.11)';
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Artisan iron speckles
  for (let i = 0; i < 820; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const r = 0.6 + rng() * 2.0;
    cCtx.fillStyle =
      rng() > 0.25 ? `rgba(110,66,38,${0.25 + rng() * 0.45})` : `rgba(68,38,22,${0.4 + rng() * 0.4})`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    rCtx.fillStyle = 'rgba(130,130,130,0.45)';
    rCtx.beginPath();
    rCtx.arc(x, y, r * 1.15, 0, Math.PI * 2);
    rCtx.fill();
  }

  return {
    map: finishTex(col, true),
    roughnessMap: finishTex(rgh, false),
  };
}

function createBrushedBrassMaps(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const s = 512;
  const rng = makeRng(2147);
  const col = document.createElement('canvas');
  const hgt = document.createElement('canvas');
  const rgh = document.createElement('canvas');
  col.width = col.height = hgt.width = hgt.height = rgh.width = rgh.height = s;
  const cCtx = col.getContext('2d')!;
  const hCtx = hgt.getContext('2d')!;
  const rCtx = rgh.getContext('2d')!;

  const baseGrad = cCtx.createLinearGradient(0, 0, 0, s);
  baseGrad.addColorStop(0, '#d7b463');
  baseGrad.addColorStop(0.5, '#c29942');
  baseGrad.addColorStop(1, '#cea851');
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, s, s);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#4c4c4c'; // warm brushed satin brass (~0.30 roughness)
  rCtx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y++) {
    const shade = rng();
    const alpha = 0.06 + rng() * 0.14;
    cCtx.fillStyle = shade > 0.5 ? `rgba(255,235,175,${alpha})` : `rgba(118,86,28,${alpha})`;
    cCtx.fillRect(0, y, s, 1);

    const hv = Math.round(110 + shade * 40);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(0, y, s, 1);

    const rv = Math.round(58 + (1 - shade) * 52);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, s, 1);
  }

  return {
    map: finishTex(col, true),
    normalMap: finishTex(heightToNormalCanvas(hgt, 1.15), false),
    roughnessMap: finishTex(rgh, false),
  };
}

/** Jewel-tinted optical crystal palette (Emerald, Sapphire, Amethyst, Ruby, Topaz, Rose). */
export const CRYSTAL_PALETTE = [0x34d399, 0x38bdf8, 0xa855f7, 0xfb7185, 0xf59e0b, 0xf472b6];

function createCrystalMaterial(isSoftwareGl: boolean, tint = 0xa855f7): THREE.MeshPhysicalMaterial {
  // Use reliable physical alpha transparency + high clearcoat & HDRI specular
  // so jewel crystals always look visibly translucent inside MSAA EffectComposer
  // across both hardware GPUs and software WebGL.
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(tint),
    roughness: 0.04,
    metalness: 0.05,
    transmission: 0,
    ior: 1.58,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    specularIntensity: 1.25,
    envMapIntensity: isSoftwareGl ? 2.4 : 2.2,
    emissive: new THREE.Color(tint),
    emissiveIntensity: isSoftwareGl ? 0.16 : 0.1,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
}

function createGlassMaterial(isSoftwareGl: boolean): THREE.MeshPhysicalMaterial {
  // Optical crystal glass with reliable alpha transparency + crisp clearcoat
  // rim reflections (never turns opaque/broken inside MSAA EffectComposer).
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xcceef7),
    roughness: 0.03,
    metalness: 0.05,
    transmission: 0,
    ior: 1.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    specularIntensity: 1.35,
    envMapIntensity: isSoftwareGl ? 2.6 : 2.4,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
}

function createEnergyMaterial(): THREE.MeshPhysicalMaterial {
  // Anodized obsidian face with thin recessed glowing edge channels (matching swatch #7)
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, s, s);

  const pad = 42;
  const rad = 28;
  // Soft outer glow halo
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(pad, pad, s - pad * 2, s - pad * 2, rad);
  ctx.stroke();

  // Thin crisp glowing channel
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(pad, pad, s - pad * 2, s - pad * 2, rad);
  ctx.stroke();

  const emissiveMap = finishTex(c, false);
  return new THREE.MeshPhysicalMaterial({
    color: 0x161b24,
    roughness: 0.24,
    metalness: 0.78,
    emissive: 0x22d3ee,
    emissiveMap,
    emissiveIntensity: 1.65,
    clearcoat: 0.65,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.5,
  });
}

// Solid starter pieces: crisp opaque architectural satin finish (matching swatch #8)
export const SOLID_PALETTE = [0xd99138, 0x38a5dc, 0x34b986, 0xd85f99, 0x8b6fe0, 0xe0b932, 0xdd5c70, 0x45b86c];
const solidCache = new Map<number, THREE.MeshPhysicalMaterial>();
export function solidMaterialFor(color: number): THREE.MeshPhysicalMaterial {
  const hit = solidCache.get(color);
  if (hit) return hit;
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.46,
    metalness: 0.0,
    transparent: false,
    opacity: 1,
    clearcoat: 0.18,
    clearcoatRoughness: 0.36,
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
      clearcoat: 0.98,
      clearcoatRoughness: 0.06,
      specularIntensity: 1.0,
      envMapIntensity: 1.35,
    });
  } else if (name === 'glass') {
    mat = createGlassMaterial(isSoftwareGl);
  } else if (name === 'crystal') {
    mat = createCrystalMaterial(isSoftwareGl, CRYSTAL_PALETTE[0]);
  } else if (name === 'brass') {
    const { map, normalMap, roughnessMap } = createBrushedBrassMaps();
    mat = new THREE.MeshPhysicalMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap,
      roughness: 1.0,
      metalness: 0.95,
      specularIntensity: 1.0,
      envMapIntensity: 2.3,
    });
  } else if (name === 'stone') {
    const { map, normalMap, roughnessMap } = createLimestoneMaps();
    mat = new THREE.MeshPhysicalMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      specularIntensity: 0.25,
      envMapIntensity: 0.55,
    });
  } else if (name === 'steel') {
    const { map, normalMap, roughnessMap } = createBrushedSteelMaps();
    mat = new THREE.MeshPhysicalMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap,
      roughness: 1.0,
      metalness: 0.96,
      specularIntensity: 1.0,
      envMapIntensity: 2.35,
    });
  } else if (name === 'rubber') {
    const { map, normalMap, roughnessMap } = createPebbledRubberMaps();
    mat = new THREE.MeshPhysicalMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      specularIntensity: 0.16,
      envMapIntensity: 0.28,
    });
  } else {
    // Wood (warm satin oak from CC0 Poly Haven set, normalMap only)
    mat = new THREE.MeshPhysicalMaterial({
      map: loadTex(`${import.meta.env.BASE_URL}textures/wood_diff.jpg`, true),
      normalMap: loadTex(`${import.meta.env.BASE_URL}textures/wood_nor.jpg`, false),
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughnessMap: loadTex(`${import.meta.env.BASE_URL}textures/wood_rough.jpg`, false),
      roughness: 0.94,
      metalness: 0.0,
      specularIntensity: 0.5,
      envMapIntensity: 0.9,
      clearcoat: 0.22,
      clearcoatRoughness: 0.34,
    });
  }
  cache.set(name, mat);
  return mat;
}

export const MATERIAL_META: Record<
  MaterialName,
  { label: string; swatch: string; densityHint: string }
> = {
  solid:   { label: 'Solid',   swatch: '#d99138', densityHint: 'Uniform · Starter' },
  wood:    { label: 'Wood',    swatch: '#b87d4b', densityHint: 'Light · High stack' },
  stone:   { label: 'Stone',   swatch: '#cfc5b4', densityHint: 'Limestone · Mid base' },
  steel:   { label: 'Steel',   swatch: '#b6bec6', densityHint: 'Brushed · Ballast' },
  brass:   { label: 'Brass',   swatch: '#c8a252', densityHint: 'Antique · Heavy' },
  rubber:  { label: 'Rubber',  swatch: '#3c4046', densityHint: 'Pebbled · Bouncy' },
  glass:   { label: 'Glass',   swatch: '#cceef7', densityHint: 'Optical · Clear' },
  crystal: { label: 'Crystal', swatch: '#a855f7', densityHint: 'Jewel · Refractive' },
  ceramic: { label: 'Ceramic', swatch: '#e2d4be', densityHint: 'Glazed · Slippery' },
  energy:  { label: 'Energy',  swatch: '#22d3ee', densityHint: 'Obsidian · Glow' },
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
