import * as THREE from "three";
import type { GeoHost } from "../host";
import RAPIER from "@dimforge/rapier3d-compat";
import { CameraRig } from "../core/cameraRig";
import { Quality } from "../core/quality";
import { Blocks, type MaterialName } from "../systems/blocks";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

/**
 * TOWER level — build upward, height is the score (docs/TOWER-DESIGN.md).
 * A level type inside Blast's endless progression: Blast, Tower, repeat
 * harder. Reach the target height and hold it stable to advance.
 */

type Shape = "box" | "plank" | "beam" | "cylinder" | "wedge" | "lpiece";
const SHAPES: Shape[] = ["box", "plank", "beam", "cylinder", "wedge", "lpiece"];
const MATERIALS: MaterialName[] = ["wood", "stone", "steel", "rubber", "energy"];

export class Tower {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private rig: CameraRig;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private quality: Quality;
  private world: RAPIER.World;
  private blocks: Blocks;
  private hud: HTMLElement;
  private clock = new THREE.Clock();
  private level: number;
  private target: number;
  private best = 0;
  private holdTime = 0;
  private won = false;
  private tray: { shape: Shape; material: MaterialName }[] = [];
  private selected = 0;
  private heightLine: THREE.Line;
  private targetLine: THREE.Line;
  private orbiting = false;
  private lastX = 0;
  private lastY = 0;
  private raycaster = new THREE.Raycaster();
  private hover = new THREE.Vector3();
  private ghost: THREE.Mesh;

  private host: GeoHost;
  private abort = new AbortController();
  private raf = 0;
  private disposed = false;

  private constructor(world: RAPIER.World, level: number, host: GeoHost) {
    this.host = host;
    this.world = world;
    this.level = level;
    const cycle = Math.max(1, Math.ceil((level - 5) / 2));
    this.target = 3 + cycle * 1.2; // gentle first tower, escalates per cycle
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.host.container.appendChild(this.renderer.domElement);
    this.hud = this.host.hud;
    this.rig = new CameraRig(innerWidth / innerHeight);
    this.rig.target.set(0, 3, 0);
    this.rig.dist = 18;
    this.rig.pitch = 0.55;
    this.rig.update();

    this.scene.background = new THREE.Color(0x04060b);
    this.scene.fog = new THREE.Fog(0x04060b, 34, 70);
    new RGBELoader().load("env/harbor_sky_1k.hdr", (tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromEquirectangular(tex).texture;
      pmrem.dispose();
    });
    this.scene.add(new THREE.HemisphereLight(0x8ca6cc, 0x1a2433, 0.85));
    const sun = new THREE.DirectionalLight(0xfff2dd, 1.6);
    sun.position.set(-12, 22, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 16, bottom: -6 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    const accents = [
      new THREE.PointLight(0xffb36b, 60, 44, 1.8),
      new THREE.PointLight(0x4db8ff, 45, 44, 1.8),
    ];
    accents[0].position.set(9, 11, 7);
    accents[1].position.set(-10, 8, -8);
    accents.forEach((l) => this.scene.add(l));

    // Base platform shrinks as levels climb.
    const baseSize = Math.max(5, 9 - cycle * 0.5);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(baseSize, 0.4, baseSize),
      new THREE.MeshPhysicalMaterial({
        color: 0x0a0e16, roughness: 0.22, metalness: 0.65,
        clearcoat: 0.6, envMapIntensity: 1.2,
      }),
    );
    base.position.y = -0.2;
    base.receiveShadow = true;
    this.scene.add(base);
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(baseSize / 2, 0.2, baseSize / 2)
        .setTranslation(0, -0.2, 0).setFriction(0.9),
    );
    // Safety floor far below so fallen blocks land somewhere.
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(40, 0.5, 40).setTranslation(0, -6.5, 0),
    );

    this.blocks = new Blocks(this.scene, world);

    const lineMat = (color: number) =>
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const lineGeo = () =>
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-baseSize / 2 - 1, 0, 0),
        new THREE.Vector3(baseSize / 2 + 1, 0, 0),
      ]);
    this.heightLine = new THREE.Line(lineGeo(), lineMat(0x00ffa3));
    this.targetLine = new THREE.Line(lineGeo(), lineMat(0xff2bd6));
    this.targetLine.position.y = this.target;
    this.scene.add(this.heightLine, this.targetLine);

    this.ghost = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        color: 0x34d399, transparent: true, opacity: 0.35,
        emissive: 0x34d399, emissiveIntensity: 0.6, depthWrite: false,
      }),
    );
    this.scene.add(this.ghost);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.rig.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.4, 0.85);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.quality = new Quality(this.renderer, (v) => {
      this.bloom.strength = v;
    }, this.scene);

    this.dealTray();
    this.bindInput();
    this.updateHud(0);
  }

  static async create(host: GeoHost, level: number): Promise<Tower> {
    await RAPIER.init();
    return new Tower(new RAPIER.World({ x: 0, y: -9.81, z: 0 }), level, host);
  }

  private dealTray(): void {
    this.tray = Array.from({ length: 3 }, () => ({
      shape: SHAPES[Math.floor(Math.random() * SHAPES.length)],
      material: MATERIALS[Math.floor(Math.random() * MATERIALS.length)],
    }));
    this.selected = 0;
  }

  private towerHeight(): number {
    let top = 0;
    for (const b of this.blocks.list) {
      const p = b.body.translation();
      if (Math.abs(p.x) < 6 && Math.abs(p.z) < 6 && p.y > 0) {
        top = Math.max(top, p.y + 0.5);
      }
    }
    return top;
  }

  private updateHud(height: number): void {
    const trayText = this.tray
      .map((t, i) => `${i === this.selected ? "▶" : " "}${t.material} ${t.shape}`)
      .join(" &nbsp; ");
    this.hud.innerHTML = this.won
      ? `LEVEL ${this.level} — TOWER COMPLETE<br>Height ${height.toFixed(1)} m` +
        `<br><span>Press Next Level, keeper.</span>`
      : `LEVEL ${this.level} — TOWER<br>Height ${height.toFixed(1)} / ${this.target.toFixed(1)} m` +
        ` &nbsp; Best ${this.best.toFixed(1)} m<br><span>${trayText}` +
        `<br>drag orbit · Q/E turn · WASD/arrows aim · Space/click drop · 1/2/3 piece · wheel zoom</span>`;
  }

  private drop(): void {
    if (this.won) return;
    const piece = this.tray[this.selected];
    const height = Math.max(this.towerHeight(), 1);
    this.blocks.spawn(
      piece.shape,
      new THREE.Vector3(this.hover.x, height + 2.2, this.hover.z),
      piece.material,
    );
    this.tray.splice(this.selected, 1);
    if (this.tray.length === 0) this.dealTray();
    this.selected = Math.min(this.selected, this.tray.length - 1);
  }

  private bindInput(): void {
    const el = this.renderer.domElement;
    el.addEventListener("pointermove", (e) => {
      if (this.orbiting) {
        this.rig.orbit(e.clientX - this.lastX, e.clientY - this.lastY);
      } else {
        this.raycaster.setFromCamera(
          new THREE.Vector2((e.clientX / innerWidth) * 2 - 1,
            -(e.clientY / innerHeight) * 2 + 1),
          this.rig.camera,
        );
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const hit = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(plane, hit)) {
          this.hover.set(
            THREE.MathUtils.clamp(hit.x, -4, 4), 0,
            THREE.MathUtils.clamp(hit.z, -4, 4),
          );
        }
      }
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    }, { signal: this.abort.signal });
    let downX = 0, downY = 0, pending = false;
    el.addEventListener("pointerdown", (e) => {
      this.lastX = downX = e.clientX;
      this.lastY = downY = e.clientY;
      this.orbiting = true; // drag orbits; clean click drops
      pending = e.button === 0;
    }, { signal: this.abort.signal });
    addEventListener("pointerup", (e) => {
      if (pending && Math.hypot(e.clientX - downX, e.clientY - downY) <= 6) this.drop();
      pending = false;
      this.orbiting = false;
    }, { signal: this.abort.signal });
    el.addEventListener("contextmenu", (e) => e.preventDefault(), { signal: this.abort.signal });
    addEventListener("wheel", (e) => this.rig.zoom(e.deltaY > 0 ? 1.1 : 0.9),
      { passive: true, signal: this.abort.signal });
    addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (k === "q") this.rig.orbit(-60, 0);
      if (k === "e") this.rig.orbit(60, 0);
      if (k === " " || k === "enter") { e.preventDefault(); this.drop(); }
      const moves: Record<string, [number, number]> = {
        arrowleft: [-0.5, 0], a: [-0.5, 0], arrowright: [0.5, 0], d: [0.5, 0],
        arrowup: [0, -0.5], w: [0, -0.5], arrowdown: [0, 0.5], s: [0, 0.5],
      };
      if (moves[k]) {
        e.preventDefault();
        this.hover.x = Math.min(4, Math.max(-4, this.hover.x + moves[k][0]));
        this.hover.z = Math.min(4, Math.max(-4, this.hover.z + moves[k][1]));
      }
      if (["1", "2", "3"].includes(e.key)) {
        this.selected = Math.min(Number(e.key) - 1, this.tray.length - 1);
      }
    }, { signal: this.abort.signal });
    this.host.bar.querySelectorAll<HTMLButtonElement>("button").forEach((b) =>
      b.addEventListener("click", () => {
        const kind = b.dataset.kind!;
        if (kind === "next") this.host.navigate("levels", this.level + 1);
        else if (kind === "restart") this.host.restart();
        else if (kind === "playground") this.host.navigate("playground");
      }, { signal: this.abort.signal }),
    );
    addEventListener("resize", () => {
      this.rig.resize(innerWidth / innerHeight);
      this.renderer.setSize(innerWidth, innerHeight);
      this.composer.setSize(innerWidth, innerHeight);
    }, { signal: this.abort.signal });
  }

  run(): void {
    const animate = () => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(animate);
      const dt = Math.min(this.clock.getDelta(), 1 / 30);
      this.world.timestep = dt;
      this.world.step();
      this.blocks.sync();
      const height = this.towerHeight();
      this.best = Math.max(this.best, height);
      this.heightLine.position.y = height;
      this.ghost.position.set(this.hover.x, Math.max(height, 1) + 2.2, this.hover.z);
      // Win: at/above target and stable for 2 seconds.
      if (!this.won && height >= this.target) {
        this.holdTime += dt;
        if (this.holdTime >= 2) this.won = true;
      } else {
        this.holdTime = 0;
      }
      this.updateHud(height);
      this.quality.tick();
      this.composer.render();
    };
    animate();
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
