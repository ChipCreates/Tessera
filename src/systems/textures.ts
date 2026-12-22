import * as THREE from "three";
import type { MaterialName } from "./blocks";

/**
 * Image-based PBR textures: diffuse + normal + roughness maps.
 * Source: Poly Haven (CC0), 1k originals downscaled to 512px,
 * shipped in public/textures/ (~450 KB total, works offline).
 * Glass stays procedural — transparency reads better than a photo.
 */

const loader = new THREE.TextureLoader();

function load(url: string, srgb = false): THREE.Texture {
  const t = loader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glassMaterial(): THREE.MeshPhysicalMaterial {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, "rgba(190,230,245,0.95)");
  grad.addColorStop(0.45, "rgba(130,195,225,0.9)");
  grad.addColorStop(0.55, "rgba(225,248,255,0.95)");
  grad.addColorStop(1, "rgba(110,180,215,0.9)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  for (const off of [-60, 40, 150]) {
    ctx.save();
    ctx.translate(off, 0);
    ctx.rotate(0.6);
    ctx.fillRect(0, -256, 22, 768);
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  // Real refraction: physical transmission through a thick slab.
  return new THREE.MeshPhysicalMaterial({
    map, roughness: 0.05, metalness: 0,
    transmission: 0.92, thickness: 1.2, ior: 1.5,
    attenuationColor: new THREE.Color(0x9fd8ef), attenuationDistance: 2.5,
    clearcoat: 1, clearcoatRoughness: 0.05,
    specularIntensity: 1.2, envMapIntensity: 1.6,
    transparent: true, opacity: 1,
  });
}

const cache = new Map<MaterialName, THREE.MeshPhysicalMaterial>();

/** Shared material instance per type — one texture set, every block. */
export function materialFor(name: MaterialName): THREE.MeshPhysicalMaterial {
  const hit = cache.get(name);
  if (hit) return hit;
  let mat: THREE.MeshPhysicalMaterial;
  if (name === "energy") {
    // Solid neon: the whole face glows in the block's hue, with
    // darker panel seams so faces still read as constructed cubes.
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.55, "#e8e8e8");
    grad.addColorStop(1, "#c9c9c9");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(10, 128); ctx.lineTo(246, 128);
    ctx.moveTo(128, 10); ctx.lineTo(128, 246);
    ctx.stroke();
    // Hot core: brighter center so bloom blooms from the middle out.
    const core = ctx.createRadialGradient(128, 128, 8, 128, 128, 150);
    core.addColorStop(0, "rgba(255,255,255,0.9)");
    core.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, 256, 256);
    const emissiveMap = new THREE.CanvasTexture(c);
    mat = new THREE.MeshPhysicalMaterial({
      color: 0x111111, roughness: 0.18, metalness: 0.0,
      emissive: 0x22d3ee, emissiveMap, emissiveIntensity: 1.9,
      clearcoat: 1, clearcoatRoughness: 0.12,
      envMapIntensity: 1.4,
    });
  } else if (name === "glass") {
    mat = glassMaterial();
  } else {
    mat = new THREE.MeshPhysicalMaterial({
      map: load(`textures/${name}_diff.jpg`, true),
      normalMap: load(`textures/${name}_nor.jpg`),
      bumpMap: load(`textures/${name}_bump.jpg`),
      bumpScale: name === "stone" ? 2.2 : name === "wood" ? 1.4 : 0.8,
      roughnessMap: load(`textures/${name}_rough.jpg`),
      roughness: 1,
      metalness: name === "steel" ? 0.9 : 0.0,
      // Specular + environment reflection, tuned per material:
      // steel mirrors the sky, stone barely glints, wood has a
      // varnished sheen, rubber stays matte.
      specularIntensity: name === "steel" ? 1.3 : name === "wood" ? 0.7 : name === "stone" ? 0.45 : 0.3,
      envMapIntensity: name === "steel" ? 1.8 : name === "wood" ? 0.9 : name === "stone" ? 0.6 : 0.4,
      clearcoat: name === "wood" ? 0.55 : name === "steel" ? 0.35 : 0,
      clearcoatRoughness: 0.25,
    });
  }
  cache.set(name, mat);
  return mat;
}
