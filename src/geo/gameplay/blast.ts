import * as THREE from "three";
import type { GeoHost } from "../host";
import RAPIER from "@dimforge/rapier3d-compat";
import { CameraRig } from "../core/cameraRig";
import { Quality } from "../core/quality";
import { materialFor } from "../systems/textures";
import type { MaterialName } from "../systems/blocks";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

/**
 * BLAST v1 — design: docs/BLAST-DESIGN.md (Chip, 2026-12-22)
 * 8x8 footprint, 6 layers. Pieces settle with gravity. Only a full
 * 64-cell plane clears. Tray of 3 classic polyominoes, full 3D rotation.
 */

const W = 8, D = 8, H = 6;
type Cell = [number, number, number]; // x, y, z offsets

const PIECES: { name: string; cells: Cell[]; weight: number }[] = [
  { name: "bar3", cells: [[0,0,0],[1,0,0],[2,0,0]], weight: 10 },
  { name: "bar4", cells: [[0,0,0],[1,0,0],[2,0,0],[3,0,0]], weight: 8 },
  { name: "bar5", cells: [[0,0,0],[1,0,0],[2,0,0],[3,0,0],[4,0,0]], weight: 5 },
  { name: "square2", cells: [[0,0,0],[1,0,0],[0,0,1],[1,0,1]], weight: 10 },
  { name: "square3", cells: [[0,0,0],[1,0,0],[2,0,0],[0,0,1],[1,0,1],[2,0,1],[0,0,2],[1,0,2],[2,0,2]], weight: 6 },
  { name: "rect23", cells: [[0,0,0],[1,0,0],[0,0,1],[1,0,1],[0,0,2],[1,0,2]], weight: 8 },
  { name: "L3", cells: [[0,0,0],[0,0,1],[0,0,2],[1,0,2]], weight: 8 },
  { name: "L2", cells: [[0,0,0],[0,0,1],[1,0,1]], weight: 7 },
  { name: "T", cells: [[0,0,0],[1,0,0],[2,0,0],[1,0,1]], weight: 8 },
  { name: "S", cells: [[1,0,0],[2,0,0],[0,0,1],[1,0,1]], weight: 6 },
  { name: "corner", cells: [[0,0,0],[1,0,0],[0,0,1]], weight: 7 },
  { name: "plus", cells: [[1,0,0],[0,0,1],[1,0,1],[2,0,1],[1,0,2]], weight: 5 },
  { name: "single", cells: [[0,0,0]], weight: 3 },
  { name: "domino", cells: [[0,0,0],[1,0,0]], weight: 6 },
];

const MATERIALS: MaterialName[] = ["wood", "stone", "steel", "rubber", "glass", "energy"];
const NEON = [0x00cfff, 0xff2bd6, 0xff8a00, 0x7c3aed, 0xff2b6a, 0x00ffa3];

interface TrayPiece {
  cells: Cell[];
  material: MaterialName;
  hue: number;
  group: THREE.Group;
  used: boolean;
}

interface Falling {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  life: number;
}

export class Blast {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private rig: CameraRig;
  private composer: EffectComposer;
  private world: RAPIER.World;
  private grid: (THREE.Mesh | null)[][][] = [];
  private tray: TrayPiece[] = [];
  private selected = 0;
  private ghost = new THREE.Group();
  private hover: { x: number; z: number } | null = null;
  private falling: Falling[] = [];
  private score = 0;
  private planes = 0;
  private over = false;
  private hud: HTMLElement;
  private clock = new THREE.Clock();
  private quality: Quality;
  private bloom: UnrealBloomPass;
  private orbiting = false;
  private pendingPlace = false;
  private lastX = 0;
  private lastY = 0;
  private raycaster = new THREE.Raycaster();
  private cubeGeo = new THREE.BoxGeometry(0.94, 0.94, 0.94);

  private level: number;
  private goalPlanes: number;
  private flat: boolean;

  private host: GeoHost;
  private abort = new AbortController();
  private raf = 0;
  private disposed = false;

  private constructor(world: RAPIER.World, level = 1, host: GeoHost) {
    this.host = host;
    this.level = level;
    this.flat = level <= 5;
    this.goalPlanes = this.flat ? level : Math.max(1, Math.ceil((level - 5) / 2));
    this.world = world;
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
    this.rig.target.set(0, 2, 0);
    this.rig.dist = 17;
    this.rig.pitch = this.flat ? 1.05 : 0.72;
    this.rig.update();

    this.scene.background = new THREE.Color(0x04060b);
    this.scene.fog = new THREE.Fog(0x04060b, 30, 65);
    new RGBELoader().load("env/harbor_sky_1k.hdr", (tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromEquirectangular(tex).texture;
      pmrem.dispose();
    });
    this.scene.add(new THREE.HemisphereLight(0x8ca6cc, 0x1a2433, 0.85));
    const sun = new THREE.DirectionalLight(0xfff2dd, 1.6);
    sun.position.set(-12, 20, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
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

    this.buildBoard();
    for (let y = 0; y < H; y++) {
      this.grid.push([]);
      for (let x = 0; x < W; x++) this.grid[y].push(new Array(D).fill(null));
    }
    // Physics floor for cleared-cube bursts.
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(30, 0.5, 30).setTranslation(0, -0.55, 0),
    );

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.rig.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.4, 0.85);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.quality = new Quality(this.renderer, (v) => {
      this.bloom.strength = v;
    }, this.scene);

    this.scene.add(this.ghost);
    this.dealTray();
    this.bindInput();
    this.updateHud();
  }

  static async create(host: GeoHost, level = 1): Promise<Blast> {
    await RAPIER.init();
    return new Blast(new RAPIER.World({ x: 0, y: -9.81, z: 0 }), level, host);
  }

  private cellPos(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x - W / 2 + 0.5, y + 0.5, z - D / 2 + 0.5);
  }

  private buildBoard(): void {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.6, 0.3, D + 0.6),
      new THREE.MeshStandardMaterial({ color: 0x0a0e16, roughness: 0.25, metalness: 0.6 }),
    );
    base.position.y = -0.15;
    base.receiveShadow = true;
    this.scene.add(base);
    // Grid lines on the base + wireframe volume so layers read.
    const gridHelper = new THREE.GridHelper(W, W, 0x2dd4ee, 0x1c3a4a);
    gridHelper.position.y = 0.01;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.5;
    this.scene.add(gridHelper);
    if (this.flat) return; // 2D levels: no volume wireframe, just the grid
    const volume = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D)),
      new THREE.LineBasicMaterial({ color: 0x2dd4ee, transparent: true, opacity: 0.28 }),
    );
    volume.position.y = H / 2;
    this.scene.add(volume);
    // Layer rings.
    for (let y = 1; y < H; y++) {
      const ring = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.PlaneGeometry(W, D)),
        new THREE.LineBasicMaterial({ color: 0x1c3a4a, transparent: true, opacity: 0.35 }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = y;
      this.scene.add(ring);
    }
  }

  private dealTray(): void {
    for (const p of this.tray) this.scene.remove(p.group);
    this.tray = [];
    const totalWeight = PIECES.reduce((a, p) => a + p.weight, 0);
    for (let i = 0; i < 3; i++) {
      let roll = Math.random() * totalWeight;
      let def = PIECES[0];
      for (const p of PIECES) {
        roll -= p.weight;
        if (roll <= 0) { def = p; break; }
      }
      const material = MATERIALS[Math.floor(Math.random() * MATERIALS.length)];
      const hue = NEON[Math.floor(Math.random() * NEON.length)];
      const piece: TrayPiece = {
        cells: def.cells.map((c) => [...c] as Cell),
        material, hue, group: new THREE.Group(), used: false,
      };
      this.buildPieceMesh(piece, 0.62);
      piece.group.position.set((i - 1) * 4.6, 0.4, D / 2 + 3.2);
      this.scene.add(piece.group);
      this.tray.push(piece);
    }
    this.selected = 0;
    this.over = false;
    this.refreshTray();
    this.checkGameOver();
  }

  private pieceMaterial(piece: TrayPiece): THREE.Material {
    // Solid colors for now — readability first, materials return later.
    return new THREE.MeshPhysicalMaterial({
      color: piece.hue, roughness: 0.32, metalness: 0.05,
      clearcoat: 0.7, clearcoatRoughness: 0.2, envMapIntensity: 0.9,
      emissive: piece.hue, emissiveIntensity: 0.12,
    });
  }

  private buildPieceMesh(piece: TrayPiece, scale: number): void {
    piece.group.clear();
    const mat = this.pieceMaterial(piece);
    const maxX = Math.max(...piece.cells.map((c) => c[0]));
    const maxY = Math.max(...piece.cells.map((c) => c[1]));
    const maxZ = Math.max(...piece.cells.map((c) => c[2]));
    for (const [x, y, z] of piece.cells) {
      const m = new THREE.Mesh(this.cubeGeo, mat);
      m.scale.setScalar(scale);
      m.position.set(
        (x - maxX / 2) * scale, (y - maxY / 2) * scale + 0.4, (z - maxZ / 2) * scale,
      );
      m.castShadow = true;
      piece.group.add(m);
    }
  }

  private refreshTray(): void {
    this.tray.forEach((p, i) => {
      p.group.visible = !p.used;
      const s = i === this.selected && !p.used ? 1.18 : 0.9;
      p.group.scale.setScalar(s);
      p.group.position.y = i === this.selected && !p.used ? 0.75 : 0.4;
    });
    this.updateGhost();
  }

  /** Drop height for a piece at board x,z, or -1 if it cannot fit. */
  private columnTop(x: number, z: number): number {
    for (let y = H - 1; y >= 0; y--) if (this.grid[y][x][z]) return y;
    return -1;
  }

  private dropY(cells: Cell[], bx: number, bz: number): number {
    if (this.flat) {
      for (const [x, , z] of cells) {
        if (bx + x < 0 || bx + x >= W || bz + z < 0 || bz + z >= D) return -1;
        if (this.grid[0][bx + x][bz + z]) return -1;
      }
      return 0;
    }
    let y = 0;
    for (const [x, cy, z] of cells) {
      if (bx + x < 0 || bx + x >= W || bz + z < 0 || bz + z >= D) return -1;
      y = Math.max(y, this.columnTop(bx + x, bz + z) + 1 - cy);
    }
    if (cells.some(([, cy]) => y + cy >= H)) return -1;
    return y;
  }

  private updateGhost(): void {
    this.ghost.clear();
    const piece = this.tray[this.selected];
    if (!piece || piece.used || !this.hover || this.over) return;
    const y = this.dropY(piece.cells, this.hover.x, this.hover.z);
    const valid = y >= 0;
    const mat = new THREE.MeshStandardMaterial({
      color: valid ? 0x34d399 : 0xff2b6a,
      transparent: true, opacity: 0.32, emissive: valid ? 0x34d399 : 0xff2b6a,
      emissiveIntensity: 0.25, depthWrite: false,
    });
    const showY = valid ? y : H - 1;
    for (const [x, cy, z] of piece.cells) {
      const m = new THREE.Mesh(this.cubeGeo, mat);
      m.position.copy(this.cellPos(this.hover.x + x, Math.min(showY + cy, H - 1), this.hover.z + z));
      this.ghost.add(m);
    }
  }

  private place(): void {
    const piece = this.tray[this.selected];
    if (!piece || piece.used || !this.hover || this.over) return;
    const y = this.dropY(piece.cells, this.hover.x, this.hover.z);
    if (y < 0) return;
    const mat = this.pieceMaterial(piece);
    for (const [x, cy, z] of piece.cells) {
      const mesh = new THREE.Mesh(this.cubeGeo, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.copy(this.cellPos(this.hover.x + x, y + cy, this.hover.z + z));
      // Drop-in animation: start above, settle to cell.
      mesh.position.y += 3;
      mesh.userData.targetY = y + cy + 0.5;
      this.scene.add(mesh);
      this.grid[y + cy][this.hover.x + x][this.hover.z + z] = mesh;
    }
    piece.used = true;
    this.score += piece.cells.length * 10;
    // Advance selection to next unused piece.
    const next = this.tray.findIndex((p) => !p.used);
    if (next === -1) {
      setTimeout(() => { this.clearPlanes(); this.dealTray(); this.updateHud(); }, 350);
    } else {
      this.selected = next;
      setTimeout(() => { this.clearPlanes(); this.updateHud(); }, 350);
    }
    this.refreshTray();
    this.updateHud();
  }

  private clearPlanes(): void {
    if (this.flat) return this.clearLines();
    let cleared = 0;
    for (let y = 0; y < H; y++) {
      const full = this.grid[y].every((col) => col.every((c) => c !== null));
      if (!full) continue;
      cleared++;
      // Blast: plane cubes become physics bodies and tumble away.
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          const mesh = this.grid[y][x][z]!;
          this.grid[y][x][z] = null;
          const body = this.world.createRigidBody(
            RAPIER.RigidBodyDesc.dynamic()
              .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z)
              .setLinvel((x - 3.5) * 1.1, 3.5 + Math.random() * 2, (z - 3.5) * 1.1)
              .setAngvel({ x: Math.random() * 6 - 3, y: Math.random() * 6 - 3, z: Math.random() * 6 - 3 }),
          );
          this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.47, 0.47, 0.47), body);
          this.falling.push({ mesh, body, life: 2.6 });
        }
      }
    }
    if (cleared > 0) {
      this.planes += cleared;
      this.score += cleared * 640 + (cleared - 1) * 320;
      // Collapse: compact non-empty layers downward, single pass.
      const kept = this.grid.filter(
        (layer) => layer.some((col) => col.some((c) => c !== null)),
      );
      while (kept.length < H) {
        kept.push(Array.from({ length: W }, () => new Array(D).fill(null)));
      }
      this.grid = kept;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          for (let z = 0; z < D; z++) {
            const m = this.grid[y][x][z];
            if (m) m.userData.targetY = y + 0.5;
          }
    }
    this.checkGameOver();
  }

  private clearLines(): void {
    const rows: number[] = [];
    const cols: number[] = [];
    for (let z = 0; z < D; z++)
      if (this.grid[0].every((col) => col[z] !== null)) rows.push(z);
    for (let x = 0; x < W; x++)
      if (this.grid[0][x].every((c) => c !== null)) cols.push(x);
    const cleared = rows.length + cols.length;
    if (cleared === 0) { this.checkGameOver(); return; }
    const doomed = new Set<string>();
    rows.forEach((z) => { for (let x = 0; x < W; x++) doomed.add(`${x},${z}`); });
    cols.forEach((x) => { for (let z = 0; z < D; z++) doomed.add(`${x},${z}`); });
    for (const key of doomed) {
      const [x, z] = key.split(",").map(Number);
      const mesh = this.grid[0][x][z]!;
      this.grid[0][x][z] = null;
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z)
          .setLinvel((x - 3.5) * 1.2, 4 + Math.random() * 2, (z - 3.5) * 1.2)
          .setAngvel({ x: Math.random() * 6 - 3, y: Math.random() * 6 - 3, z: Math.random() * 6 - 3 }),
      );
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.47, 0.47, 0.47), body);
      this.falling.push({ mesh, body, life: 2.6 });
    }
    this.planes += cleared;
    this.score += cleared * 80 + (cleared - 1) * 40;
    this.checkGameOver();
  }

  private anyFit(): boolean {
    // Ground-truth brute force: any orientation, any position, cells
    // in bounds and empty, piece supported from below. No shortcuts.
    for (const p of this.tray) {
      if (p.used) continue;
      for (const cells of this.flat ? flatOrientations(p.cells) : orientations(p.cells)) {
        for (let bx = 0; bx < W; bx++)
          for (let bz = 0; bz < D; bz++)
            for (let by = 0; by < H; by++) {
              const ok = cells.every(([x, cy, z]) =>
                bx + x < W && bz + z < D && by + cy < H &&
                this.grid[by + cy][bx + x][bz + z] === null);
              if (!ok) continue;
              const supported = cells.some(([x, cy, z]) =>
                by + cy === 0 ||
                this.grid[by + cy - 1][bx + x][bz + z] !== null);
              if (supported) return true;
            }
      }
    }
    return false;
  }

  private checkGameOver(): void {
    // Only when an unused piece exists: between trays every piece is
    // used, and "nothing fits" would be a lie about an empty tray.
    if (!this.over && this.tray.some((p) => !p.used) && !this.anyFit()) {
      this.over = true;
      this.updateHud();
    }
  }

  private planeProgress(): number {
    let best = 0;
    for (let y = 0; y < H; y++) {
      let n = 0;
      for (let x = 0; x < W; x++)
        for (let z = 0; z < D; z++) if (this.grid[y][x][z]) n++;
      best = Math.max(best, n);
    }
    return best;
  }

  private updateHud(): void {
    const progress = this.planeProgress();
    const won = this.planes >= this.goalPlanes;
    this.hud.innerHTML = won
      ? `LEVEL ${this.level} — ${this.flat ? "GRID" : "BLAST"} COMPLETE<br>Score ${this.score} &nbsp; ${this.flat ? "Lines" : "Planes"} ${this.planes}` +
        `<br><span>Press Next Level, keeper.</span>`
      : this.over
      ? `LEVEL ${this.level} — ${this.flat ? "GRID" : "BLAST"}<br>Score ${this.score} &nbsp; ${this.flat ? "Lines" : "Planes"} ${this.planes}/${this.goalPlanes}` +
        `<br><span>${this.flat ? "The grid is full" : "The volume is full"}. Press Restart, keeper.</span>`
      : `LEVEL ${this.level} — ${this.flat ? "GRID" : "BLAST"}<br>Score ${this.score} &nbsp; ${this.flat ? "Lines" : "Planes"} ${this.planes}/${this.goalPlanes}` +
        `<br><span>${this.flat ? "Clear rows and columns" : `Best plane ${progress}/64`} &nbsp;·&nbsp; click tray piece, hover board, click to drop` +
        `<br>drag orbit · Q/E turn · WASD/arrows aim · Space place · R rotate · T tip · Tab piece · wheel zoom</span>`;
  }

  private rotate(axis: "y" | "x"): void {
    if (this.flat && axis === "x") return; // 2D levels stay flat
    const piece = this.tray[this.selected];
    if (!piece || piece.used) return;
    piece.cells = piece.cells.map(([x, y, z]): Cell =>
      axis === "y" ? [z, y, -x] : [x, -z, y],
    );
    normalize(piece.cells);
    this.buildPieceMesh(piece, 0.62);
    this.refreshTray();
  }

  private bindInput(): void {
    const el = this.renderer.domElement;
    el.addEventListener("pointermove", (e) => {
      if (this.orbiting) {
        this.rig.orbit(e.clientX - this.lastX, e.clientY - this.lastY);
      } else {
        this.raycaster.setFromCamera(
          new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1),
          this.rig.camera,
        );
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const hit = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(plane, hit)) {
          const x = Math.floor(hit.x + W / 2);
          const z = Math.floor(hit.z + D / 2);
          this.hover = x >= 0 && x < W && z >= 0 && z < D ? { x, z } : null;
          this.updateGhost();
        }
      }
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    }, { signal: this.abort.signal });
    let downX = 0, downY = 0;
    el.addEventListener("pointerdown", (e) => {
      this.lastX = downX = e.clientX;
      this.lastY = downY = e.clientY;
      if (e.button === 2 || e.button === 1) { this.orbiting = true; return; }
      this.orbiting = true; // left-drag orbits; a clean click places
      // Tray pick: raycast against tray groups.
      this.raycaster.setFromCamera(
        new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1),
        this.rig.camera,
      );
      for (let i = 0; i < this.tray.length; i++) {
        if (this.tray[i].used) continue;
        if (this.raycaster.intersectObject(this.tray[i].group, true).length > 0) {
          this.selected = i;
          this.refreshTray();
          return;
        }
      }
      this.pendingPlace = true;
    }, { signal: this.abort.signal });
    addEventListener("pointerup", (e) => {
      const dragged = Math.hypot(e.clientX - downX, e.clientY - downY) > 6;
      if (this.pendingPlace && !dragged) this.place();
      this.pendingPlace = false;
      this.orbiting = false;
    }, { signal: this.abort.signal });
    el.addEventListener("contextmenu", (e) => e.preventDefault(), { signal: this.abort.signal });
    addEventListener("wheel", (e) => this.rig.zoom(e.deltaY > 0 ? 1.1 : 0.9), { passive: true, signal: this.abort.signal });
    addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (k === "r") this.rotate("y");
      if (k === "t") this.rotate("x");
      if (k === "q") this.rig.orbit(-60, 0);
      if (k === "e") this.rig.orbit(60, 0);
      if (k === " " || k === "enter") { e.preventDefault(); this.place(); }
      if (k === "tab") {
        e.preventDefault();
        const open = this.tray.map((p, i) => (p.used ? -1 : i)).filter((i) => i >= 0);
        if (open.length) {
          this.selected = open[(open.indexOf(this.selected) + 1) % open.length];
          this.refreshTray();
        }
      }
      const moves: Record<string, [number, number]> = {
        arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
        arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      };
      if (moves[k]) {
        e.preventDefault();
        const h = this.hover ?? { x: 3, z: 3 };
        this.hover = {
          x: Math.min(W - 1, Math.max(0, h.x + moves[k][0])),
          z: Math.min(D - 1, Math.max(0, h.z + moves[k][1])),
        };
        this.updateGhost();
      }
      if (e.key === "1" || e.key === "2" || e.key === "3") {
        const i = Number(e.key) - 1;
        if (!this.tray[i]?.used) { this.selected = i; this.refreshTray(); }
      }
    }, { signal: this.abort.signal });
    this.host.bar.querySelectorAll<HTMLButtonElement>("button").forEach((b) =>
      b.addEventListener("click", () => {
        const kind = b.dataset.kind!;
        if (kind === "rotate") this.rotate("y");
        else if (kind === "tip") this.rotate("x");
        else if (kind === "newgame") this.host.restart();
        else if (kind === "next") this.host.navigate("levels", this.level + 1);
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
      // Settle animations for placed/collapsed cubes.
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          for (let z = 0; z < D; z++) {
            const m = this.grid[y][x][z];
            if (m && m.userData.targetY !== undefined) {
              m.position.y += (m.userData.targetY - m.position.y) * Math.min(1, dt * 10);
            }
          }
      // Physics burst debris.
      this.world.timestep = dt;
      this.world.step();
      this.falling = this.falling.filter((f) => {
        f.life -= dt;
        const p = f.body.translation();
        const q = f.body.rotation();
        f.mesh.position.set(p.x, p.y, p.z);
        f.mesh.quaternion.set(q.x, q.y, q.z, q.w);
        if (f.life <= 0) {
          this.scene.remove(f.mesh);
          this.world.removeRigidBody(f.body);
          return false;
        }
        return true;
      });
      // Tray pieces idle-bob.
      const t = performance.now() / 1000;
      this.tray.forEach((p, i) => {
        if (!p.used) p.group.rotation.y = Math.sin(t * 0.7 + i) * 0.25;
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

function normalize(cells: Cell[]): void {
  const minX = Math.min(...cells.map((c) => c[0]));
  const minY = Math.min(...cells.map((c) => c[1]));
  const minZ = Math.min(...cells.map((c) => c[2]));
  for (const c of cells) { c[0] -= minX; c[1] -= minY; c[2] -= minZ; }
}

/** All 24 rotations of a cell set, deduplicated. */
function orientations(cells: Cell[]): Cell[][] {
  const seen = new Set<string>();
  const out: Cell[][] = [];
  let current = cells.map((c) => [...c] as Cell);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const copy = current.map((c) => [...c] as Cell);
      normalize(copy);
      const key = copy.map((c) => c.join(",")).sort().join(";");
      if (!seen.has(key)) { seen.add(key); out.push(copy); }
      current = current.map(([x, y, z]): Cell => [x, -z, y]);
    }
    current = current.map(([x, y, z]): Cell => [z, y, -x]);
  }
  return out;
}

/** Flat yaw-only rotations for the 2D grid levels. */
function flatOrientations(cells: Cell[]): Cell[][] {
  const seen = new Set<string>();
  const out: Cell[][] = [];
  let current = cells.map((c) => [...c] as Cell);
  for (let i = 0; i < 4; i++) {
    const copy = current.map((c) => [...c] as Cell);
    normalize(copy);
    const key = copy.map((c) => c.join(",")).sort().join(";");
    if (!seen.has(key)) { seen.add(key); out.push(copy); }
    current = current.map(([x, y, z]): Cell => [z, y, -x]);
  }
  return out;
}
