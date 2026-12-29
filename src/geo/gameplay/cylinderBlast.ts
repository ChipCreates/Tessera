import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { BlastSnapshot, GeoScene, InteractionMode, MaterialName } from '../host';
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
import { addGround, addRoundPlinth, plinthMaterial } from '../systems/plinth';
import { SFX } from '../../game/sound';
import { actionForKey, getLiveBindings } from '../../game/bindings';
import { countBuriedHoles, findHighlightLayer, lowestIncompleteLayer } from './blastMath';
import {
  allPolarOrientations,
  computePolarDropHeight,
  modSector as modSectorBase,
  normalizePolar,
  polarKey,
  rotatePolarYaw,
  sectorFromWorldXZ,
  tipPolar,
  type PolarCell,
} from './cylinderMath';

/**
 * CYLINDER BLAST 3D — Concentric radial ring arena with curved beveled
 * wedge & arc segments. Fill any 12-sector ring on a layer to blast it
 * outward with Rapier physics debris and drop upper wedges into place.
 */

const RINGS = 3;
const SECTORS = 12;
const H = 12; // height tripled 4→12 (Chip: "Towering — triple it")
const SECTOR_ANGLE = (Math.PI * 2) / SECTORS;
const LAYER_H = 0.96;

const RING_RADII: Array<[number, number]> = [
  [2.15, 3.35],
  [3.42, 4.62],
  [4.69, 5.89],
];

interface ArcBlueprint {
  name: string;
  label: string;
  cells: PolarCell[];
  weight: number;
}

const ARC_PIECES: ArcBlueprint[] = [
  { name: 'wedge1', label: 'Wedge', cells: [[0, 0, 0]], weight: 6 },
  { name: 'arc2', label: 'Arc 2', cells: [[0, 0, 0], [0, 0, 1]], weight: 10 },
  { name: 'arc3', label: 'Arc 3', cells: [[0, 0, 0], [0, 0, 1], [0, 0, 2]], weight: 9 },
  { name: 'arc4', label: 'Quarter', cells: [[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 0, 3]], weight: 6 },
  { name: 'radial2', label: 'Radial 2', cells: [[0, 0, 0], [1, 0, 0]], weight: 9 },
  { name: 'radial3', label: 'Spoke 3', cells: [[0, 0, 0], [1, 0, 0], [2, 0, 0]], weight: 6 },
  { name: 'cornerArc', label: 'Hook Arc', cells: [[0, 0, 0], [0, 0, 1], [1, 0, 0]], weight: 8 },
  { name: 'tArc', label: 'T-Arc', cells: [[0, 0, 0], [0, 0, 1], [0, 0, 2], [1, 0, 1]], weight: 7 },
  { name: 'stepArc', label: 'S-Arc', cells: [[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 2]], weight: 6 },
  { name: 'pillarArc', label: 'Pillar', cells: [[0, 0, 0], [0, 1, 0]], weight: 5 },
];

const DEFAULT_POOL: MaterialName[] = ['solid'];
const NEON = [0x00cfff, 0xff2bd6, 0xff8a00, 0x7c3aed, 0xff2b6a, 0x00ffa3];

interface TrayPiece {
  name: string;
  label: string;
  cells: PolarCell[];
  material: MaterialName;
  hue: number;
  used: boolean;
}

interface FallingDebris {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  life: number;
  ownsMaterial?: boolean;
}

export interface CylinderBlastCallbacks {
  onSnapshot: (snap: BlastSnapshot) => void;
  onPlaneBlast?: (planesCleared: number, totalScore: number) => void;
  onWin?: (score: number, planes: number) => void;
}

const _ndc = new THREE.Vector2();
const _hit = new THREE.Vector3();
const _boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function createArcWedgeGeometry(rIn: number, rOut: number): THREE.ExtrudeGeometry {
  const gap = 0.032;
  const half = SECTOR_ANGLE / 2 - gap;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOut - 0.04, -half, half, false);
  shape.absarc(0, 0, rIn + 0.04, half, -half, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: LAYER_H - 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2,
    curveSegments: 10,
  });
  // Lay arc flat on XZ plane and center vertically in [0, LAYER_H]
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(0, -bb.min.y + 0.03, 0);
  geo.computeVertexNormals();
  return geo;
}

function modSector(s: number): number {
  return modSectorBase(s, SECTORS);
}

export class CylinderBlastScene implements GeoScene {
  private pipeline: RenderPipeline;
  private scene = new THREE.Scene();
  private rig: CameraRig;
  private world: RAPIER.World;
  private grid: (THREE.Mesh | null)[][][] = []; // [y][r][s]
  private arenaGroup: THREE.Group | null = null;
  private wedgeGeos: THREE.ExtrudeGeometry[] = [];
  private tray: TrayPiece[] = [];
  private selected = 0;
  private ghost = new THREE.Group();
  private missingMarkers = new THREE.Group();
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
  private hover: { r: number; s: number } = { r: 1, s: 0 };
  private debris: FallingDebris[] = [];
  private score = 0;
  private ringsCleared = 0;
  private over = false;
  private won = false;
  private goalRings: number;
  private clock = new THREE.Clock();
  private interactionMode: InteractionMode = 'orbit';
  private dragMode: 'none' | 'piece' | 'orbit' = 'none';
  private pendingPlace = false;
  private lastX = 0;
  private lastY = 0;
  private pinch = new PinchTracker();
  private raycaster = new THREE.Raycaster();
  private abort = new AbortController();
  private resizeObserver: ResizeObserver;
  private loopId = 0;
  private loopIsTimeout = false;
  private disposed = false;

  private constructor(
    private container: HTMLElement,
    world: RAPIER.World,
    goalRings: number,
    private callbacks: CylinderBlastCallbacks,
    private materialPool: MaterialName[] = DEFAULT_POOL,
    private featuredMaterial: MaterialName | null = null,
  ) {
    this.world = world;
    this.goalRings = Math.max(1, goalRings);

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);

    this.rig = new CameraRig(w / h);
    this.rig.setDefaults(0.35, 0.66, 28, 4.4);

    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.Fog(0x070b14, 52, 120);

    this.pipeline = createRenderPipeline(container, this.scene, this.rig.camera, {
      bloomStrength: 0.44,
      bloomRadius: 0.45,
      bloomThreshold: 0.8,
      exposure: 1.06,
    });

    this.scene.add(new THREE.HemisphereLight(0x94b8e6, 0x162032, 0.95));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.0);
    sun.position.set(-14, 32, 12);
    sun.castShadow = !this.pipeline.isSoftwareGl;
    sun.shadow.mapSize.set(this.pipeline.isSoftwareGl ? 1024 : 2048, this.pipeline.isSoftwareGl ? 1024 : 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 16, bottom: -6 });
    this.scene.add(sun);

    const rimWarm = new THREE.PointLight(0xffb464, 54, 54, 1.8);
    rimWarm.position.set(11, 17, 9);
    const rimCool = new THREE.PointLight(0x38bdf8, 50, 54, 1.8);
    rimCool.position.set(-11, 14, -9);
    this.scene.add(rimWarm, rimCool);

    this.wedgeGeos = RING_RADII.map(([rIn, rOut]) => createArcWedgeGeometry(rIn, rOut));

    this.buildArenaFrame();

    for (let y = 0; y < H; y++) {
      this.grid[y] = [];
      for (let r = 0; r < RINGS; r++) {
        this.grid[y][r] = new Array<THREE.Mesh | null>(SECTORS).fill(null);
      }
    }

    this.scene.add(this.ghost);
    this.scene.add(this.missingMarkers);
    this.dealTray();
    this.updateGhost();
    this.emitSnapshot();

    this.bindInput();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  static async create(
    container: HTMLElement,
    goalRings: number,
    callbacks: CylinderBlastCallbacks,
    materialPool: MaterialName[] = DEFAULT_POOL,
    featuredMaterial: MaterialName | null = null,
  ): Promise<CylinderBlastScene> {
    await RAPIER.init();
    return new CylinderBlastScene(
      container,
      new RAPIER.World({ x: 0, y: -14, z: 0 }),
      goalRings,
      callbacks,
      materialPool,
      featuredMaterial,
    );
  }

  private buildArenaFrame(): void {
    // Solid circular plinth + ground (Chip: Tetris meets Jenga — curved
    // wedge pieces stacking into a tower on a table, no wireframe cage,
    // no top rings, no guide struts).
    const group = new THREE.Group();
    this.arenaGroup = group;
    this.scene.add(group);
    const outerMax = RING_RADII[RINGS - 1][1];
    addGround(group, outerMax + 9);
    addRoundPlinth(group, outerMax);

    // Solid central hub the inner ring wraps around.
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(1.72, 1.95, 0.62, 36),
      plinthMaterial('stone', 0x39424e, 2),
    );
    core.position.y = 0.05;
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);
    const coreCap = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.6, 0.22, 36),
      plinthMaterial('wood', 0x96754e, 2),
    );
    coreCap.position.y = 0.42;
    coreCap.castShadow = true;
    coreCap.receiveShadow = true;
    group.add(coreCap);

    // Faint ring + radial floor guides only, for placement readability.
    const ringBoundaries = [
      RING_RADII[0][0],
      RING_RADII[0][1] + 0.035,
      RING_RADII[1][1] + 0.035,
      RING_RADII[2][1],
    ];
    ringBoundaries.forEach((radius, idx) => {
      const floorRing = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.018, 8, 72),
        new THREE.MeshBasicMaterial({
          color: idx === 0 || idx === 3 ? 0xd8b36a : 0x9db8d6,
          transparent: true,
          opacity: idx === 0 || idx === 3 ? 0.28 : 0.16,
          depthWrite: false,
        }),
      );
      floorRing.rotation.x = Math.PI / 2;
      floorRing.position.y = 0.015;
      group.add(floorRing);
    });

    const rMin = RING_RADII[0][0];
    const rMax = RING_RADII[RINGS - 1][1];
    const linePts: THREE.Vector3[] = [];
    for (let sIdx = 0; sIdx < SECTORS; sIdx++) {
      const ang = (sIdx - 0.5) * SECTOR_ANGLE;
      const c = Math.cos(ang);
      const sn = Math.sin(ang);
      linePts.push(new THREE.Vector3(c * rMin, 0.02, sn * rMin));
      linePts.push(new THREE.Vector3(c * rMax, 0.02, sn * rMax));
    }
    const radialLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(linePts),
      new THREE.LineBasicMaterial({
        color: 0x9db8d6,
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
      }),
    );
    group.add(radialLines);

    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(32, 0.5, 32).setTranslation(0, -0.5, 0),
    );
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

  private pickWeightedPiece(): ArcBlueprint {
    const total = ARC_PIECES.reduce((s, p) => s + p.weight, 0);
    let r = Math.random() * total;
    for (const p of ARC_PIECES) {
      r -= p.weight;
      if (r <= 0) return p;
    }
    return ARC_PIECES[0];
  }

  private dealTray(): void {
    this.tray = [];
    for (let i = 0; i < 3; i++) {
      let spec = this.pickWeightedPiece();
      if (i === 2 && !this.tray.some((t) => this.canFitAnywhere(t.cells))) {
        const fitting = ARC_PIECES.filter((p) => this.canFitAnywhere(p.cells));
        if (fitting.length > 0) spec = fitting[Math.floor(Math.random() * fitting.length)];
      }
      const cells: PolarCell[] = spec.cells.map((c) => [...c] as PolarCell);
      normalizePolar(cells);
      this.tray.push({
        name: spec.name,
        label: spec.label,
        cells,
        material: (i === 0 && this.featuredMaterial)
          ? this.featuredMaterial
          : this.materialPool[Math.floor(Math.random() * this.materialPool.length)],
        hue: SOLID_PALETTE[Math.floor(Math.random() * SOLID_PALETTE.length)],
        used: false,
      });
    }
    for (const t of this.tray) {
      if (t.material === 'energy') t.hue = NEON[Math.floor(Math.random() * NEON.length)];
    }
    this.featuredMaterial = null;
    this.selected = 0;
    this.centerHover();
    this.updateGhost();
    this.checkGameOver();
  }

  private centerHover(): void {
    const active = this.tray[this.selected];
    const maxDr = active ? Math.max(...active.cells.map((c) => c[0])) : 0;
    const maxDs = active ? Math.max(...active.cells.map((c) => c[2])) : 0;
    const targetR = Math.max(0, Math.min(RINGS - 1 - maxDr, Math.floor((RINGS - (maxDr + 1)) / 2)));

    // Place the new curved piece right in front of the camera so it's immediately visible
    const camAngle = Math.atan2(this.rig.camera.position.z, this.rig.camera.position.x);
    const frontSector = modSector(Math.round(camAngle / SECTOR_ANGLE) - Math.floor(maxDs / 2));
    this.hover = { r: targetR, s: frontSector };
  }

  private clampHover(): void {
    const active = this.tray[this.selected];
    if (!active) return;
    const maxDr = Math.max(...active.cells.map((c) => c[0]));
    this.hover.r = THREE.MathUtils.clamp(this.hover.r, 0, Math.max(0, RINGS - 1 - maxDr));
    this.hover.s = modSector(this.hover.s);
  }

  private dropHeight(cells: PolarCell[], baseR: number, baseS: number): number | null {
    return computePolarDropHeight(this.grid, RINGS, SECTORS, H, cells, baseR, baseS);
  }

  private canFitAnywhere(cells: PolarCell[]): boolean {
    for (const orient of allPolarOrientations(cells, RINGS, H)) {
      const maxDr = Math.max(...orient.map((c) => c[0]));
      if (maxDr >= RINGS) continue;
      for (let r = 0; r <= RINGS - 1 - maxDr; r++) {
        for (let s = 0; s < SECTORS; s++) {
          if (this.dropHeight(orient, r, s) !== null) return true;
        }
      }
    }
    return false;
  }

  private checkGameOver(): void {
    const anyFits = this.tray.some((p) => !p.used && this.canFitAnywhere(p.cells));
    if (!anyFits && !this.won) {
      this.over = true;
      SFX.gameover();
    }
  }

  private positionWedgeMesh(mesh: THREE.Mesh, r: number, y: number, s: number): void {
    mesh.position.set(0, y, 0);
    mesh.rotation.y = -s * SECTOR_ANGLE;
    void r;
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
    if (!piece || piece.used || this.over || this.won) return;

    const landY = this.dropHeight(piece.cells, this.hover.r, this.hover.s);
    const valid = landY !== null;
    const baseY = landY ?? 0;

    // Share one ghost material across all cells of the piece
    const ghostMat = new THREE.MeshStandardMaterial({
      color: valid ? 0x38bdf8 : 0xf43f5e,
      emissive: valid ? 0x38bdf8 : 0xf43f5e,
      emissiveIntensity: 0.52,
      transparent: true,
      opacity: valid ? 0.42 : 0.28,
      depthWrite: false,
    });
    this.ghost.userData.sharedMat = ghostMat;

    for (const [dr, dy, ds] of piece.cells) {
      const rr = this.hover.r + dr;
      const ss = modSector(this.hover.s + ds);
      const ty = baseY + dy;
      if (rr < 0 || rr >= RINGS || ty >= H) continue;
      const m = new THREE.Mesh(this.wedgeGeos[rr], ghostMat);
      this.positionWedgeMesh(m, rr, ty * LAYER_H, ss);
      this.ghost.add(m);
    }
  }

  public selectTray(index: number): void {
    if (this.over || this.won || index < 0 || index >= this.tray.length) return;
    if (this.tray[index].used) return;
    this.selected = index;
    SFX.uiClick();
    this.clampHover();
    this.updateGhost();
    this.emitSnapshot();
  }

  public rotateYaw(dir: 1 | -1 = 1): void {
    if (this.over || this.won) return;
    const piece = this.tray[this.selected];
    if (!piece || piece.used) return;
    piece.cells = rotatePolarYaw(piece.cells, dir, RINGS);
    SFX.rotate3d();
    this.clampHover();
    this.updateGhost();
    this.emitSnapshot();
  }

  public tipPitch(dir: 1 | -1 = 1): void {
    if (this.over || this.won) return;
    const piece = this.tray[this.selected];
    if (!piece || piece.used) return;

    const a = tipPolar(piece.cells, 'r', dir);
    const b = tipPolar(piece.cells, 's', dir);
    const curKey = polarKey(piece.cells);
    const valid = (cells: PolarCell[]) =>
      Math.max(...cells.map((c) => c[0])) < RINGS &&
      Math.max(...cells.map((c) => c[1])) < H &&
      polarKey(cells) !== curKey;

    if (valid(a)) piece.cells = a;
    else if (valid(b)) piece.cells = b;
    SFX.tip3d();
    this.clampHover();
    this.updateGhost();
    this.emitSnapshot();
  }

  public nudgeCameraRelative(screenRight: number, screenUp: number): void {
    if (screenRight !== 0) {
      this.hover.s = modSector(this.hover.s + (screenRight > 0 ? -1 : 1));
    }
    if (screenUp !== 0) {
      // Up moves inward toward the core (or outward if holding down)
      this.hover.r += screenUp > 0 ? -1 : 1;
      this.clampHover();
    }
    this.updateGhost();
  }

  public placeCurrent(): void {
    if (this.over || this.won) return;
    const piece = this.tray[this.selected];
    if (!piece || piece.used) return;
    const landY = this.dropHeight(piece.cells, this.hover.r, this.hover.s);
    if (landY === null) return;

    const mat = this.makeMaterial(piece.material, piece.hue);
    const ownsMat = piece.material === 'energy';
    let firstCell = true;
    for (const [dr, dy, ds] of piece.cells) {
      const rr = this.hover.r + dr;
      const ss = modSector(this.hover.s + ds);
      const ty = landY + dy;
      const mesh = new THREE.Mesh(this.wedgeGeos[rr], mat);
      this.positionWedgeMesh(mesh, rr, ty * LAYER_H + 3.0, ss);
      mesh.userData.targetY = ty * LAYER_H;
      mesh.userData.material = piece.material;
      mesh.userData.baseMat = mat;
      mesh.userData.ownsMaterial = ownsMat && firstCell;
      firstCell = false;
      mesh.castShadow = !this.pipeline.isSoftwareGl;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.grid[ty][rr][ss] = mesh;
    }

    piece.used = true;
    this.score += piece.cells.length * 15;
    SFX.materialImpact(piece.material);

    const cleared = this.clearFullRings();
    if (cleared > 0) {
      this.ringsCleared += cleared;
      this.score += cleared * 480 * cleared;
      SFX.blastPlane(cleared);
      this.callbacks.onPlaneBlast?.(cleared, this.score);
      if (this.ringsCleared >= this.goalRings && !this.won) {
        this.won = true;
        SFX.stageClear();
        this.callbacks.onWin?.(this.score, this.ringsCleared);
      }
    }

    if (this.tray.every((p) => p.used)) {
      this.dealTray();
    } else {
      const nextOpen = this.tray.findIndex((p) => !p.used);
      if (nextOpen >= 0) this.selected = nextOpen;
      this.centerHover();
      this.updateGhost();
      this.checkGameOver();
    }
    this.emitSnapshot();
  }

  private clearFullRings(): number {
    const clearedPairs: Array<{ y: number; r: number }> = [];
    for (let y = 0; y < H; y++) {
      for (let r = 0; r < RINGS; r++) {
        if (this.grid[y][r].every((m) => m !== null)) {
          clearedPairs.push({ y, r });
        }
      }
    }
    if (clearedPairs.length === 0) return 0;

    for (const { y, r } of clearedPairs) {
      const midR = (RING_RADII[r][0] + RING_RADII[r][1]) * 0.5;
      for (let s = 0; s < SECTORS; s++) {
        const mesh = this.grid[y][r][s]!;
        this.grid[y][r][s] = null;
        // Restore solid material if X-Ray was active so debris never flies out as translucent grey
        if (mesh.userData.baseMat) {
          mesh.material = mesh.userData.baseMat as THREE.Material;
        }
        const ang = s * SECTOR_ANGLE;
        const vx = Math.cos(ang) * 7.5;
        const vz = Math.sin(ang) * 7.5;
        const body = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(0, mesh.position.y, 0)
            .setRotation(mesh.quaternion)
            .setLinvel(vx, 4.5 + Math.random() * 3.5, vz)
            .setAngvel({
              x: Math.random() * 6 - 3,
              y: Math.random() * 6 - 3,
              z: Math.random() * 6 - 3,
            }),
        );
        const phys = MATERIAL_PHYSICS[(mesh.userData.material as MaterialName) ?? 'solid'];
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.45, 0.35, 0.45)
            .setDensity(phys.density).setFriction(phys.friction).setRestitution(phys.restitution)
            .setTranslation(
            Math.cos(ang) * midR,
            0.35,
            Math.sin(ang) * midR,
          ),
          body,
        );
        this.debris.push({ mesh, body, life: 2.2, ownsMaterial: !!mesh.userData.ownsMaterial });
      }
    }

    // Collapse each ring's vertical stack independently
    for (let r = 0; r < RINGS; r++) {
      const clearedYs = clearedPairs.filter((p) => p.r === r).map((p) => p.y);
      if (clearedYs.length === 0) continue;
      for (let s = 0; s < SECTORS; s++) {
        const col: (THREE.Mesh | null)[] = [];
        for (let y = 0; y < H; y++) {
          if (!clearedYs.includes(y)) col.push(this.grid[y][r][s]);
        }
        while (col.length < H) col.push(null);
        for (let y = 0; y < H; y++) {
          this.grid[y][r][s] = col[y];
          if (col[y]) col[y]!.userData.targetY = y * LAYER_H;
        }
      }
    }

    return clearedPairs.length;
  }

  public resetCamera(): void {
    this.rig.reset();
  }

  public toggleTopView(): boolean {
    return this.rig.toggleTopView();
  }

  public setViewPreset(preset: 'top' | 'side' | 'iso'): void {
    if (preset === 'top') {
      this.rig.targetPitch = 1.36;
      this.rig.targetYaw = 0;
      this.rig.targetDist = 27;
    } else if (preset === 'side') {
      this.rig.targetPitch = 0.24;
      this.rig.targetDist = 28;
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
    const baseLayer = lowestIncompleteLayer(this.grid);
    for (let y = 0; y < H; y++) {
      const fade = this.xray && y > baseLayer;
      for (let r = 0; r < RINGS; r++) {
        for (let s = 0; s < SECTORS; s++) {
          const m = this.grid[y][r][s];
          if (!m) continue;
          if (!m.userData.baseMat) m.userData.baseMat = m.material;
          m.material = fade ? this.xrayMat : (m.userData.baseMat as THREE.Material);
        }
      }
    }
  }

  private updateMissingMarkers(): { nearCompleteLayer?: string } {
    while (this.missingMarkers.children.length > 0) {
      this.missingMarkers.remove(this.missingMarkers.children[0]);
    }
    if (this.won || this.over) return {};
    const counts: number[] = [];
    const caps: number[] = [];
    const meta: Array<{ y: number; r: number }> = [];
    for (let y = 0; y < H; y++) {
      for (let r = 0; r < RINGS; r++) {
        counts.push(this.grid[y][r].filter(Boolean).length);
        caps.push(SECTORS);
        meta.push({ y, r });
      }
    }
    const target = findHighlightLayer(counts, caps);
    if (!target) return {};
    const { y, r } = meta[target.index];
    for (let s = 0; s < SECTORS; s++) {
      if (this.grid[y][r][s] !== null) continue;
      const m = new THREE.Mesh(this.wedgeGeos[r], this.missingMarkerMat);
      m.position.y = y * LAYER_H + 0.02;
      m.scale.set(1, 0.12, 1);
      m.rotation.y = -s * SECTOR_ANGLE;
      this.missingMarkers.add(m);
    }
    return { nearCompleteLayer: `L${y + 1}·R${r + 1} (${target.count}/${SECTORS})` };
  }

  private emitSnapshot(): void {
    const ringCounts: number[] = [];
    const ringLabels: string[] = [];
    let bestRingCells = 0;
    for (let r = 0; r < RINGS; r++) {
      let bestForRing = 0;
      for (let y = 0; y < H; y++) {
        const c = this.grid[y][r].filter(Boolean).length;
        if (c > bestForRing) bestForRing = c;
      }
      ringCounts.push(bestForRing);
      ringLabels.push(`R${r + 1}`);
      if (bestForRing > bestRingCells) bestRingCells = bestForRing;
    }

    const { nearCompleteLayer } = this.updateMissingMarkers();
    this.applyXray();
    const buriedHoles = countBuriedHoles(this.grid);

    this.callbacks.onSnapshot({
      arenaShape: 'cylinder',
      dimensionsLabel: `${RINGS} rings × ${SECTORS} sectors × ${H} high`,
      score: this.score,
      planes: this.ringsCleared,
      goalPlanes: this.goalRings,
      bestPlaneCells: bestRingCells,
      planeCapacity: SECTORS,
      unitLabel: 'Rings',
      layerCounts: ringCounts,
      layerCapacities: new Array(RINGS).fill(SECTORS),
      layerLabels: ringLabels,
      xray: this.xray,
      buriedHoles,
      nearCompleteLayer,
      tray: this.tray.map((p) => {
        const seen = new Set<string>();
        const polarCells: Array<[number, number]> = [];
        let maxY = 0;
        for (const [dr, dy, ds] of p.cells) {
          if (dy > maxY) maxY = dy;
          const k = `${dr},${ds}`;
          if (!seen.has(k)) {
            seen.add(k);
            polarCells.push([dr, ds]);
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
          footprint2d: polarCells,
          polarCells,
          isTall: maxY > 0,
        };
      }),
      selected: this.selected,
      won: this.won,
      over: this.over,
    });
  }

  private updateHoverFromPointer(e: { clientX: number; clientY: number }): boolean {
    const el = this.pipeline.renderer.domElement;
    this.raycaster.setFromCamera(pointerToNdc(e, el, _ndc), this.rig.camera);
    if (!this.raycaster.ray.intersectPlane(_boardPlane, _hit)) return false;

    const dist = Math.hypot(_hit.x, _hit.z);
    const minR = RING_RADII[0][0] - 0.6;
    const maxR = RING_RADII[RINGS - 1][1] + 0.6;
    if (dist < minR || dist > maxR) return false;

    let bestRing = 0;
    let bestDiff = Infinity;
    RING_RADII.forEach(([rIn, rOut], idx) => {
      const mid = (rIn + rOut) * 0.5;
      const d = Math.abs(dist - mid);
      if (d < bestDiff) {
        bestDiff = d;
        bestRing = idx;
      }
    });
    const sector = sectorFromWorldXZ(_hit.x, _hit.z, SECTORS);
    if (bestRing !== this.hover.r || sector !== this.hover.s) {
      this.hover = { r: bestRing, s: sector };
      this.clampHover();
      this.updateGhost();
    }
    return true;
  }

  private bindInput(): void {
    const el = this.pipeline.renderer.domElement;
    const sig = this.abort.signal;
    let downX = 0;
    let downY = 0;
    let activePointerId: number | null = null;

    el.addEventListener(
      'pointerdown',
      (e) => {
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // Safe fallback
        }
        this.pinch.down(e.pointerId, e.clientX, e.clientY);
        if (this.pinch.count >= 2) {
          this.dragMode = 'none';
          this.pendingPlace = false;
          activePointerId = null;
          return;
        }
        activePointerId = e.pointerId;
        this.lastX = downX = e.clientX;
        this.lastY = downY = e.clientY;
        this.pendingPlace = false;

        if (e.button === 2 || e.button === 1 || this.interactionMode === 'orbit') {
          this.dragMode = 'orbit';
          return;
        }
        this.dragMode = 'piece';
        this.pendingPlace = this.updateHoverFromPointer(e);
      },
      { signal: sig },
    );

    el.addEventListener(
      'pointermove',
      (e) => {
        const pinchDelta = this.pinch.move(e.pointerId, e.clientX, e.clientY);
        if (pinchDelta) {
          if (pinchDelta.zoomFactor !== 1) this.rig.zoomImmediate(pinchDelta.zoomFactor);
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
          this.updateHoverFromPointer(e);
        } else if (
          this.interactionMode === 'piece' &&
          e.pointerType === 'mouse' &&
          e.buttons === 0
        ) {
          this.updateHoverFromPointer(e);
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
        if (this.pendingPlace && dist <= 10) this.placeCurrent();
        this.pendingPlace = false;
        this.dragMode = 'none';
        activePointerId = null;
      }
      if (this.pinch.count === 0) {
        this.dragMode = 'none';
        this.pendingPlace = false;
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
          this.placeCurrent();
        } else if (action === 'geo.cycleTray') {
          e.preventDefault();
          const open = this.tray.map((p, i) => (p.used ? -1 : i)).filter((i) => i >= 0);
          if (open.length > 0) {
            this.selectTray(open[(open.indexOf(this.selected) + 1) % open.length]);
          }
        } else if (action === 'geo.tray1') this.selectTray(0);
        else if (action === 'geo.tray2') this.selectTray(1);
        else if (action === 'geo.tray3') this.selectTray(2);
        else if (action === 'geo.left') {
          e.preventDefault();
          this.nudgeCameraRelative(-1, 0);
        } else if (action === 'geo.right') {
          e.preventDefault();
          this.nudgeCameraRelative(1, 0);
        } else if (action === 'geo.forward') {
          e.preventDefault();
          this.nudgeCameraRelative(0, 1);
        } else if (action === 'geo.back') {
          e.preventDefault();
          this.nudgeCameraRelative(0, -1);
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

      for (let y = 0; y < H; y++) {
        for (let r = 0; r < RINGS; r++) {
          for (let s = 0; s < SECTORS; s++) {
            const m = this.grid[y][r][s];
            if (m && m.userData.targetY !== undefined) {
              m.position.y = THREE.MathUtils.damp(m.position.y, m.userData.targetY, 12, dt);
            }
          }
        }
      }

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

      if (this.missingMarkers.children.length > 0) {
        this.missingMarkerMat.opacity =
          0.28 + 0.28 * (0.5 + 0.5 * Math.sin((performance.now() / 1000) * 4.2));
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
    if (this.arenaGroup) {
      this.scene.remove(this.arenaGroup);
      this.arenaGroup.traverse((obj) => {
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
      this.arenaGroup = null;
    }
    const ownedMats = new Set<THREE.Material>();
    for (let y = 0; y < H; y++) {
      for (let r = 0; r < RINGS; r++) {
        for (let s = 0; s < SECTORS; s++) {
          const m = this.grid[y]?.[r]?.[s];
          if (m?.userData.ownsMaterial && m.userData.baseMat) {
            ownedMats.add(m.userData.baseMat as THREE.Material);
          }
        }
      }
    }
    for (const f of this.debris) {
      if (f.ownsMaterial) ownedMats.add(f.mesh.material as THREE.Material);
    }
    for (const m of ownedMats) m.dispose();
    (this.ghost.userData.sharedMat as THREE.Material | undefined)?.dispose();
    this.wedgeGeos.forEach((g) => g.dispose());
    this.missingMarkerMat.dispose();
    this.xrayMat.dispose();
    this.pipeline.dispose();
    this.world.free();
  }
}
