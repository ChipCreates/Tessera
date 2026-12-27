import * as THREE from "three";
import type { GeoHost } from "../host";
import RAPIER from "@dimforge/rapier3d-compat";
import { CameraRig } from "../core/cameraRig";
import { Quality } from "../core/quality";
import { ARENA_HALF, buildArena } from "../systems/arena";
import { Blocks, type BlockKind } from "../systems/blocks";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

const SPAWN_HEIGHT = 6;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Phase 1 seed: the unrestricted physics playground.
 * Spawn, drag, stack, topple. Challenges and Workshop build on this.
 */
export class Playground {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private rig: CameraRig;
  private world: RAPIER.World;
  private blocks: Blocks;
  private hud: HTMLElement;
  private raycaster = new THREE.Raycaster();
  private drag: { body: RAPIER.RigidBody; planeY: number; offset: THREE.Vector3; mouse?: PointerEvent } | null = null;
  private orbiting = false;
  private lastX = 0;
  private lastY = 0;
  private frames = 0;
  private fpsTime = performance.now();
  private clock = new THREE.Clock();
  private quality: Quality;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private neon = false;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;

  private host: GeoHost;
  private abort = new AbortController();
  private raf = 0;
  private disposed = false;

  private constructor(world: RAPIER.World, host: GeoHost) {
    this.host = host;
    this.world = world;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Real-world lighting: ACES filmic tone mapping + sRGB output,
    // image-based light from an HDRI sky (below).
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.host.container.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(0x0d1724);
    // HDRI environment: Poly Haven aristea_wreck_puresky (CC0), a coastal
    // sky — image-based lighting so steel and glass reflect a real sky,
    // and every material picks up ambient color from it.
    new RGBELoader().load("env/harbor_sky_1k.hdr", (tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromEquirectangular(tex).texture;
      this.skyTexture = tex;
      if (!this.neon) this.scene.background = tex;
      this.scene.backgroundBlurriness = 0.35;
      this.scene.backgroundIntensity = 0.55;
      pmrem.dispose();
    });
    this.rig = new CameraRig(innerWidth / innerHeight);
    this.hud = this.host.hud;

    this.hemi = new THREE.HemisphereLight(0x8ca6cc, 0x1a2433, 0.9);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
    this.sun = sun;
    sun.position.set(-12, 18, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
    this.scene.add(sun);
    // Accent point lights: warm key + cool fill, so specular
    // highlights move across faces as blocks tumble.
    const accentLights = [
      new THREE.PointLight(0xffb36b, 60, 40, 1.8),
      new THREE.PointLight(0x4db8ff, 45, 40, 1.8),
    ];
    accentLights[0].position.set(9, 10, 7);
    accentLights[1].position.set(-10, 7, -8);
    accentLights.forEach((l) => this.scene.add(l));

    buildArena(this.scene, this.world);
    // Bloom for neon emissives; strength 0 until Neon mode.
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.rig.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight), 0, 0.55, 0.72);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.quality = new Quality(this.renderer, (v) => {
      if (this.neon) this.bloom.strength = v;
    }, this.scene);
    this.blocks = new Blocks(this.scene, this.world);
    for (let i = 0; i < 12; i++) {
      this.blocks.spawn("box", new THREE.Vector3(rand(-3, 3), 2 + i * 0.9, rand(-3, 3)));
    }
    this.bindInput();
  }

  static async create(host: GeoHost): Promise<Playground> {
    await RAPIER.init();
    return new Playground(new RAPIER.World({ x: 0, y: -9.81, z: 0 }), host);
  }

  run(): void {
    const animate = () => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(animate);
      this.stepDrag();
      this.world.timestep = Math.min(this.clock.getDelta(), 1 / 30);
      this.world.step();
      this.blocks.sync();
      this.quality.tick();
      this.composer.render();
      this.frames++;
      const now = performance.now();
      if (now - this.fpsTime >= 500) {
        const fps = Math.round((this.frames * 1000) / (now - this.fpsTime));
        this.frames = 0;
        this.fpsTime = now;
        this.hud.innerHTML =
          `Geo — playground<br>FPS ${fps} &nbsp; Bodies ${this.blocks.count} &nbsp; Mass ${this.blocks.list.reduce((a, b) => a + b.mass, 0).toFixed(1)} kg` +
          `<br><span>Drag a block to move it · right-drag / drag empty space to orbit · wheel to zoom</span>`;
      }
    };
    animate();
  }

  /** Neon sample environment: dark void, reflective floor feel,
   *  dimmed sun, bloom up so emissive energy blocks glow. */
  private toggleNeon(button: HTMLButtonElement): void {
    this.neon = !this.neon;
    button.textContent = this.neon ? "☀ Harbor" : "✦ Neon";
    if (this.neon) {
      this.scene.background = new THREE.Color(0x04060b);
      this.scene.fog = new THREE.Fog(0x04060b, 26, 60);
      this.sun.intensity = 0.35;
      this.hemi.intensity = 0.15;
      this.bloom.strength = 0.85;
      const g = this.scene.getObjectByName("ground") as THREE.Mesh;
      const gm = g.material as THREE.MeshStandardMaterial;
      gm.color.set(0x0a0e16); gm.roughness = 0.22; gm.metalness = 0.65;
      this.renderer.toneMappingExposure = 1.15;
    } else {
      this.scene.fog = null;
      this.sun.intensity = 2.2;
      this.hemi.intensity = 0.9;
      this.bloom.strength = 0;
      const g = this.scene.getObjectByName("ground") as THREE.Mesh;
      const gm = g.material as THREE.MeshStandardMaterial;
      gm.color.set(0x212e3d); gm.roughness = 0.95; gm.metalness = 0;
      this.renderer.toneMappingExposure = 1.05;
      // Restore HDRI background if it loaded.
      if (this.scene.environment) this.scene.background = this.skyTexture ?? this.scene.background;
    }
  }

  private skyTexture: THREE.Texture | null = null;

  private bindInput(): void {
    this.host.bar.querySelectorAll<HTMLButtonElement>("button").forEach((b) =>
      b.addEventListener("click", () => {
        const kind = b.dataset.kind!;
        if (kind === "clear") this.blocks.clear();
        else if (kind === "neon") this.toggleNeon(b);
        else if (kind === "energy")
          this.blocks.spawn("box", new THREE.Vector3(rand(-3, 3), SPAWN_HEIGHT, rand(-3, 3)), "energy");
        else if (kind === "mixed") this.blocks.spawnMixed(10, SPAWN_HEIGHT);
        else
          this.blocks.spawn(
            kind as BlockKind,
            new THREE.Vector3(rand(-3, 3), SPAWN_HEIGHT, rand(-3, 3)),
          );
      }, { signal: this.abort.signal }),
    );
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", (e) => {
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (e.button === 2) {
        this.orbiting = true;
        return;
      }
      this.raycaster.setFromCamera(this.pointer(e), this.rig.camera);
      const hit = this.raycaster.intersectObjects(this.blocks.list.map((b) => b.mesh))[0];
      if (hit) {
        const body = (hit.object.userData.block as { body: RAPIER.RigidBody }).body;
        const p = body.translation();
        const planeY = Math.max(p.y, 1.2);
        const onPlane = this.mouseOnPlane(e, planeY);
        this.drag = {
          body,
          planeY,
          offset: new THREE.Vector3(p.x - onPlane.x, 0, p.z - onPlane.z),
        };
        body.wakeUp();
      } else {
        this.orbiting = true;
      }
    }, { signal: this.abort.signal });
    addEventListener("pointermove", (e) => {
      if (this.drag) this.drag.mouse = e;
      else if (this.orbiting) this.rig.orbit(e.clientX - this.lastX, e.clientY - this.lastY);
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    }, { signal: this.abort.signal });
    addEventListener("pointerup", () => {
      this.drag = null;
      this.orbiting = false;
    }, { signal: this.abort.signal });
    addEventListener(
      "wheel",
      (e) => this.rig.zoom(e.deltaY > 0 ? 1.1 : 0.9),
      { passive: true, signal: this.abort.signal },
    );
    el.addEventListener("contextmenu", (e) => e.preventDefault(), { signal: this.abort.signal });
    addEventListener("resize", () => {
      this.rig.resize(innerWidth / innerHeight);
      this.renderer.setSize(innerWidth, innerHeight);
      this.composer.setSize(innerWidth, innerHeight);
    }, { signal: this.abort.signal });
  }

  private pointer(e: PointerEvent): THREE.Vector2 {
    return new THREE.Vector2(
      (e.clientX / innerWidth) * 2 - 1,
      -(e.clientY / innerHeight) * 2 + 1,
    );
  }

  private mouseOnPlane(e: PointerEvent, y: number): THREE.Vector3 {
    this.raycaster.setFromCamera(this.pointer(e), this.rig.camera);
    const { origin, direction } = this.raycaster.ray;
    const t = (y - origin.y) / direction.y;
    return origin.clone().add(direction.clone().multiplyScalar(t));
  }

  private stepDrag(): void {
    if (!this.drag?.mouse) return;
    const target = this.mouseOnPlane(this.drag.mouse, this.drag.planeY).add(this.drag.offset);
    target.x = THREE.MathUtils.clamp(target.x, -ARENA_HALF, ARENA_HALF);
    target.z = THREE.MathUtils.clamp(target.z, -ARENA_HALF, ARENA_HALF);
    const p = this.drag.body.translation();
    this.drag.body.setLinvel(
      { x: (target.x - p.x) * 12, y: (this.drag.planeY - p.y) * 12, z: (target.z - p.z) * 12 },
      true,
    );
    const av = this.drag.body.angvel();
    this.drag.body.setAngvel({ x: av.x * 0.8, y: av.y * 0.8, z: av.z * 0.8 }, true);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.abort.abort();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose?.();
    });
    this.composer.dispose?.();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.world.free();
  }
}
