import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  blastCubeDimensions,
  type BlastSnapshot,
  type GeoScene,
  type InteractionMode,
  type MaterialName,
} from '../host';
import { CameraRig } from '../core/cameraRig';
import { PinchTracker } from '../core/pinch';
import {
  createRenderPipeline,
  pointerToNdc,
  scheduleNextFrame,
  type RenderPipeline,
} from '../core/sceneSetup';
import { MATERIAL_META, SOLID_PALETTE, materialFor, solidMaterialFor } from '../systems/textures';
import { MATERIAL_PHYSICS } from '../systems/blocks';
import { addGround, addRectPlinth, plinthMaterial } from '../systems/plinth';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SFX } from '../../game/sound';
import { actionForKey, getLiveBindings } from '../../game/bindings';
import {
  collapseGridLayers,
  countBuriedHoles,
  findHighlightLayer,
  lowestIncompleteLayer,
} from './blastMath';
import {
  allOrientations,
  computeDropHeight,
  normalizeCells,
  rotateCellsAround,
  scoreBlastClear,
  shapeKeyCells,
  type TipAxis,
} from './blastEngine';

/**
 * BLAST 3D — Cube arena dimensions are orientation-aware (Chip,
 * 2026-12-28, superseding the locked 2026-12-22 8×8×6 volume; height
 * then tripled 8→24 layers — "awfull short… Towering — triple it"):
 * portrait 8×8×24 (64-cell planes), landscape 12×8×24 (96-cell planes).
 * See blastCubeDimensions() in ../host. Rotating mid-game re-centers the
 * settled grid into the new width (outer columns drop when shrinking
 * 12→8; a plane completed by the shrink blasts like any other).
 * Pyramid arena is an 8×8 stepped ziggurat: 4 tapering tiers, each
 * 3 layers tall (12 layers total, height tripled with the cube).
 */

type Cell = [number, number, number];

interface PieceBlueprint {
  name: string;
  label: string;
  cells: Cell[];
  weight: number;
}

const PIECES: PieceBlueprint[] = [
  { name: 'bar3',    label: 'Bar 3',    cells: [[0,0,0],[1,0,0],[2,0,0]], weight: 10 },
  { name: 'bar4',    label: 'Bar 4',    cells: [[0,0,0],[1,0,0],[2,0,0],[3,0,0]], weight: 8 },
  { name: 'bar5',    label: 'Bar 5',    cells: [[0,0,0],[1,0,0],[2,0,0],[3,0,0],[4,0,0]], weight: 5 },
  { name: 'square2', label: '2×2 Pad',  cells: [[0,0,0],[1,0,0],[0,0,1],[1,0,1]], weight: 10 },
  { name: 'square3', label: '3×3 Slab', cells: [[0,0,0],[1,0,0],[2,0,0],[0,0,1],[1,0,1],[2,0,1],[0,0,2],[1,0,2],[2,0,2]], weight: 6 },
  { name: 'rect23',  label: '2×3 Slab', cells: [[0,0,0],[1,0,0],[0,0,1],[1,0,1],[0,0,2],[1,0,2]], weight: 8 },
  { name: 'L3',      label: 'L-4',      cells: [[0,0,0],[0,0,1],[0,0,2],[1,0,2]], weight: 8 },
  { name: 'L2',      label: 'L-3',      cells: [[0,0,0],[0,0,1],[1,0,1]], weight: 7 },
  { name: 'T',       label: 'T-Block',  cells: [[0,0,0],[1,0,0],[2,0,0],[1,0,1]], weight: 8 },
  { name: 'S',       label: 'S-Bend',   cells: [[1,0,0],[2,0,0],[0,0,1],[1,0,1]], weight: 6 },
  { name: 'corner',  label: 'Corner',   cells: [[0,0,0],[1,0,0],[0,0,1]], weight: 7 },
  { name: 'plus',    label: 'Plus',     cells: [[1,0,0],[0,0,1],[1,0,1],[2,0,1],[1,0,2]], weight: 5 },
  { name: 'single',  label: 'Cube',     cells: [[0,0,0]], weight: 3 },
  { name: 'domino',  label: 'Domino',   cells: [[0,0,0],[1,0,0]], weight: 6 },
];

const PYRAMID_PIECES: PieceBlueprint[] = [
  { name: 'single',    label: 'Cube',      cells: [[0,0,0]], weight: 6 },
  { name: 'domino',    label: 'Domino',    cells: [[0,0,0],[1,0,0]], weight: 9 },
  { name: 'step2',     label: 'Step 3',    cells: [[0,0,0],[1,0,0],[0,1,0]], weight: 9 },
  { name: 'corner3d',  label: 'Ziggurat',  cells: [[0,0,0],[1,0,0],[0,0,1],[0,1,0]], weight: 8 },
  { name: 'corner',    label: 'Corner',    cells: [[0,0,0],[1,0,0],[0,0,1]], weight: 9 },
  { name: 'square2',   label: '2×2 Cap',   cells: [[0,0,0],[1,0,0],[0,0,1],[1,0,1]], weight: 8 },
  { name: 'bar3',      label: 'Bar 3',     cells: [[0,0,0],[1,0,0],[2,0,0]], weight: 8 },
  { name: 'L2',        label: 'L-3',       cells: [[0,0,0],[0,0,1],[1,0,1]], weight: 7 },
  { name: 'T',         label: 'T-Block',   cells: [[0,0,0],[1,0,0],[2,0,0],[1,0,1]], weight: 6 },
];

const DEFAULT_POOL: MaterialName[] = ['solid'];
const NEON = [0x00cfff, 0xff2bd6, 0xff8a00, 0x7c3aed, 0xff2b6a, 0x00ffa3];

interface TrayPiece {
  name: string;
  label: string;
  cells: Cell[];
  material: MaterialName;
  hue: number;
  group: THREE.Group;
  used: boolean;
}

interface FallingDebris {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  life: number;
  ownsMaterial?: boolean;
}

interface SettledVoxel {
  material: MaterialName;
  hue: number;
  y: number;
  targetY: number;
  key: string;
}

const _tmpMatrix = new THREE.Matrix4();
const _tmpPos = new THREE.Vector3();

export interface BlastCallbacks {
  onSnapshot: (snap: BlastSnapshot) => void;
  onPlaneBlast?: (planesCleared: number, totalScore: number) => void;
  onWin?: (score: number, planes: number) => void;
}

const _ndc = new THREE.Vector2();
const _hit = new THREE.Vector3();
const _boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class BlastScene implements GeoScene {
  private pipeline: RenderPipeline;
  private scene = new THREE.Scene();
  private rig: CameraRig;
  private world: RAPIER.World;
  private grid: (SettledVoxel | null)[][][] = [];
  private instancedGroup = new THREE.Group();
  private instancedBuckets = new Map<
    string,
    { mesh: THREE.InstancedMesh; mat: THREE.Material; ownsMat: boolean }
  >();
  private instancesDirty = false;
  private tray: TrayPiece[] = [];
  private selected = 0;
  private ghost = new THREE.Group();
  private missingMarkers = new THREE.Group();
  private missingMarkerGeo = new THREE.BoxGeometry(0.84, 0.08, 0.84);
  private missingMarkerMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  private xray = false;
  private xrayMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  private shockwaves: Array<{ mesh: THREE.Mesh; age: number; maxAge: number }> = [];
  private shockwaveGeo = new THREE.RingGeometry(0.4, 0.72, 48);
  private hover: { x: number; z: number } | null = { x: 3, z: 3 };
  private debris: FallingDebris[] = [];
  private score = 0;
  private planes = 0;
  private keystones = 0;
  private keystoneActive = false;
  private holdItem: TrayPiece | null = null;
  private canHold = true;
  private lastBonus: string | null = null;
  private lastBonusUntil = 0;
  private over = false;
  private won = false;
  private goalPlanes: number;
  private clock = new THREE.Clock();
  private interactionMode: InteractionMode = 'orbit';
  private dragMode: 'none' | 'piece' | 'orbit' = 'none';
  private pendingPlace = false;
  private selectedFromTrayDown = false;
  private lastX = 0;
  private lastY = 0;
  private pinch = new PinchTracker();
  private raycaster = new THREE.Raycaster();
  // Beveled solid blocks (Jenga feel), shared by tray/ghost/placed.
  private cubeGeo = new RoundedBoxGeometry(0.94, 0.94, 0.94, 3, 0.07);
  private abort = new AbortController();
  private resizeObserver: ResizeObserver;
  private loopId = 0;
  private loopIsTimeout = false;
  private disposed = false;
  private readonly arenaShape: 'cube' | 'pyramid';
  private readonly maxLayers: number;
  private W: number;
  private readonly D: number;
  private isLandscape: boolean;
  private frameGroup: THREE.Group | null = null;
  private floorColliderBuilt = false;

  private constructor(
    private container: HTMLElement,
    world: RAPIER.World,
    goalPlanes: number,
    private callbacks: BlastCallbacks,
    arenaShape: 'cube' | 'pyramid' = 'cube',
    isLandscape = false,
    private materialPool: MaterialName[] = DEFAULT_POOL,
    private featuredMaterial: MaterialName | null = null,
  ) {
    this.world = world;
    this.goalPlanes = Math.max(1, goalPlanes);
    this.arenaShape = arenaShape;
    this.isLandscape = isLandscape;
    const cube = blastCubeDimensions(isLandscape);
    this.maxLayers = arenaShape === 'pyramid' ? 12 : cube.layers;
    this.W = arenaShape === 'pyramid' ? 8 : cube.width;
    this.D = arenaShape === 'pyramid' ? 8 : cube.depth;
    this.hover = { x: Math.floor(this.W / 2) - 1, z: Math.floor(this.D / 2) - 1 };

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);

    this.rig = new CameraRig(w / h);
    if (arenaShape === 'pyramid') {
      this.rig.setDefaults(0.55, 0.62, 27, 4.6);
    } else if (isLandscape) {
      this.rig.setDefaults(0.46, 0.48, 38, 8);
    } else {
      this.rig.setDefaults(0.5, 0.5, 36, 8);
    }

    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.Fog(0x070b14, 58, 130);

    this.pipeline = createRenderPipeline(container, this.scene, this.rig.camera, {
      bloomStrength: 0.42,
      bloomRadius: 0.45,
      bloomThreshold: 0.82,
      exposure: 1.06,
    });

    // Balanced warm key + cool harbor fill + subtle accents
    this.scene.add(new THREE.HemisphereLight(0x94b8e6, 0x162032, 0.95));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.0);
    sun.position.set(-16, 36, 14);
    sun.castShadow = !this.pipeline.isSoftwareGl;
    sun.shadow.mapSize.set(this.pipeline.isSoftwareGl ? 1024 : 2048, this.pipeline.isSoftwareGl ? 1024 : 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 26, bottom: -8 });
    this.scene.add(sun);

    const rimWarm = new THREE.PointLight(0xffb464, 60, 60, 1.8);
    rimWarm.position.set(12, 20, 10);
    const rimCool = new THREE.PointLight(0x38bdf8, 54, 60, 1.8);
    rimCool.position.set(-12, 16, -10);
    this.scene.add(rimWarm, rimCool);

    this.buildVolumeFrame();

    // Init empty maxLayers x W x D grid
    for (let y = 0; y < this.maxLayers; y++) {
      this.grid[y] = [];
      for (let x = 0; x < this.W; x++) {
        this.grid[y][x] = new Array<SettledVoxel | null>(this.D).fill(null);
      }
    }

    this.scene.add(this.instancedGroup);
    this.scene.add(this.ghost);
    this.scene.add(this.missingMarkers);
    this.shockwaveGeo.rotateX(-Math.PI / 2);
    this.dealTray();
    this.updateGhost();
    this.emitSnapshot();

    this.bindInput();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  static async create(
    container: HTMLElement,
    goalPlanes: number,
    callbacks: BlastCallbacks,
    arenaShape: 'cube' | 'pyramid' = 'cube',
    isLandscape = false,
    materialPool: MaterialName[] = DEFAULT_POOL,
    featuredMaterial: MaterialName | null = null,
  ): Promise<BlastScene> {
    await RAPIER.init();
    return new BlastScene(
      container,
      new RAPIER.World({ x: 0, y: -14, z: 0 }),
      goalPlanes,
      callbacks,
      arenaShape,
      isLandscape,
      materialPool,
      featuredMaterial,
    );
  }

  /**
   * Orientation flip mid-game (cube only; pyramid/cylinder unchanged):
   * re-center the settled grid into the new width, rebuild the volume
   * frame, then re-run plane-clear and game-over checks at the new size
   * so neither can be stale across orientations. All loops are bounded
   * by maxLayers × W × D (≤ 24×12×8).
   */
  public setOrientation(isLandscape: boolean): void {
    if (this.arenaShape !== 'cube' || isLandscape === this.isLandscape) return;
    this.isLandscape = isLandscape;
    const nextW = blastCubeDimensions(isLandscape).width;
    if (nextW === this.W) return;
    const dx = Math.floor((nextW - this.W) / 2);
    const nextGrid: (SettledVoxel | null)[][][] = [];
    for (let y = 0; y < this.maxLayers; y++) {
      nextGrid[y] = Array.from({ length: nextW }, () =>
        new Array<SettledVoxel | null>(this.D).fill(null),
      );
      for (let x = 0; x < this.W; x++) {
        for (let z = 0; z < this.D; z++) {
          const cell = this.grid[y][x][z];
          if (!cell) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= nextW) continue; // outer column drops on 12→8 shrink
          nextGrid[y][nx][z] = cell;
        }
      }
    }
    this.grid = nextGrid;
    this.W = nextW;
    // Reposition settled voxel target heights under the new footprint.
    for (let y = 0; y < this.maxLayers; y++) {
      for (let x = 0; x < this.W; x++) {
        for (let z = 0; z < this.D; z++) {
          const cell = this.grid[y][x][z];
          if (cell) cell.targetY = y + 0.5;
        }
      }
    }
    this.instancesDirty = true;
    this.buildVolumeFrame();
    if (this.hover) {
      const piece = this.tray[this.selected];
      this.hover = this.clampHoverForPiece(
        this.hover.x + dx,
        this.hover.z,
        piece && !piece.used ? piece : undefined,
      );
    }
    // A shrink can complete a plane (96→64 capacity): blast it properly.
    const cleared = this.clearFullPlanes();
    if (cleared.count > 0) this.applyPlaneClears(cleared.count, cleared.materials);
    this.refreshTrayMeshes();
    this.checkGameOver();
    this.emitSnapshot();
  }

  private isPyramidTierCell(x: number, y: number, z: number): boolean {
    if (this.arenaShape !== 'pyramid') {
      return y >= 0 && y < this.maxLayers && x >= 0 && x < this.W && z >= 0 && z < this.D;
    }
    if (y < 0 || y >= this.maxLayers) return false;
    const inset = Math.floor(y / 3); // 4 tiers, each 3 layers tall
    return x >= inset && x < this.W - inset && z >= inset && z < this.D - inset;
  }

  private layerCapacity(y: number): number {
    if (this.arenaShape !== 'pyramid') return this.W * this.D;
    const side = Math.max(0, this.W - Math.floor(y / 3) * 2);
    return side * side;
  }

  private disposeFrameGroup(): void {
    if (!this.frameGroup) return;
    this.scene.remove(this.frameGroup);
    this.frameGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.bumpMap?.dispose();
        std.roughnessMap?.dispose();
        m.dispose();
      }
    });
    this.frameGroup = null;
  }

  private buildVolumeFrame(): void {
    // Rebuilt on orientation flips: dispose the old frame first.
    this.disposeFrameGroup();
    this.frameGroup = new THREE.Group();
    this.scene.add(this.frameGroup);

    // Solid stepped plinth + ground (Chip: Tetris meets Jenga — build a
    // tower of odd-shaped pieces on a table, not inside a wireframe cage).
    addGround(this.frameGroup, Math.max(this.W, this.D) + 9);
    addRectPlinth(this.frameGroup, this.W, this.D);

    // Tray shelf in front of the plinth so the three pieces rest on wood.
    const traySpread = this.W >= 12 ? 3.1 : 2.0;
    const shelf = new THREE.Mesh(
      new THREE.BoxGeometry(traySpread * 2 + 2.6, 0.28, 1.9),
      plinthMaterial('wood', 0xa87c50, 2),
    );
    shelf.position.set(0, 0.18, this.D / 2 + 2.6);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    this.frameGroup.add(shelf);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 1.35, 1.5),
        plinthMaterial('stone', 0x2c333d, 1),
      );
      leg.position.set(sx * (traySpread + 0.9), -0.62, this.D / 2 + 2.6);
      leg.castShadow = true;
      leg.receiveShadow = true;
      this.frameGroup.add(leg);
    }

    // Faint floor grid only — placement readability, not a cage.
    const minorVerts: number[] = [];
    const majorVerts: number[] = [];
    const halfW = this.W / 2;
    const halfD = this.D / 2;
    for (let x = 0; x <= this.W; x++) {
      const px = -halfW + x;
      const target = x === 0 || x === this.W || x === this.W / 2 ? majorVerts : minorVerts;
      target.push(px, 0.015, -halfD, px, 0.015, halfD);
    }
    for (let z = 0; z <= this.D; z++) {
      const pz = -halfD + z;
      const target = z === 0 || z === this.D || z === this.D / 2 ? majorVerts : minorVerts;
      target.push(-halfW, 0.015, pz, halfW, 0.015, pz);
    }
    const minorGeo = new THREE.BufferGeometry();
    minorGeo.setAttribute('position', new THREE.Float32BufferAttribute(minorVerts, 3));
    this.frameGroup.add(
      new THREE.LineSegments(
        minorGeo,
        new THREE.LineBasicMaterial({ color: 0x9db8d6, transparent: true, opacity: 0.14, depthWrite: false }),
      ),
    );
    const majorGeo = new THREE.BufferGeometry();
    majorGeo.setAttribute('position', new THREE.Float32BufferAttribute(majorVerts, 3));
    this.frameGroup.add(
      new THREE.LineSegments(
        majorGeo,
        new THREE.LineBasicMaterial({ color: 0xd8b36a, transparent: true, opacity: 0.22, depthWrite: false }),
      ),
    );

    // No terrace floors, bollards, or height gauges (Chip playtest:
    // "still not a fan of the 'floors' in the pyramids or the markers
    // in the middle of the air"). Every arena is just the solid base
    // plinth + faint floor guide; pieces stack freely into a tower.

    // Physics floor so blasted debris bounces cleanly (built once;
    // frame rebuilds on rotation must not stack colliders).
    if (!this.floorColliderBuilt) {
      this.floorColliderBuilt = true;
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(36, 0.5, 36).setTranslation(0, -0.5, 0),
      );
    }
  }

  private worldPos(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x - this.W / 2 + 0.5, y + 0.5, z - this.D / 2 + 0.5);
  }

  private makeMaterial(material: MaterialName, hue: number): THREE.MeshPhysicalMaterial {
    if (material === 'solid') return solidMaterialFor(hue);
    let mat = materialFor(material);
    if (material === 'energy') {
      mat = mat.clone();
      mat.emissive = new THREE.Color(hue);
    }
    return mat;
  }

  private activePool(): PieceBlueprint[] {
    return this.arenaShape === 'pyramid' ? PYRAMID_PIECES : PIECES;
  }

  private pickWeightedPiece(): PieceBlueprint {
    const pool = this.activePool();
    const total = pool.reduce((s, p) => s + p.weight, 0);
    let r = Math.random() * total;
    for (const p of pool) {
      r -= p.weight;
      if (r <= 0) return p;
    }
    return pool[0];
  }

  private disposeTrayPieceMat(piece: TrayPiece): void {
    const owned = piece.group.userData.ownedMat as THREE.Material | undefined;
    if (owned) {
      owned.dispose();
      piece.group.userData.ownedMat = undefined;
    }
  }

  private dealTray(): void {
    for (const t of this.tray) {
      this.disposeTrayPieceMat(t);
      this.scene.remove(t.group);
    }
    this.tray = [];

    for (let i = 0; i < 3; i++) {
      let spec = this.pickWeightedPiece();
      // Fair generation: ensure at least the 3rd piece fits somewhere if first two don't
      if (i === 2 && !this.tray.some((t) => this.canFitAnywhere(t.cells))) {
        const fitting = this.activePool().filter((p) => this.canFitAnywhere(p.cells));
        if (fitting.length > 0) {
          spec = fitting[Math.floor(Math.random() * fitting.length)];
        }
      }
      const cells: Cell[] = spec.cells.map((c) => [...c] as Cell);
      normalize(cells);
      // Material progression: pool is level-scoped; a newly introduced
      // material is guaranteed in the first tray so players see it.
      const material = (i === 0 && this.featuredMaterial)
        ? this.featuredMaterial
        : this.materialPool[Math.floor(Math.random() * this.materialPool.length)];
      const hue = material === 'solid'
        ? SOLID_PALETTE[Math.floor(Math.random() * SOLID_PALETTE.length)]
        : NEON[Math.floor(Math.random() * NEON.length)];
      const group = new THREE.Group();
      const piece: TrayPiece = {
        name: spec.name,
        label: spec.label,
        cells,
        material,
        hue,
        group,
        used: false,
      };
      this.buildPieceMesh(piece, 0.56);
      this.scene.add(group);
      this.tray.push(piece);
    }

    this.featuredMaterial = null;
    this.selected = 0;
    this.hover = this.centerHover(this.tray[this.selected]);
    this.refreshTrayMeshes();
    this.checkGameOver();
  }

  private buildPieceMesh(piece: TrayPiece, scale: number): void {
    this.disposeTrayPieceMat(piece);
    while (piece.group.children.length > 0) {
      piece.group.remove(piece.group.children[0]);
    }
    const mat = this.makeMaterial(piece.material, piece.hue);
    if (piece.material === 'energy') piece.group.userData.ownedMat = mat;
    const maxX = Math.max(...piece.cells.map((c) => c[0]));
    const maxY = Math.max(...piece.cells.map((c) => c[1]));
    const maxZ = Math.max(...piece.cells.map((c) => c[2]));
    for (const [cx, cy, cz] of piece.cells) {
      const m = new THREE.Mesh(this.cubeGeo, mat);
      m.position.set((cx - maxX / 2) * scale, (cy - maxY / 2) * scale, (cz - maxZ / 2) * scale);
      m.scale.setScalar(scale);
      m.castShadow = !this.pipeline.isSoftwareGl;
      piece.group.add(m);
    }
  }

  private refreshTrayMeshes(): void {
    this.tray.forEach((p, i) => {
      p.group.visible = !p.used;
      const isSel = i === this.selected && !p.used;
      const traySpread = this.W >= 12 ? 3.1 : 2.0;
      p.group.position.set((i - 1) * traySpread, isSel ? 1.15 : 0.72, this.D / 2 + 2.6);
      p.group.scale.setScalar(isSel ? 1.16 : 0.9);
    });
    const active = this.tray[this.selected];
    if (this.hover && active && !active.used) {
      this.hover = this.clampHoverForPiece(this.hover.x, this.hover.z, active);
    }
    this.updateGhost();
  }

  private isPhasePiece(): boolean {
    if (this.keystoneActive) return true;
    const p = this.tray[this.selected];
    return !!p && !p.used && p.material === 'energy';
  }

  private activeCells(): Cell[] {
    if (this.keystoneActive) return [[0, 0, 0]];
    const p = this.tray[this.selected];
    return p ? p.cells : [[0, 0, 0]];
  }

  private dropHeight(cells: Cell[], gx: number, gz: number, phaseThrough = false): number | null {
    return computeDropHeight(
      this.grid,
      this.W,
      this.D,
      this.maxLayers,
      cells,
      gx,
      gz,
      (x, y, z) => this.isPyramidTierCell(x, y, z),
      phaseThrough,
    );
  }

  private canFitAnywhere(cells: Cell[], phaseThrough = false): boolean {
    for (const orient of allOrientations(cells)) {
      for (let x = 0; x < this.W; x++) {
        for (let z = 0; z < this.D; z++) {
          if (this.dropHeight(orient, x, z, phaseThrough) !== null) return true;
        }
      }
    }
    return false;
  }

  private checkGameOver(): void {
    // Re-evaluated in both directions: expanding 8→12 on rotation can
    // un-end a game that no longer fits nowhere; shrinking can end one.
    const anyFits =
      (this.keystones > 0 && this.canFitAnywhere([[0, 0, 0]], true)) ||
      this.tray.some((p) => !p.used && this.canFitAnywhere(p.cells, p.material === 'energy'));
    const wasOver = this.over;
    this.over = !anyFits && !this.won;
    if (this.over && !wasOver) SFX.gameover();
  }

  public toggleKeystone(): void {
    if (this.over || this.won || this.keystones <= 0) return;
    this.keystoneActive = !this.keystoneActive;
    SFX.uiClick();
    this.updateGhost();
    this.emitSnapshot();
  }

  public holdCurrent(): void {
    if (this.over || this.won || !this.canHold || this.keystoneActive) return;
    const active = this.tray[this.selected];
    if (!active || active.used) return;
    SFX.hold();
    this.canHold = false;
    if (!this.holdItem) {
      this.holdItem = active;
      this.scene.remove(active.group);
      // Replace slot with a fresh piece so the player still has 3 options
      const spec = this.pickWeightedPiece();
      const cells: Cell[] = spec.cells.map((c) => [...c] as Cell);
      normalize(cells);
      const material = this.materialPool[Math.floor(Math.random() * this.materialPool.length)];
      const hue = material === 'solid'
        ? SOLID_PALETTE[Math.floor(Math.random() * SOLID_PALETTE.length)]
        : NEON[Math.floor(Math.random() * NEON.length)];
      const group = new THREE.Group();
      const fresh: TrayPiece = { name: spec.name, label: spec.label, cells, material, hue, group, used: false };
      this.buildPieceMesh(fresh, 0.56);
      this.scene.add(group);
      this.tray[this.selected] = fresh;
    } else {
      const prevHold = this.holdItem;
      this.holdItem = active;
      this.scene.remove(active.group);
      prevHold.used = false;
      this.buildPieceMesh(prevHold, 0.56);
      this.scene.add(prevHold.group);
      this.tray[this.selected] = prevHold;
    }
    this.hover = this.centerHover(this.tray[this.selected]);
    this.refreshTrayMeshes();
    this.emitSnapshot();
  }

  private updateGhost(): void {
    const oldMat = this.ghost.userData.sharedMat as THREE.Material | undefined;
    while (this.ghost.children.length > 0) {
      this.ghost.remove(this.ghost.children[0]);
    }
    if (oldMat) {
      oldMat.dispose();
      this.ghost.userData.sharedMat = undefined;
    }
    const piece = this.tray[this.selected];
    if ((!piece || piece.used) && !this.keystoneActive) return;
    if (!this.hover || this.over || this.won) return;

    const cells = this.activeCells();
    const phasing = this.isPhasePiece();
    const landY = this.dropHeight(cells, this.hover.x, this.hover.z, phasing);
    const valid = landY !== null;
    const baseY = landY ?? 0;

    // Share one material across all cells of the ghost (zero per-cell cloning churn)
    const ghostColor = !valid ? 0xf43f5e : phasing ? 0x22d3ee : 0x38bdf8;
    const ghostMat = new THREE.MeshStandardMaterial({
      color: ghostColor,
      emissive: ghostColor,
      emissiveIntensity: phasing ? 0.85 : 0.6,
      transparent: true,
      opacity: valid ? (phasing ? 0.55 : 0.44) : 0.3,
      depthWrite: false,
    });
    this.ghost.userData.sharedMat = ghostMat;

    for (const [cx, cy, cz] of cells) {
      const tx = this.hover.x + cx;
      const tz = this.hover.z + cz;
      const ty = baseY + cy;
      if (tx < 0 || tx >= this.W || tz < 0 || tz >= this.D || ty >= this.maxLayers) continue;
      const m = new THREE.Mesh(this.cubeGeo, ghostMat);
      m.position.copy(this.worldPos(tx, ty, tz));
      this.ghost.add(m);
    }
  }

  public selectTray(index: number): void {
    if (this.over || this.won) return;
    if (index < 0 || index >= this.tray.length) return;
    if (this.tray[index].used) return;
    this.selected = index;
    SFX.uiClick();
    this.refreshTrayMeshes();
    this.emitSnapshot();
  }

  public rotateYaw(dir: 1 | -1 = 1): void {
    this.rotateAxis('y', dir);
  }

  public tipPitch(dir: 1 | -1 = 1): void {
    if (this.over || this.won) return;
    const piece = this.tray[this.selected];
    if (!piece || piece.used) return;

    const { right, forward } = this.getCameraHorizontalAxes();
    const primary = rotateCellsAround(piece.cells, right, dir);
    // If tipping around the camera's right axis leaves the normalized footprint
    // unchanged (e.g., a bar or domino aligned along that axis), automatically
    // tip around the perpendicular horizontal axis so Tip always works on tap 1.
    const nextCells =
      shapeKey(primary) !== shapeKey(piece.cells)
        ? primary
        : rotateCellsAround(piece.cells, forward, dir);

    piece.cells = nextCells;
    this.buildPieceMesh(piece, 0.56);
    SFX.tip3d();
    this.refreshTrayMeshes();
    this.emitSnapshot();
  }

  public placeCurrent(): void {
    this.place();
  }

  public resetCamera(): void {
    this.rig.reset();
  }

  public toggleTopView(): boolean {
    return this.rig.toggleTopView();
  }

  public setViewPreset(preset: 'top' | 'side' | 'iso'): void {
    if (preset === 'top') {
      this.rig.targetPitch = 1.34;
      this.rig.targetYaw = 0;
      this.rig.targetDist = Math.max(24, this.W * 2.2);
    } else if (preset === 'side') {
      this.rig.targetPitch = 0.25;
      this.rig.targetDist = this.arenaShape === 'pyramid' ? 27 : 47;
    } else {
      this.rig.reset();
    }
  }

  public orbitCamera(dx: number, dy = 0): void {
    this.rig.orbit(dx, dy);
  }

  public snapCameraYaw(rad: number): void {
    this.rig.snapYaw(rad);
  }

  public stepCameraYaw(deltaRad: number): void {
    this.rig.stepYaw(deltaRad);
  }

  public getCameraYawDegrees(): number {
    return this.rig.getYawDegrees();
  }

  public setOrbitVelocity(vx: number, vy: number): void {
    this.rig.setOrbitVelocity(vx, vy);
  }

  public setInteractionMode(mode: InteractionMode): void {
    this.interactionMode = mode;
    this.dragMode = 'none';
  }

  public toggleXray(): boolean {
    this.xray = !this.xray;
    this.applyXray();
    this.emitSnapshot();
    return this.xray;
  }

  private applyXray(): void {
    this.instancesDirty = true;
  }

  /** Batch every settled voxel into per-material InstancedMeshes (≤ ~10 draw calls). */
  private syncInstances(): void {
    const baseLayer = lowestIncompleteLayer(this.grid, (x, y, z) =>
      this.isPyramidTierCell(x, y, z),
    );
    const lists = new Map<string, { mat: MaterialName; hue: number; xray: boolean; items: Array<{ x: number; y: number; z: number }> }>();
    for (let y = 0; y < this.maxLayers; y++) {
      const fade = this.xray && y > baseLayer;
      for (let x = 0; x < this.W; x++) {
        for (let z = 0; z < this.D; z++) {
          const v = this.grid[y][x][z];
          if (!v) continue;
          const bKey = fade ? '__xray__' : v.key;
          let entry = lists.get(bKey);
          if (!entry) {
            entry = { mat: v.material, hue: v.hue, xray: fade, items: [] };
            lists.set(bKey, entry);
          }
          entry.items.push({ x, y: v.y, z });
        }
      }
    }

    // Reset counts on all existing buckets
    for (const b of this.instancedBuckets.values()) {
      b.mesh.count = 0;
      b.mesh.visible = false;
    }

    // Always allocate for max landscape footprint (12×8) so rotating
    // portrait -> landscape mid-game can never overflow an InstancedMesh bucket.
    const maxCap = Math.max(256, this.maxLayers * 12 * 8);
    for (const [bKey, entry] of lists.entries()) {
      let bucket = this.instancedBuckets.get(bKey);
      if (!bucket) {
        const ownsMat = !entry.xray && entry.mat === 'energy';
        const mat = entry.xray ? this.xrayMat : this.makeMaterial(entry.mat, entry.hue);
        const mesh = new THREE.InstancedMesh(this.cubeGeo, mat, maxCap);
        mesh.castShadow = !this.pipeline.isSoftwareGl && !entry.xray;
        mesh.receiveShadow = !entry.xray;
        mesh.frustumCulled = false;
        this.instancedGroup.add(mesh);
        bucket = { mesh, mat, ownsMat };
        this.instancedBuckets.set(bKey, bucket);
      }
      const inst = bucket.mesh;
      if (entry.items.length > inst.instanceMatrix.count) continue;
      for (let i = 0; i < entry.items.length; i++) {
        const it = entry.items[i];
        _tmpMatrix.makeTranslation(
          it.x - this.W / 2 + 0.5,
          it.y,
          it.z - this.D / 2 + 0.5,
        );
        inst.setMatrixAt(i, _tmpMatrix);
      }
      inst.count = entry.items.length;
      inst.visible = entry.items.length > 0;
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    }
    this.instancesDirty = false;
  }

  private updateMissingMarkers(counts: number[], capacities: number[]): void {
    while (this.missingMarkers.children.length > 0) {
      this.missingMarkers.remove(this.missingMarkers.children[0]);
    }
    const target = findHighlightLayer(counts, capacities);
    if (!target || this.won || this.over) return;
    const y = target.index;
    for (let x = 0; x < this.W; x++) {
      for (let z = 0; z < this.D; z++) {
        if (!this.isPyramidTierCell(x, y, z)) continue;
        if (this.grid[y][x][z] !== null) continue;
        const marker = new THREE.Mesh(this.missingMarkerGeo, this.missingMarkerMat);
        const pos = this.worldPos(x, y, z);
        // Sit flush on the floor of the incomplete layer (no mid-air markers)
        marker.position.set(pos.x, y + 0.06, pos.z);
        this.missingMarkers.add(marker);
      }
    }
  }

  public nudgeHover(dx: number, dz: number): void {
    const piece = this.tray[this.selected];
    const h = this.hover ?? { x: 3, z: 3 };
    this.hover = this.clampHoverForPiece(h.x + dx, h.z + dz, piece && !piece.used ? piece : undefined);
    this.updateGhost();
  }

  public nudgeCameraRelative(screenRight: number, screenUp: number): void {
    const forward = new THREE.Vector3();
    this.rig.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-5) forward.set(0, 0, -1);
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, THREE.Object3D.DEFAULT_UP).normalize();

    const move = new THREE.Vector3()
      .addScaledVector(right, screenRight)
      .addScaledVector(forward, screenUp);
    if (move.lengthSq() < 1e-5) return;

    // Snap to dominant grid axis for crisp 1-cell steps aligned to the viewer's camera angle
    let dx = 0;
    let dz = 0;
    if (Math.abs(move.x) >= Math.abs(move.z)) {
      dx = move.x > 0 ? 1 : -1;
    } else {
      dz = move.z > 0 ? 1 : -1;
    }
    this.nudgeHover(dx, dz);
  }

  private centerHover(piece?: TrayPiece): { x: number; z: number } {
    const active = piece ?? this.tray[this.selected];
    if (!active) return { x: Math.floor(this.W / 2) - 1, z: Math.floor(this.D / 2) - 1 };
    const maxOx = Math.max(...active.cells.map((c) => c[0]));
    const maxOz = Math.max(...active.cells.map((c) => c[2]));
    return this.clampHoverForPiece(
      Math.floor((this.W - (maxOx + 1)) / 2),
      Math.floor((this.D - (maxOz + 1)) / 2),
      active,
    );
  }

  private clampHoverForPiece(x: number, z: number, piece: TrayPiece | undefined): { x: number; z: number } {
    if (!piece) {
      return {
        x: THREE.MathUtils.clamp(x, 0, this.W - 1),
        z: THREE.MathUtils.clamp(z, 0, this.D - 1),
      };
    }
    const maxOx = Math.max(...piece.cells.map((c) => c[0]));
    const maxOz = Math.max(...piece.cells.map((c) => c[2]));
    return {
      x: THREE.MathUtils.clamp(x, 0, this.W - 1 - maxOx),
      z: THREE.MathUtils.clamp(z, 0, this.D - 1 - maxOz),
    };
  }

  private updateHoverFromPointer(
    e: { clientX: number; clientY: number },
    clampToBoard: boolean,
  ): boolean {
    const el = this.pipeline.renderer.domElement;
    this.raycaster.setFromCamera(pointerToNdc(e, el, _ndc), this.rig.camera);

    let rawX: number | null = null;
    let rawZ: number | null = null;

    // Prefer the exact column of any placed block directly under the pointer
    // so angled cameras don't overshoot behind tall stacks.
    const instMeshes = this.instancedGroup.children.filter((c) => c.visible);
    if (instMeshes.length > 0) {
      const hits = this.raycaster.intersectObjects(instMeshes, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const inst = hits[0].object as THREE.InstancedMesh;
        inst.getMatrixAt(hits[0].instanceId, _tmpMatrix);
        _tmpPos.setFromMatrixPosition(_tmpMatrix);
        rawX = _tmpPos.x + this.W / 2;
        rawZ = _tmpPos.z + this.D / 2;
      }
    }

    if (rawX === null || rawZ === null) {
      if (!this.raycaster.ray.intersectPlane(_boardPlane, _hit)) return false;
      rawX = _hit.x + this.W / 2;
      rawZ = _hit.z + this.D / 2;
    }

    const inside = rawX >= -0.6 && rawX <= this.W + 0.6 && rawZ >= -0.6 && rawZ <= this.D + 0.6;
    if (!inside && !clampToBoard) return false;

    const piece = this.tray[this.selected];
    const halfW = piece && !piece.used ? Math.max(...piece.cells.map((c) => c[0])) / 2 : 0;
    const halfD = piece && !piece.used ? Math.max(...piece.cells.map((c) => c[2])) / 2 : 0;
    const centeredX = Math.floor(rawX - halfW);
    const centeredZ = Math.floor(rawZ - halfD);
    const nextHover = this.clampHoverForPiece(centeredX, centeredZ, piece && !piece.used ? piece : undefined);

    if (nextHover.x !== this.hover?.x || nextHover.z !== this.hover?.z) {
      this.hover = nextHover;
      this.updateGhost();
    }
    return inside;
  }

  private hitsBoardVolume(e: { clientX: number; clientY: number }): boolean {
    const el = this.pipeline.renderer.domElement;
    this.raycaster.setFromCamera(pointerToNdc(e, el, _ndc), this.rig.camera);

    // Hit ghost piece directly?
    if (this.ghost.children.length > 0 && this.raycaster.intersectObject(this.ghost, true).length > 0) {
      return true;
    }
    // Hit any placed block inside the volume?
    const instMeshes = this.instancedGroup.children.filter((c) => c.visible);
    if (instMeshes.length > 0 && this.raycaster.intersectObjects(instMeshes, false).length > 0) {
      return true;
    }
    // Hit the base plane?
    if (this.raycaster.ray.intersectPlane(_boardPlane, _hit)) {
      if (_hit.x >= -this.W / 2 - 0.5 && _hit.x <= this.W / 2 + 0.5 && _hit.z >= -this.D / 2 - 0.5 && _hit.z <= this.D / 2 + 0.5) {
        return true;
      }
    }
    return false;
  }

  private getCameraHorizontalAxes(): { right: TipAxis; forward: TipAxis } {
    const forwardVec = new THREE.Vector3();
    this.rig.camera.getWorldDirection(forwardVec);
    forwardVec.y = 0;
    if (forwardVec.lengthSq() < 1e-5) forwardVec.set(0, 0, -1);
    forwardVec.normalize();
    const rightVec = new THREE.Vector3()
      .crossVectors(forwardVec, THREE.Object3D.DEFAULT_UP)
      .normalize();

    const snapAxis = (v: THREE.Vector3): TipAxis => {
      if (Math.abs(v.x) >= Math.abs(v.z)) return v.x >= 0 ? 'x' : '-x';
      return v.z >= 0 ? 'z' : '-z';
    };
    const right = snapAxis(rightVec);
    const forward: TipAxis = right === 'x' || right === '-x'
      ? (forwardVec.z >= 0 ? 'z' : '-z')
      : (forwardVec.x >= 0 ? 'x' : '-x');
    return { right, forward };
  }

  private rotateAxis(axis: 'y' | 'x', dir: 1 | -1 = 1): void {
    if (this.over || this.won) return;
    const piece = this.tray[this.selected];
    if (!piece || piece.used) return;
    piece.cells = piece.cells.map(([x, y, z]): Cell => {
      if (axis === 'y') {
        return dir > 0 ? [-z, y, x] : [z, y, -x];
      }
      return dir > 0 ? [x, -z, y] : [x, z, -y];
    });
    normalize(piece.cells);
    this.buildPieceMesh(piece, 0.56);
    if (axis === 'y') SFX.rotate3d();
    else SFX.tip3d();
    this.refreshTrayMeshes();
    this.emitSnapshot();
  }

  private setBonus(text: string): void {
    this.lastBonus = text;
    this.lastBonusUntil = performance.now() + 2600;
  }

  private spawnShockwave(layerY: number, color = 0x38bdf8): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
    mesh.position.set(0, layerY + 0.5, 0);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, age: 0, maxAge: 0.65 });
  }

  private place(): void {
    if (this.over || this.won || !this.hover) return;

    if (this.keystoneActive && this.keystones > 0) {
      const landY = this.dropHeight([[0, 0, 0]], this.hover.x, this.hover.z, true);
      if (landY === null) return;
      this.keystones -= 1;
      this.keystoneActive = false;
      const targetY = landY + 0.5;
      this.grid[landY][this.hover.x][this.hover.z] = {
        material: 'energy',
        hue: 0x00ffa3,
        y: targetY + 1.8,
        targetY,
        key: `energy:${0x00ffa3}`,
      };
      this.instancesDirty = true;
      this.score += 50;
      SFX.materialImpact('energy');
      this.setBonus('KEYSTONE PLACED');
      const cleared = this.clearFullPlanes();
      if (cleared.count > 0) this.applyPlaneClears(cleared.count, cleared.materials);
      this.refreshTrayMeshes();
      this.checkGameOver();
      this.emitSnapshot();
      return;
    }

    const piece = this.tray[this.selected];
    if (!piece || piece.used) return;
    const phasing = piece.material === 'energy';
    const landY = this.dropHeight(piece.cells, this.hover.x, this.hover.z, phasing);
    if (landY === null) return;

    const key = piece.material === 'solid' || piece.material === 'energy'
      ? `${piece.material}:${piece.hue}`
      : piece.material;
    for (const [cx, cy, cz] of piece.cells) {
      const tx = this.hover.x + cx;
      const ty = landY + cy;
      const tz = this.hover.z + cz;
      const targetY = ty + 0.5;
      this.grid[ty][tx][tz] = {
        material: piece.material,
        hue: piece.hue,
        y: targetY + 3.2,
        targetY,
        key,
      };
    }
    this.instancesDirty = true;
    this.canHold = true;

    piece.used = true;
    this.score += piece.cells.length * 10;
    SFX.materialImpact(piece.material);

    const cleared = this.clearFullPlanes();
    if (cleared.count > 0) this.applyPlaneClears(cleared.count, cleared.materials);

    if (this.tray.every((p) => p.used)) {
      this.dealTray();
    } else {
      const nextOpen = this.tray.findIndex((p) => !p.used);
      if (nextOpen >= 0) this.selected = nextOpen;
      this.hover = this.centerHover(this.tray[this.selected]);
      this.refreshTrayMeshes();
      this.checkGameOver();
    }
    this.emitSnapshot();
  }

  private applyPlaneClears(cleared: number, clearedMaterials: string[] = []): void {
    this.planes += cleared;
    const bonus = scoreBlastClear(this.W * this.D, cleared, clearedMaterials);
    this.score += bonus.gained;
    this.keystones = Math.min(2, this.keystones + cleared);
    const notes: string[] = [];
    if (bonus.monolith && bonus.dominantMaterial) {
      notes.push(`MONOLITH ${MATERIAL_META[bonus.dominantMaterial as MaterialName]?.label ?? ''} 2×`.trim());
    }
    if (bonus.heavyBonus > 0) notes.push(`HEAVY +${bonus.heavyBonus}`);
    notes.push('+KEYSTONE');
    this.setBonus(notes.join(' · '));
    SFX.blastPlane(cleared);
    this.callbacks.onPlaneBlast?.(cleared, this.score);
    if (this.planes >= this.goalPlanes && !this.won) {
      this.won = true;
      this.over = false;
      SFX.stageClear();
      this.callbacks.onWin?.(this.score, this.planes);
    }
  }

  private clearFullPlanes(): { count: number; materials: string[] } {
    const fullYs: number[] = [];
    for (let y = 0; y < this.maxLayers; y++) {
      let count = 0;
      for (let x = 0; x < this.W; x++) {
        for (let z = 0; z < this.D; z++) {
          if (this.grid[y][x][z]) count++;
        }
      }
      if (count === this.layerCapacity(y)) fullYs.push(y);
    }
    if (fullYs.length === 0) return { count: 0, materials: [] };

    const materials: string[] = [];
    // Launch cleared cubes outward with Rapier physics debris + shockwave ring
    for (const y of fullYs) {
      this.spawnShockwave(y, 0x38bdf8);
      for (let x = 0; x < this.W; x++) {
        for (let z = 0; z < this.D; z++) {
          const v = this.grid[y][x][z];
          if (!v) continue;
          materials.push(v.material);
          this.grid[y][x][z] = null;
          const ownsMaterial = v.material === 'energy';
          const mat = this.makeMaterial(v.material, v.hue);
          const mesh = new THREE.Mesh(this.cubeGeo, mat);
          const pos = this.worldPos(x, y, z);
          mesh.position.set(pos.x, v.y, pos.z);
          this.scene.add(mesh);
          const body = this.world.createRigidBody(
            RAPIER.RigidBodyDesc.dynamic()
              .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z)
              .setLinvel((x - this.W / 2 + 0.5) * 2.2, 5 + Math.random() * 4, (z - this.D / 2 + 0.5) * 2.2)
              .setAngvel({
                x: Math.random() * 8 - 4,
                y: Math.random() * 8 - 4,
                z: Math.random() * 8 - 4,
              }),
          );
          const phys = MATERIAL_PHYSICS[v.material];
          this.world.createCollider(
            RAPIER.ColliderDesc.cuboid(0.45, 0.45, 0.45)
              .setDensity(phys.density).setFriction(phys.friction).setRestitution(phys.restitution),
            body,
          );
          this.debris.push({ mesh, body, life: 2.3, ownsMaterial });
        }
      }
    }

    // Collapse full layers downward for both Cube and Pyramid arenas so
    // upper Pyramid blocks drop cleanly onto the cleared layer below.
    this.grid = collapseGridLayers(this.grid, fullYs);
    for (let y = 0; y < this.maxLayers; y++) {
      for (let x = 0; x < this.W; x++) {
        for (let z = 0; z < this.D; z++) {
          const v = this.grid[y][x][z];
          if (v) v.targetY = y + 0.5;
        }
      }
    }
    this.instancesDirty = true;
    return { count: fullYs.length, materials };
  }

  private emitSnapshot(): void {
    const layerCounts: number[] = [];
    const layerCapacities: number[] = [];
    const layerLabels: string[] = [];
    let bestPct = -1;
    let bestPlaneCells = 0;
    let bestCapacity = this.W * this.D;

    for (let y = 0; y < this.maxLayers; y++) {
      let c = 0;
      for (let x = 0; x < this.W; x++) {
        for (let z = 0; z < this.D; z++) {
          if (this.grid[y][x][z]) c++;
        }
      }
      const cap = this.layerCapacity(y);
      layerCounts.push(c);
      layerCapacities.push(cap);
      layerLabels.push(`${this.arenaShape === 'pyramid' ? 'T' : 'L'}${y + 1}`);
      const pct = c / Math.max(1, cap);
      if (pct > bestPct) {
        bestPct = pct;
        bestPlaneCells = c;
        bestCapacity = cap;
      }
    }

    this.updateMissingMarkers(layerCounts, layerCapacities);
    this.applyXray();
    const highlight = findHighlightLayer(layerCounts, layerCapacities);
    const buriedHoles = countBuriedHoles(this.grid, (x, y, z) =>
      this.isPyramidTierCell(x, y, z),
    );
    const nearCompleteLayer = highlight
      ? `${layerLabels[highlight.index]} (${highlight.count}/${highlight.capacity})`
      : undefined;

    this.callbacks.onSnapshot({
      arenaShape: this.arenaShape,
      dimensionsLabel:
        this.arenaShape === 'pyramid'
          ? '8×8 base · 4 tiers × 3'
          : `${this.W}×${this.D}×${this.maxLayers}`, 
      score: this.score,
      planes: this.planes,
      goalPlanes: this.goalPlanes,
      bestPlaneCells,
      planeCapacity: bestCapacity,
      unitLabel: this.arenaShape === 'pyramid' ? 'Tiers' : 'Planes',
      layerCounts,
      layerCapacities,
      layerLabels,
      xray: this.xray,
      buriedHoles,
      nearCompleteLayer,
      keystones: this.keystones,
      keystoneActive: this.keystoneActive,
      canHold: this.canHold,
      lastBonus: performance.now() < this.lastBonusUntil ? this.lastBonus : null,
      holdItem: this.holdItem
        ? {
            name: this.holdItem.name,
            label: this.holdItem.label,
            cellCount: this.holdItem.cells.length,
            material: this.holdItem.material,
            accentHex:
              this.holdItem.material === 'energy' || this.holdItem.material === 'solid'
                ? `#${this.holdItem.hue.toString(16).padStart(6, '0')}`
                : MATERIAL_META[this.holdItem.material].swatch,
            used: false,
            footprint2d: this.holdItem.cells.map(([cx, , cz]): [number, number] => [cx, cz]),
            isTall: Math.max(...this.holdItem.cells.map((c) => c[1])) > 0,
          }
        : null,
      tray: this.tray.map((p) => {
        const seen = new Set<string>();
        const footprint2d: Array<[number, number]> = [];
        let maxY = 0;
        for (const [cx, cy, cz] of p.cells) {
          if (cy > maxY) maxY = cy;
          const k = `${cx},${cz}`;
          if (!seen.has(k)) {
            seen.add(k);
            footprint2d.push([cx, cz]);
          }
        }
        return {
          name: p.name,
          label: p.label,
          cellCount: p.cells.length,
          material: p.material,
          accentHex:
            p.material === 'energy' || p.material === 'solid'
              ? `#${p.hue.toString(16).padStart(6, '0')}`
              : MATERIAL_META[p.material].swatch,
          used: p.used,
          footprint2d,
          isTall: maxY > 0,
        };
      }),
      selected: this.selected,
      won: this.won,
      over: this.over,
    });
  }

  private bindInput(): void {
    const el = this.pipeline.renderer.domElement;
    const sig = this.abort.signal;
    let downX = 0;
    let downY = 0;
    let activePointerId: number | null = null;
    let pendingTrayIndex: number | null = null;

    el.addEventListener(
      'pointerdown',
      (e) => {
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // Safe fallback if synthetic pointer
        }
        this.pinch.down(e.pointerId, e.clientX, e.clientY);

        // Two-finger gesture immediately switches to pinch-zoom (and pan in orbit mode)
        if (this.pinch.count >= 2) {
          this.dragMode = 'none';
          this.pendingPlace = false;
          pendingTrayIndex = null;
          activePointerId = null;
          return;
        }

        activePointerId = e.pointerId;
        this.lastX = downX = e.clientX;
        this.lastY = downY = e.clientY;
        this.selectedFromTrayDown = false;
        this.pendingPlace = false;
        pendingTrayIndex = null;

        // Right or middle mouse button always orbits
        if (e.button === 2 || e.button === 1) {
          this.dragMode = 'orbit';
          return;
        }

        // Dedicated Orbit mode (default): canvas drag strictly orbits the environment.
        // Tapping a 3D tray piece still selects it on pointerup without hijacking drags.
        if (this.interactionMode === 'orbit') {
          this.raycaster.setFromCamera(pointerToNdc(e, el, _ndc), this.rig.camera);
          for (let i = 0; i < this.tray.length; i++) {
            if (this.tray[i].used) continue;
            if (this.raycaster.intersectObject(this.tray[i].group, true).length > 0) {
              pendingTrayIndex = i;
              break;
            }
          }
          this.dragMode = 'orbit';
          return;
        }

        // Dedicated Piece mode: canvas drag strictly moves the piece (never orbits).
        this.raycaster.setFromCamera(pointerToNdc(e, el, _ndc), this.rig.camera);
        for (let i = 0; i < this.tray.length; i++) {
          if (this.tray[i].used) continue;
          if (this.raycaster.intersectObject(this.tray[i].group, true).length > 0) {
            this.selectTray(i);
            this.selectedFromTrayDown = true;
            this.dragMode = 'piece';
            return;
          }
        }

        this.dragMode = 'piece';
        this.pendingPlace = this.hitsBoardVolume(e);
        this.updateHoverFromPointer(e, true);
      },
      { signal: sig },
    );

    el.addEventListener(
      'pointermove',
      (e) => {
        const pinchDelta = this.pinch.move(e.pointerId, e.clientX, e.clientY);
        if (pinchDelta) {
          if (pinchDelta.zoomFactor !== 1) {
            this.rig.zoomImmediate(pinchDelta.zoomFactor);
          }
          if (
            this.interactionMode === 'orbit' &&
            (Math.abs(pinchDelta.dx) > 0.2 || Math.abs(pinchDelta.dy) > 0.2)
          ) {
            this.rig.orbit(pinchDelta.dx * 0.65, pinchDelta.dy * 0.65);
          }
          return;
        }

        if (this.dragMode === 'orbit' && e.pointerId === activePointerId) {
          this.rig.orbit(e.clientX - this.lastX, e.clientY - this.lastY);
        } else if (this.dragMode === 'piece' && e.pointerId === activePointerId) {
          this.updateHoverFromPointer(e, true);
        } else if (
          this.interactionMode === 'piece' &&
          e.pointerType === 'mouse' &&
          e.buttons === 0
        ) {
          this.updateHoverFromPointer(e, false);
        }
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      },
      { signal: sig },
    );

    const endPointer = (e: PointerEvent) => {
      this.pinch.up(e.pointerId);
      if (e.pointerId === activePointerId) {
        const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
        const dragged = dist > 10;
        if (pendingTrayIndex !== null && !dragged) {
          this.selectTray(pendingTrayIndex);
        } else if (this.pendingPlace && !dragged && !this.selectedFromTrayDown) {
          this.place();
        }
        this.pendingPlace = false;
        this.selectedFromTrayDown = false;
        pendingTrayIndex = null;
        this.dragMode = 'none';
        activePointerId = null;
      }
      if (this.pinch.count === 0) {
        this.dragMode = 'none';
        this.pendingPlace = false;
        pendingTrayIndex = null;
      }
    };

    el.addEventListener('pointerup', endPointer, { signal: sig });
    el.addEventListener('pointercancel', endPointer, { signal: sig });

    el.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: sig });
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.rig.zoom(e.deltaY > 0 ? 1.1 : 0.9);
      },
      { passive: false, signal: sig },
    );

    window.addEventListener(
      'keydown',
      (e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        const action = actionForKey(getLiveBindings(), 'geo', e.key);
        if (action === 'geo.rotateYaw') this.rotateYaw();
        else if (action === 'geo.tip') this.tipPitch();
        else if (action === 'geo.orbitLeft') this.rig.orbit(-55, 0);
        else if (action === 'geo.orbitRight') this.rig.orbit(55, 0);
        else if (action === 'geo.place') {
          e.preventDefault();
          this.place();
        } else if (action === 'geo.cycleTray') {
          e.preventDefault();
          const open = this.tray.map((p, i) => (p.used ? -1 : i)).filter((i) => i >= 0);
          if (open.length > 0) {
            this.selectTray(open[(open.indexOf(this.selected) + 1) % open.length]);
          }
        } else if (action === 'geo.tray1') this.selectTray(0);
        else if (action === 'geo.tray2') this.selectTray(1);
        else if (action === 'geo.tray3') this.selectTray(2);
        else if (e.key.toLowerCase() === 'c') this.holdCurrent();
        else if (e.key.toLowerCase() === 'k') this.toggleKeystone();
        else {
          const moves: Record<string, [number, number]> = {
            'geo.left': [-1, 0],
            'geo.right': [1, 0],
            'geo.forward': [0, 1],
            'geo.back': [0, -1],
          };
          if (action && moves[action]) {
            e.preventDefault();
            this.nudgeCameraRelative(moves[action][0], moves[action][1]);
          }
        }
      },
      { signal: sig },
    );
  }

  private handleResize(): void {
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.rig.resize(w / h);
    this.pipeline.resize(w, h);
  }

  run(): void {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 1 / 30);
      this.rig.step(dt);

      // Smoothly settle placed/collapsed voxels inside the InstancedMesh batches
      let anyMoved = false;
      for (let y = 0; y < this.maxLayers; y++) {
        for (let x = 0; x < this.W; x++) {
          for (let z = 0; z < this.D; z++) {
            const v = this.grid[y][x][z];
            if (v && Math.abs(v.y - v.targetY) > 0.002) {
              v.y = THREE.MathUtils.damp(v.y, v.targetY, 12, dt);
              anyMoved = true;
            }
          }
        }
      }
      if (anyMoved || this.instancesDirty) {
        this.syncInstances();
      }

      // Physics debris burst
      if (this.debris.length > 0) {
        this.world.timestep = dt;
        this.world.step();
        this.debris = this.debris.filter((f) => {
          f.life -= dt;
          const p = f.body.translation();
          const q = f.body.rotation();
          f.mesh.position.set(p.x, p.y, p.z);
          f.mesh.quaternion.set(q.x, q.y, q.z, q.w);
          if (f.life <= 0) {
            this.scene.remove(f.mesh);
            if (f.ownsMaterial) (f.mesh.material as THREE.Material).dispose();
            this.world.removeRigidBody(f.body);
            return false;
          }
          return true;
        });
      }

      // Gentle idle sway on unused tray pieces
      const t = performance.now() / 1000;
      this.tray.forEach((p, i) => {
        if (!p.used) p.group.rotation.y = Math.sin(t * 0.8 + i * 1.4) * 0.24;
      });
      if (this.missingMarkers.children.length > 0) {
        this.missingMarkerMat.opacity = 0.28 + 0.28 * (0.5 + 0.5 * Math.sin(t * 4.2));
      }
      if (this.shockwaves.length > 0) {
        this.shockwaves = this.shockwaves.filter((sw) => {
          sw.age += dt;
          const p = sw.age / sw.maxAge;
          if (p >= 1) {
            this.scene.remove(sw.mesh);
            (sw.mesh.material as THREE.Material).dispose();
            return false;
          }
          const scale = 1 + p * Math.max(this.W, this.D) * 1.15;
          sw.mesh.scale.set(scale, scale, scale);
          (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
          return true;
        });
      }

      this.pipeline.render(this.scene, this.rig.camera);
      scheduleNextFrame(
        this.pipeline.renderer,
        this.pipeline.isSoftwareGl,
        tick,
        (id, isTimeout) => {
          this.loopId = id;
          this.loopIsTimeout = isTimeout;
        },
      );
    };
    tick();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.loopIsTimeout) clearTimeout(this.loopId);
    else cancelAnimationFrame(this.loopId);
    this.abort.abort();
    this.resizeObserver.disconnect();
    this.disposeFrameGroup();
    for (const t of this.tray) this.disposeTrayPieceMat(t);
    if (this.holdItem) this.disposeTrayPieceMat(this.holdItem);
    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      (sw.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves = [];
    this.shockwaveGeo.dispose();
    this.cubeGeo.dispose();
    this.missingMarkerGeo.dispose();
    this.missingMarkerMat.dispose();
    this.xrayMat.dispose();
    (this.ghost.userData.sharedMat as THREE.Material | undefined)?.dispose();
    for (const b of this.instancedBuckets.values()) {
      b.mesh.dispose();
      if (b.ownsMat) b.mat.dispose();
    }
    this.instancedBuckets.clear();
    for (const f of this.debris) {
      if (f.ownsMaterial) (f.mesh.material as THREE.Material).dispose();
    }
    this.pipeline.dispose();
    this.world.free();
  }
}

const normalize = normalizeCells;
const shapeKey = shapeKeyCells;
