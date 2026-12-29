import * as THREE from "three";

/**
 * Adaptive quality: everything on a strong machine, faked gracefully
 * on a phone or low-spec box. Adapt or get voted off the island.
 *
 * Tiers: ultra (physical materials, transmission, bloom, 2x pixels)
 *        high  (bloom on, 1.5x pixels, smaller shadows)
 *        low   (no bloom, no transmission, 1x pixels, cheap shadows)
 * Starts from device hints, then steps down if FPS sags, up if it
 * cruises. The game never asks the player to touch a settings menu.
 */

export type Tier = "ultra" | "high" | "low";

export class Quality {
  tier: Tier;
  private frames = 0;
  private windowStart = performance.now();
  private goodWindows = 0;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private setBloom: (strength: number) => void,
    private scene: THREE.Scene,
    private options: {
      /** Scene's designed bloom strength; tiers scale it (low = 0). */
      baseBloom?: number;
      /** Software WebGL (SwiftShader/llvmpipe): pin to low, never climb. */
      forceLow?: boolean;
      /** Re-apply the container size after a pixel-ratio change. The
       *  pipeline owns sizing; Quality must not assume the full window
       *  (Geo mounts inside rails, not full-screen). */
      applySize?: () => void;
    } = {},
  ) {
    const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
    const cores = navigator.hardwareConcurrency ?? 4;
    this.tier = options.forceLow ? "low" : mobile ? "high" : cores >= 8 ? "ultra" : "high";
    this.apply();
  }

  private apply(): void {
    const dpr = devicePixelRatio || 1;
    const baseBloom = this.options.baseBloom ?? 0.45;
    if (this.tier === "ultra") {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.setBloom(baseBloom);
      this.restoreMaterials();
    } else if (this.tier === "high") {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.setBloom(baseBloom * 0.9);
      this.restoreMaterials();
    } else {
      this.renderer.setPixelRatio(1);
      this.setBloom(0);
      // Fake it indistinguishably: every expensive effect gets a
      // cheap stand-in that reads the same to the player.
      // - Refraction -> tinted transparency + strong env reflection
      // - Bloom -> emissive intensity up, so neon still glows
      // - Clearcoat -> plain specular, already in the material
      this.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        const mat = mesh.material as THREE.MeshPhysicalMaterial | undefined;
        if (!mat || !("transmission" in mat)) return;
        if (mat.transmission > 0 && mat.userData.baseTransmission === undefined) {
          mat.userData.baseTransmission = mat.transmission;
          mat.userData.baseOpacity = mat.opacity;
          mat.userData.baseEnvMapIntensity = mat.envMapIntensity;
          mat.transmission = 0;
          mat.transparent = true;
          mat.opacity = 0.42;
          mat.envMapIntensity = 2.2;
          mat.needsUpdate = true;
        }
        if (mat.emissiveIntensity > 0 && mat.userData.baseEmissive === undefined) {
          mat.userData.baseEmissive = mat.emissiveIntensity;
          mat.emissiveIntensity *= 1.25;
        }
      });
    }
    this.options.applySize?.();
  }

  private restoreMaterials(): void {
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      const mat = mesh.material as THREE.MeshPhysicalMaterial | undefined;
      if (!mat || !("transmission" in mat)) return;
      if (mat.userData.baseTransmission !== undefined) {
        mat.transmission = mat.userData.baseTransmission;
        mat.opacity = mat.userData.baseOpacity ?? 1;
        mat.envMapIntensity = mat.userData.baseEnvMapIntensity ?? 1;
        delete mat.userData.baseTransmission;
        delete mat.userData.baseOpacity;
        delete mat.userData.baseEnvMapIntensity;
        mat.needsUpdate = true;
      }
      if (mat.userData.baseEmissive !== undefined) {
        mat.emissiveIntensity = mat.userData.baseEmissive;
        delete mat.userData.baseEmissive;
      }
    });
  }

  /** Call once per frame. Steps tier based on sustained FPS. */
  tick(): void {
    this.frames++;
    const now = performance.now();
    const elapsed = now - this.windowStart;
    if (elapsed < 2000) return;
    const fps = (this.frames * 1000) / elapsed;
    this.frames = 0;
    this.windowStart = now;
    if (fps < 42 && this.tier !== "low") {
      this.tier = this.tier === "ultra" ? "high" : "low";
      this.goodWindows = 0;
      this.apply();
    } else if (fps > 58 && this.tier !== "ultra" && !this.options.forceLow) {
      // Only climb back after two strong windows — no oscillation.
      if (++this.goodWindows >= 2) {
        this.tier = this.tier === "low" ? "high" : "ultra";
        this.goodWindows = 0;
        this.apply();
      }
    } else {
      this.goodWindows = 0;
    }
  }
}
