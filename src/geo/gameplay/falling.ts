import * as THREE from "three";
import type { GeoHost } from "../host";
import RAPIER from "@dimforge/rapier3d-compat";
import { CameraRig } from "../core/cameraRig";
import { Quality } from "../core/quality";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

/**
 * FALLING levels 1-5 — simple Tetris-like on-ramp (Chip, 2026-12-22),
 * modeled on his existing game at G:\Projects\tetris\tetris.html:
 * 10x20 well, 7-bag randomizer, ghost piece, hard drop, classic scoring.
 * Solid colors. Level 6+ opens the 3D Blast/Tower progression.
 */

const COLS = 10;
const ROWS = 20;

const SHAPES: { mat: number[][]; color: number }[] = [
  { mat: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], color: 0x00e5e5 }, // I
  { mat: [[1,0,0],[1,1,1],[0,0,0]], color: 0x3366ff },                 // J
  { mat: [[0,0,1],[1,1,1],[0,0,0]], color: 0xff7700 },                 // L
  { mat: [[1,1],[1,1]], color: 0xffcc00 },                             // O
  { mat: [[0,1,1],[1,1,0],[0,0,0]], color: 0x00dd55 },                 // S
  { mat: [[0,1,0],[1,1,1],[0,0,0]], color: 0xaa33dd },                 // T
  { mat: [[1,1,0],[0,1,1],[0,0,0]], color: 0xee2233 },                 // Z
];

interface FallingDebris { mesh: THREE.Mesh; body: RAPIER.RigidBody; life: number }

export class Falling {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private rig: CameraRig;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private quality: Quality;
  private world: RAPIER.World;
  private hud: HTMLElement;
  private clock = new THREE.Clock();
  private level: number;
  private goalLines: number;
  private board: (THREE.Mesh | null)[][] =
    Array.from({ length: ROWS }, () => new Array(COLS).fill(null));
  private bag: number[] = [];
  private piece: { mat: number[][]; color: number; x: number; y: number } | null = null;
  private pieceGroup = new THREE.Group();
  private ghostGroup = new THREE.Group();
  private debris: FallingDebris[] = [];
  private dropTimer = 0;
  private score = 0;
  private lines = 0;
  private over = false;
  private started = false;
  private autoAdvance = false;
  private cubeGeo = new THREE.BoxGeometry(0.92, 0.92, 0.14); // flat tiles

  private host: GeoHost;
  private abort = new AbortController();
  private raf = 0;
  private disposed = false;

  private constructor(world: RAPIER.World, level: number, host: GeoHost) {
    this.host = host;
    this.world = world;
    this.level = level;
    this.goalLines = level * 2;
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
    this.rig.target.set(0, ROWS / 2 - 1, 0);
    this.rig.dist = 27;
    this.rig.pitch = 0; // head-on, no lean
    this.rig.yaw = 0;
    this.rig.update();

    this.scene.background = new THREE.Color(0x04060b);
    this.scene.fog = new THREE.Fog(0x04060b, 40, 80);
    new RGBELoader().load("env/harbor_sky_1k.hdr", (tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromEquirectangular(tex).texture;
      pmrem.dispose();
    });
    this.scene.add(new THREE.HemisphereLight(0x8ca6cc, 0x1a2433, 0.85));
    const sun = new THREE.DirectionalLight(0xfff2dd, 1.6);
    sun.position.set(-10, 26, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 24, bottom: -4 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    // Well: back panel, floor, side rails.
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(COLS + 0.4, ROWS + 0.4, 0.3),
      new THREE.MeshPhysicalMaterial({
        color: 0x0a0e16, roughness: 0.3, metalness: 0.5,
        clearcoat: 0.5, envMapIntensity: 0.8,
      }),
    );
    panel.position.set(0, ROWS / 2 - 0.5, -0.25);
    panel.receiveShadow = true;
    this.scene.add(panel);
    const grid = new THREE.GridHelper(COLS, COLS, 0x2dd4ee, 0x1c3a4a);
    grid.rotation.x = Math.PI / 2;
    grid.scale.y = ROWS / COLS;
    grid.position.set(0, ROWS / 2 - 0.5, -0.08);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    this.scene.add(grid);
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(30, 0.5, 30).setTranslation(0, -1.1, 0),
    );

    this.scene.add(this.pieceGroup, this.ghostGroup);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.rig.camera));
    // No bloom in the on-ramp levels — solid colors, plain and clear.
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight), 0, 0.35, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.quality = new Quality(this.renderer, () => {
      this.bloom.strength = 0;
    }, this.scene);

    this.spawn();
    this.bindInput();
    this.updateHud();
  }

  static async create(host: GeoHost, level: number): Promise<Falling> {
    await RAPIER.init();
    return new Falling(new RAPIER.World({ x: 0, y: -9.81, z: 0 }), level, host);
  }

  private tileTextures = new Map<number, THREE.Texture>();
  private solidMat(color: number): THREE.Material {
    // Beveled block face, after his tetris.html block style:
    // bright top/left edges, dark bottom/right, solid center.
    if (!this.tileTextures.has(color)) {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const ctx = c.getContext("2d")!;
      const hex = `#${color.toString(16).padStart(6, "0")}`;
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fillRect(0, 0, 128, 14);
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.fillRect(0, 0, 14, 128);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, 114, 128, 14);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(114, 0, 14, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.tileTextures.set(color, tex);
    }
    return new THREE.MeshBasicMaterial({ map: this.tileTextures.get(color) });
  }

  private nextFromBag(): { mat: number[][]; color: number } {
    if (this.bag.length === 0) {
      this.bag = SHAPES.map((_, i) => i);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const def = SHAPES[this.bag.pop()!];
    return { mat: def.mat.map((r) => [...r]), color: def.color };
  }

  private collides(mat: number[][], px: number, py: number): boolean {
    for (let y = 0; y < mat.length; y++)
      for (let x = 0; x < mat[y].length; x++) {
        if (!mat[y][x]) continue;
        const bx = px + x;
        const by = py - y;
        if (bx < 0 || bx >= COLS || by < 0) return true;
        if (by < ROWS && this.board[by][bx]) return true;
      }
    return false;
  }

  private spawn(): void {
    const def = this.nextFromBag();
    this.piece = {
      ...def,
      x: Math.floor(COLS / 2) - Math.floor(def.mat[0].length / 2),
      y: ROWS - 1,
    };
    if (this.collides(this.piece.mat, this.piece.x, this.piece.y)) {
      this.over = true;
    }
    this.drawPiece();
    this.updateHud();
  }

  private cellMesh(color: number, ghost = false): THREE.Mesh {
    const mat = ghost
      ? new THREE.MeshStandardMaterial({
          color, transparent: true, opacity: 0.22,
          emissive: color, emissiveIntensity: 0.3, depthWrite: false,
        })
      : this.solidMat(color);
    const m = new THREE.Mesh(this.cubeGeo, mat);
    m.castShadow = !ghost;
    return m;
  }

  private drawPiece(): void {
    this.pieceGroup.clear();
    this.ghostGroup.clear();
    if (!this.piece || this.over) return;
    const { mat, color, x, y } = this.piece;
    let ghostY = y;
    for (let guard = 0; guard < ROWS + 4 && !this.collides(mat, x, ghostY - 1); guard++) ghostY--;
    for (let cy = 0; cy < mat.length; cy++)
      for (let cx = 0; cx < mat[cy].length; cx++) {
        if (!mat[cy][cx]) continue;
        const m = this.cellMesh(color);
        m.position.set(x + cx - COLS / 2 + 0.5, y - cy + 0.5, 0);
        this.pieceGroup.add(m);
        if (ghostY !== y) {
          const g = this.cellMesh(color, true);
          g.position.set(x + cx - COLS / 2 + 0.5, ghostY - cy + 0.5, 0);
          this.ghostGroup.add(g);
        }
      }
  }

  private lock(): void {
    if (!this.piece) return;
    const { mat, color, x, y } = this.piece;
    for (let cy = 0; cy < mat.length; cy++)
      for (let cx = 0; cx < mat[cy].length; cx++) {
        if (!mat[cy][cx]) continue;
        const bx = x + cx;
        const by = y - cy;
        if (by >= ROWS) { this.over = true; continue; }
        const m = this.cellMesh(color);
        m.position.set(bx - COLS / 2 + 0.5, by + 0.5, 0);
        m.receiveShadow = true;
        this.scene.add(m);
        this.board[by][bx] = m;
      }
    this.clearLines();
    if (!this.over && this.lines >= this.goalLines && !this.autoAdvance) {
      this.autoAdvance = true;
      setTimeout(() => {
        this.host.navigate("levels", this.level + 1);
      }, 2500);
    }
    if (!this.over && this.lines < this.goalLines) this.spawn();
    else this.drawPiece();
    this.updateHud();
  }

  private clearLines(): void {
    const full: number[] = [];
    for (let y = 0; y < ROWS; y++)
      if (this.board[y].every((c) => c !== null)) full.push(y);
    if (full.length === 0) return;
    for (const y of full) {
      for (let x = 0; x < COLS; x++) {
        const mesh = this.board[y][x]!;
        const body = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z)
            .setLinvel((x - 4.5) * 1.4, 4 + Math.random() * 2, 2.5)
            .setAngvel({
              x: Math.random() * 6 - 3, y: Math.random() * 6 - 3,
              z: Math.random() * 6 - 3,
            }),
        );
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.46, 0.46, 0.46), body);
        this.debris.push({ mesh, body, life: 2.4 });
      }
    }
    this.board = this.board.filter((_, y) => !full.includes(y));
    while (this.board.length < ROWS) this.board.push(new Array(COLS).fill(null));
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const m = this.board[y][x];
        if (m) m.position.y = y + 0.5;
      }
    const points = [0, 40, 100, 300, 1200];
    this.score += points[full.length] * this.level;
    this.lines += full.length;
  }

  private move(dx: number): void {
    if (!this.piece || this.over) return;
    if (!this.collides(this.piece.mat, this.piece.x + dx, this.piece.y)) {
      this.piece.x += dx;
      this.drawPiece();
    }
  }

  private rotate(): void {
    if (!this.piece || this.over) return;
    const mat = this.piece.mat;
    const rotated = mat[0].map((_, i) => mat.map((row) => row[i]).reverse());
    let offset = 0;
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!this.collides(rotated, this.piece.x + kick, this.piece.y)) {
        offset = kick;
        this.piece.mat = rotated;
        this.piece.x += offset;
        this.drawPiece();
        return;
      }
    }
  }

  private stepDown(): void {
    if (!this.piece || this.over) return;
    if (!this.collides(this.piece.mat, this.piece.x, this.piece.y - 1)) {
      this.piece.y--;
      this.drawPiece();
    } else {
      this.lock();
    }
  }

  private hardDrop(): void {
    if (!this.piece || this.over) return;
    for (let guard = 0; guard < ROWS + 4 &&
         !this.collides(this.piece.mat, this.piece.x, this.piece.y - 1); guard++) {
      this.piece.y--;
      this.score += 2;
    }
    this.lock();
  }

  private updateHud(): void {
    if (!this.started) {
      this.hud.innerHTML =
        `Geo<br>LEVEL ${this.level}` +
        `<br><span>Click or press Space to start<br>←→ steer · ↓ soft drop · ↑ rotate · Space hard drop<br>mouse: move to steer, click rotate, right-click hard drop</span>`;
      return;
    }
    const won = this.lines >= this.goalLines;
    this.hud.innerHTML = won
      ? `LEVEL ${this.level} COMPLETE<br>Score ${this.score} &nbsp; Lines ${this.lines}` +
        `<br><span>Next level in a moment, keeper…</span>`
      : this.over
      ? `LEVEL ${this.level}<br>Score ${this.score} &nbsp; Lines ${this.lines}/${this.goalLines}` +
        `<br><span>The well is full. Press Restart, keeper.</span>`
      : `LEVEL ${this.level}<br>Score ${this.score} &nbsp; Lines ${this.lines}/${this.goalLines}` +
        `<br><span>←→ steer · ↓ soft drop · ↑/R rotate · Space hard drop</span>`;
  }

  private bindInput(): void {
    addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (!this.started) {
        if (k === " " || k === "enter") {
          e.preventDefault();
          this.started = true;
          this.updateHud();
        }
        return;
      }
      if (k === "arrowleft" || k === "a") { e.preventDefault(); this.move(-1); }
      else if (k === "arrowright" || k === "d") { e.preventDefault(); this.move(1); }
      else if (k === "arrowdown" || k === "s") { e.preventDefault(); this.stepDown(); this.score += 1; }
      else if (k === "arrowup" || k === "w" || k === "r") { e.preventDefault(); this.rotate(); }
      else if (k === " ") { e.preventDefault(); this.hardDrop(); }
    }, { signal: this.abort.signal });
    // Touch gestures from his tetris.html: swipe steer/drop, tap rotate.
    let touchStart = { x: 0, y: 0, t: 0 };
    let touchPos = { x: 0, y: 0 };
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", (e) => {
      if (!this.started) { this.started = true; this.updateHud(); return; }
      if (e.pointerType === "mouse") {
        if (e.button === 2) this.hardDrop();
        else if (e.button === 0) this.rotate();
        return;
      }
      touchStart = { x: e.clientX, y: e.clientY, t: Date.now() };
      touchPos = { x: e.clientX, y: e.clientY };
    }, { signal: this.abort.signal });
    el.addEventListener("contextmenu", (e) => e.preventDefault(), { signal: this.abort.signal });
    el.addEventListener("pointermove", (e) => {
      if (!this.started) return;
      if (e.pointerType === "mouse" && e.buttons === 0 && this.piece) {
        // Mouse steer: piece follows the pointer column.
        const frac = e.clientX / innerWidth;
        const target = Math.round(frac * (COLS - 1));
        const center = this.piece.x + Math.floor(this.piece.mat[0].length / 2);
        if (target !== center) this.move(target > center ? 1 : -1);
        return;
      }
      if (e.buttons === 0) return;
      const dx = e.clientX - touchPos.x;
      const dy = e.clientY - touchPos.y;
      if (Math.abs(dx) > 25) {
        this.move(dx > 0 ? 1 : -1);
        touchPos = { x: e.clientX, y: e.clientY };
      } else if (dy > 30) {
        this.stepDown();
        touchPos.y = e.clientY;
      }
    }, { signal: this.abort.signal });
    el.addEventListener("pointerup", (e) => {
      if (!this.started) return;
      const dx = Math.abs(e.clientX - touchStart.x);
      const dy = Math.abs(e.clientY - touchStart.y);
      if (dx < 10 && dy < 10 && Date.now() - touchStart.t < 300) this.rotate();
    }, { signal: this.abort.signal });
    this.host.bar.querySelectorAll<HTMLButtonElement>("button").forEach((b) =>
      b.addEventListener("click", () => {
        const kind = b.dataset.kind!;
        if (kind === "next") this.host.navigate("levels", this.level + 1);
        else if (kind === "newgame") this.host.restart();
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
      if (this.started && !this.over && this.lines < this.goalLines) {
        this.dropTimer += dt;
        const interval = Math.max(0.12, 0.85 - this.level * 0.11);
        if (this.dropTimer >= interval) {
          this.dropTimer = 0;
          this.stepDown();
        }
      }
      this.world.timestep = dt;
      this.world.step();
      this.debris = this.debris.filter((d) => {
        d.life -= dt;
        const p = d.body.translation();
        const q = d.body.rotation();
        d.mesh.position.set(p.x, p.y, p.z);
        d.mesh.quaternion.set(q.x, q.y, q.z, q.w);
        if (d.life <= 0) {
          this.scene.remove(d.mesh);
          this.world.removeRigidBody(d.body);
          return false;
        }
        return true;
      });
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
