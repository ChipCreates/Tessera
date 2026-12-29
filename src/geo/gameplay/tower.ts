import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { BlockKind, GeoScene, InteractionMode, MaterialName, TowerSnapshot } from '../host';
import { CameraRig } from '../core/cameraRig';
import { PinchTracker } from '../core/pinch';
import {
  createRenderPipeline,
  pointerToNdc,
  scheduleNextFrame,
  type RenderPipeline,
} from '../core/sceneSetup';
import { Blocks, createBlockPreviewGeometry } from '../systems/blocks';
import { addGround, addRectPlinth } from '../systems/plinth';
import {
  blockBottomExtent,
  blockTopY,
  hasBlockFallen,
  isBlockSettled,
  MAX_FALLEN_BLOCKS,
} from './towerMath';
import { MATERIAL_META } from '../systems/textures';
import { SFX } from '../../game/sound';
import { actionForKey, getLiveBindings } from '../../game/bindings';

/**
 * TOWER 3D — Locked design:
 * Stack real-physics blocks upward. Height is the score (live emerald line
 * vs glowing amber target line). Material density is strategy: Steel & Stone
 * anchor the base, Wood & Rubber climb high. Hold steady above target for 2s.
 */

const SHAPES: BlockKind[] = ['box', 'plank', 'beam', 'cylinder', 'lpiece'];
const SHAPE_LABELS: Record<BlockKind, string> = {
  box: 'Cube',
  plank: 'Plank',
  beam: 'Beam',
  cylinder: 'Pillar',
  lpiece: 'L-Piece',
  sphere: 'Sphere',
  wedge: 'Wedge',
  riverrock: 'Rock',
};
const DEFAULT_POOL: MaterialName[] = ['solid'];

interface TowerTrayPiece {
  shape: BlockKind;
  material: MaterialName;
}

export interface TowerCallbacks {
  onSnapshot: (snap: TowerSnapshot) => void;
  onWin?: (height: number) => void;
  onBestHeight?: (height: number) => void;
}

const _ndc = new THREE.Vector2();
const _hit = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class TowerScene implements GeoScene {
  private pipeline: RenderPipeline;
  private scene = new THREE.Scene();
  private rig: CameraRig;
  private world: RAPIER.World;
  private blocks: Blocks;
  private tray: TowerTrayPiece[] = [];
  private selected = 0;
  private hover = new THREE.Vector3(0, 0, 0);
  private ghost: THREE.Mesh;
  private dropGuide: THREE.Line;
  private dropReticle: THREE.Mesh;
  private downRaycaster = new THREE.Raycaster();
  private plinthGroup: THREE.Group;
  private floorGuide: THREE.LineSegments;
  private targetLine: THREE.Line;
  private targetTag: THREE.Sprite;
  private pbLine: THREE.Line | null = null;
  private pbTag: THREE.Sprite | null = null;
  private pbHeight = 0;
  private target: number;
  private best = 0;
  private holdTime = 0;
  private won = false;
  private endless = false;
  private rerollsLeft = 1;
  private nextRerollHeight = 2.0;
  private sway = 0;
  private fallenCount = 0;
  private over = false;
  private baseHalf: number;
  private clock = new THREE.Clock();
  private interactionMode: InteractionMode = 'orbit';
  private dragMode: 'none' | 'piece' | 'orbit' = 'none';
  private lastX = 0;
  private lastY = 0;
  private aimVelX = 0;
  private aimVelY = 0;
  private pieceQuat = new THREE.Quaternion();
  private pinch = new PinchTracker();
  private raycaster = new THREE.Raycaster();
  private abort = new AbortController();
  private resizeObserver: ResizeObserver;
  private loopId = 0;
  private loopIsTimeout = false;
  private disposed = false;
  private lastEmitTime = 0;
  private simTime = 0;

  private constructor(
    private container: HTMLElement,
    world: RAPIER.World,
    targetMeters: number,
    baseSize: number,
    private callbacks: TowerCallbacks,
    private materialPool: MaterialName[] = DEFAULT_POOL,
    private featuredMaterial: MaterialName | null = null,
    pbHeight = 0,
  ) {
    this.world = world;
    this.target = Math.max(3.0, targetMeters);
    this.baseHalf = Math.max(2.4, baseSize / 2);

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);

    this.rig = new CameraRig(w / h);
    const baseDist = Math.max(15.5, 11.5 + this.target * 0.85);
    this.rig.setDefaults(0.62, 0.36, baseDist, Math.min(this.target * 0.52, 6.5));

    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.Fog(0x070b14, 28, 65);

    this.pipeline = createRenderPipeline(container, this.scene, this.rig.camera, {
      bloomStrength: 0.4,
      bloomRadius: 0.42,
      bloomThreshold: 0.84,
      exposure: 1.06,
    });

    this.scene.add(new THREE.HemisphereLight(0x94b8e6, 0x162032, 0.95));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.1);
    sun.position.set(-10, 18, 9);
    sun.castShadow = !this.pipeline.isSoftwareGl;
    sun.shadow.mapSize.set(
      this.pipeline.isSoftwareGl ? 1024 : 2048,
      this.pipeline.isSoftwareGl ? 1024 : 2048,
    );
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.035;
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 14, bottom: -4 });
    this.scene.add(sun);

    const rimWarm = new THREE.PointLight(0xffb464, 28, 30, 1.8);
    rimWarm.position.set(8, 10, 7);
    const rimCool = new THREE.PointLight(0x38bdf8, 24, 30, 1.8);
    rimCool.position.set(-8, 7, -8);
    this.scene.add(rimWarm, rimCool);

    // Solid stepped stone/wood plinth matching Blast ("Tetris meets Jenga")
    const fullBase = this.baseHalf * 2;
    this.plinthGroup = new THREE.Group();
    this.scene.add(this.plinthGroup);
    addGround(this.plinthGroup, this.baseHalf + 8);
    addRectPlinth(this.plinthGroup, fullBase, fullBase);

    // Subtle floor guide lines on the deck surface for crisp aim readability
    const guideVerts: number[] = [];
    const steps = Math.max(4, Math.round(fullBase));
    for (let i = 0; i <= steps; i++) {
      const p = -this.baseHalf + (fullBase * i) / steps;
      guideVerts.push(p, 0.015, -this.baseHalf, p, 0.015, this.baseHalf);
      guideVerts.push(-this.baseHalf, 0.015, p, this.baseHalf, 0.015, p);
    }
    const guideGeo = new THREE.BufferGeometry();
    guideGeo.setAttribute('position', new THREE.Float32BufferAttribute(guideVerts, 3));
    this.floorGuide = new THREE.LineSegments(
      guideGeo,
      new THREE.LineBasicMaterial({ color: 0xd8b36a, transparent: true, opacity: 0.2, depthWrite: false }),
    );
    this.scene.add(this.floorGuide);

    world.createCollider(
      RAPIER.ColliderDesc.cuboid(this.baseHalf, 0.21, this.baseHalf)
        .setTranslation(0, -0.21, 0)
        .setFriction(0.92),
    );
    // Catch floor below
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(40, 0.5, 40).setTranslation(0, -6.5, 0),
    );

    this.blocks = new Blocks(this.scene, world, this.materialPool);

    this.pbHeight = pbHeight;
    // Goal Beacon ring (only permanent ring in play) + crisp corner height tag
    const ringGeo = (half: number) =>
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-half, 0, -half),
        new THREE.Vector3(half, 0, -half),
        new THREE.Vector3(half, 0, half),
        new THREE.Vector3(-half, 0, half),
        new THREE.Vector3(-half, 0, -half),
      ]);

    const createTagSprite = (label: string, borderHex: string, textHex: string): THREE.Sprite => {
      const c = document.createElement('canvas');
      c.width = 192;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = 'rgba(11, 16, 28, 0.9)';
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(6, 8, 180, 48, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = textHex;
      ctx.font = 'bold 28px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 96, 33);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(1.65, 0.55, 1);
      return sprite;
    };

    const beaconHalf = this.baseHalf + 0.5;
    this.targetLine = new THREE.Line(
      ringGeo(beaconHalf),
      new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.95 }),
    );
    this.targetLine.position.y = this.target;
    this.targetTag = createTagSprite(`${this.target.toFixed(1)} m`, '#f59e0b', '#fcd34d');
    this.targetTag.position.set(0, this.target + 0.36, beaconHalf);
    this.scene.add(this.targetLine, this.targetTag);

    // Contextual PB ring — hidden until Endless mode or within 1.0 m of beating your record
    if (pbHeight > 0.5) {
      const pbHalf = this.baseHalf + 0.65;
      this.pbLine = new THREE.Line(
        ringGeo(pbHalf),
        new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.55 }),
      );
      this.pbLine.position.y = pbHeight;
      this.pbLine.visible = false;
      this.pbTag = createTagSprite(`PB ${pbHeight.toFixed(1)} m`, '#fde047', '#fef08a');
      this.pbTag.position.set(0, pbHeight + 0.36, pbHalf);
      this.pbTag.visible = false;
      this.scene.add(this.pbLine, this.pbTag);
    }

    // Hovering drop preview mesh — opaque for solid starter pieces so they
    // read as true solid blocks right from Level 1; slightly translucent for
    // glass/other materials when unlocked.
    this.ghost = new THREE.Mesh(
      createBlockPreviewGeometry('box', 1.0),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.14,
        roughness: 0.45,
        metalness: 0.05,
        transparent: false,
        opacity: 1.0,
        depthWrite: true,
      }),
    );
    this.scene.add(this.ghost);

    // Subtle vertical plumb-line drop guide from ghost down to plinth
    this.dropGuide = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 3, 0),
      ]),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 }),
    );
    this.scene.add(this.dropGuide);

    // Surface-projected reticle ring that hugs the top block directly beneath the ghost
    const reticleGeo = new THREE.RingGeometry(0.32, 0.48, 32);
    reticleGeo.rotateX(-Math.PI / 2);
    this.dropReticle = new THREE.Mesh(
      reticleGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.dropReticle.position.set(0, 0.03, 0);
    this.scene.add(this.dropReticle);

    this.dealTray();
    this.syncGhostShape();
    this.emitSnapshot(0, true);

    this.bindInput();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  static async create(
    container: HTMLElement,
    targetMeters: number,
    baseSize: number,
    callbacks: TowerCallbacks,
    materialPool: MaterialName[] = DEFAULT_POOL,
    featuredMaterial: MaterialName | null = null,
    pbHeight = 0,
  ): Promise<TowerScene> {
    await RAPIER.init();
    return new TowerScene(
      container,
      new RAPIER.World({ x: 0, y: -9.81, z: 0 }),
      targetMeters,
      baseSize,
      callbacks,
      materialPool,
      featuredMaterial,
      pbHeight,
    );
  }

  private pickHeightAwareMaterial(): MaterialName {
    const pool = this.materialPool;
    if (pool.length <= 1) return pool[0] ?? 'solid';
    const progress = this.best / Math.max(1, this.target);
    const heavy = pool.filter((m) => m === 'steel' || m === 'stone');
    const light = pool.filter((m) => m === 'wood' || m === 'rubber' || m === 'energy');
    if (progress < 0.4 && heavy.length > 0 && Math.random() < 0.55) {
      return heavy[Math.floor(Math.random() * heavy.length)];
    }
    if (progress >= 0.6 && light.length > 0 && Math.random() < 0.55) {
      return light[Math.floor(Math.random() * light.length)];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private dealTray(): void {
    // Shuffle without replacement so every tray always offers 3 distinct shapes
    const pool = [...SHAPES];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.tray = pool.slice(0, 3).map((shape, i) => ({
      shape,
      // Newly introduced material is guaranteed in the first tray.
      material: (i === 0 && this.featuredMaterial)
        ? this.featuredMaterial
        : this.pickHeightAwareMaterial(),
    }));
    this.featuredMaterial = null;
    this.selected = 0;
  }

  public rerollTray(): void {
    if ((this.won && !this.endless) || this.over || this.rerollsLeft <= 0) return;
    this.rerollsLeft -= 1;
    this.dealTray();
    this.syncGhostShape();
    SFX.uiClick();
    this.emitSnapshot(this.towerHeight(), true);
  }

  public continueEndless(): void {
    if (!this.won || this.over) return;
    this.endless = true;
    this.won = false;
    this.rerollsLeft = Math.min(3, this.rerollsLeft + 1);
    SFX.uiClick();
    this.emitSnapshot(this.towerHeight(), true);
  }

  private syncGhostShape(): void {
    const piece = this.tray[this.selected];
    if (!piece) return;
    this.ghost.geometry.dispose();
    this.ghost.geometry = createBlockPreviewGeometry(piece.shape, 1.0);
    const tint = MATERIAL_META[piece.material].swatch;
    const mat = this.ghost.material as THREE.MeshStandardMaterial;
    mat.color.set(tint);
    mat.emissive.set(tint);
    const isOpaque = piece.material === 'solid' || (piece.material !== 'glass' && piece.material !== 'energy');
    mat.transparent = !isOpaque;
    mat.opacity = piece.material === 'glass' ? 0.55 : isOpaque ? 1.0 : 0.72;
    mat.emissiveIntensity = isOpaque ? 0.14 : 0.35;
    mat.depthWrite = isOpaque;
    mat.needsUpdate = true;
  }

  private towerMetrics(): { settledHeight: number; spawnTopHeight: number } {
    let settledHeight = 0;
    let spawnTopHeight = 0;
    const bound = this.baseHalf + 1.5;
    for (const b of this.blocks.list) {
      const p = b.body.translation();
      if (Math.abs(p.x) < bound && Math.abs(p.z) < bound && p.y > 0) {
        const top = blockTopY(b.kind, p.y, b.body.rotation());
        spawnTopHeight = Math.max(spawnTopHeight, top);
        const spawnedAt = (b.mesh.userData.spawnedAt as number | undefined) ?? 0;
        if (isBlockSettled(b.body.linvel(), b.body.angvel(), this.simTime - spawnedAt)) {
          settledHeight = Math.max(settledHeight, top);
        }
      }
    }
    return { settledHeight, spawnTopHeight };
  }

  private towerHeight(): number {
    return this.towerMetrics().settledHeight;
  }

  public selectTray(index: number): void {
    if (this.won || this.over || index < 0 || index >= this.tray.length) return;
    this.selected = index;
    SFX.uiClick();
    this.syncGhostShape();
    this.emitSnapshot(this.towerHeight(), true);
  }

  private surfaceYAt(x: number, z: number, ceilingY: number): number {
    if (this.blocks.list.length === 0) return 0;
    this.downRaycaster.set(
      new THREE.Vector3(x, ceilingY, z),
      new THREE.Vector3(0, -1, 0),
    );
    const hits = this.downRaycaster.intersectObjects(
      this.blocks.list.map((b) => b.mesh),
      false,
    );
    return hits.length > 0 && hits[0].point.y > 0 ? hits[0].point.y : 0;
  }

  private dropHeightFor(piece: TowerTrayPiece | undefined, surfaceY: number): number {
    const bottomExt = piece
      ? blockBottomExtent(piece.shape, this.pieceQuat, 1.0)
      : 0.5;
    return surfaceY + bottomExt + 1.05;
  }

  public dropPiece(): void {
    if (this.won || this.over) return;
    const piece = this.tray[this.selected];
    if (!piece) return;
    const { settledHeight, spawnTopHeight } = this.towerMetrics();
    const surfaceY = this.surfaceYAt(this.hover.x, this.hover.z, Math.max(spawnTopHeight, 2.0) + 4.0);
    const dropY = this.dropHeightFor(piece, surfaceY);
    const spawned = this.blocks.spawn(
      piece.shape,
      new THREE.Vector3(this.hover.x, dropY, this.hover.z),
      piece.material,
      1.0,
      true,
      this.pieceQuat,
    );
    spawned.mesh.userData.spawnedAt = this.simTime;
    SFX.materialImpact(piece.material);
    this.tray.splice(this.selected, 1);
    if (this.tray.length === 0) this.dealTray();
    this.selected = Math.min(this.selected, this.tray.length - 1);
    this.hover.set(0, 0, 0);
    this.pieceQuat.identity();
    this.ghost.quaternion.identity();
    this.syncGhostShape();
    this.emitSnapshot(settledHeight, true);
  }

  public rotateYaw(dir: 1 | -1 = 1): void {
    if (this.won || this.over) return;
    const q = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      (Math.PI / 2) * dir,
    );
    this.pieceQuat.premultiply(q).normalize();
    this.ghost.quaternion.copy(this.pieceQuat);
    SFX.rotate3d();
  }

  public tipPitch(dir: 1 | -1 = 1): void {
    if (this.won || this.over) return;

    const forward = new THREE.Vector3();
    this.rig.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-5) forward.set(0, 0, -1);
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, THREE.Object3D.DEFAULT_UP).normalize();

    let primaryAxis =
      Math.abs(right.x) >= Math.abs(right.z)
        ? new THREE.Vector3(right.x >= 0 ? 1 : -1, 0, 0)
        : new THREE.Vector3(0, 0, right.z >= 0 ? 1 : -1);

    // If the block is elongated horizontally along the candidate tip axis
    // (for example, a Plank pointing left-to-right), switch to the perpendicular
    // horizontal axis so Tip stands it upright on the very first tap.
    this.ghost.geometry.computeBoundingBox();
    const bb = this.ghost.geometry.boundingBox;
    if (bb) {
      const size = new THREE.Vector3();
      bb.getSize(size);
      const axisX = new THREE.Vector3(size.x, 0, 0).applyQuaternion(this.pieceQuat);
      const axisY = new THREE.Vector3(0, size.y, 0).applyQuaternion(this.pieceQuat);
      const axisZ = new THREE.Vector3(0, 0, size.z).applyQuaternion(this.pieceQuat);
      const wx = Math.abs(axisX.x) + Math.abs(axisY.x) + Math.abs(axisZ.x);
      const wz = Math.abs(axisX.z) + Math.abs(axisY.z) + Math.abs(axisZ.z);
      const elongatedAlongX = wx > wz * 1.25;
      const elongatedAlongZ = wz > wx * 1.25;
      if (
        (elongatedAlongX && Math.abs(primaryAxis.x) > 0.5) ||
        (elongatedAlongZ && Math.abs(primaryAxis.z) > 0.5)
      ) {
        primaryAxis =
          Math.abs(primaryAxis.x) > 0.5
            ? new THREE.Vector3(0, 0, forward.z >= 0 ? 1 : -1)
            : new THREE.Vector3(forward.x >= 0 ? 1 : -1, 0, 0);
      }
    }

    const q = new THREE.Quaternion().setFromAxisAngle(primaryAxis, (Math.PI / 2) * dir);
    this.pieceQuat.premultiply(q).normalize();
    this.ghost.quaternion.copy(this.pieceQuat);
    SFX.tip3d();
  }

  public nudgeCameraRelative(screenRight: number, screenUp: number): void {
    const aimLimit = Math.max(1.8, this.baseHalf - 0.35);
    const forward = new THREE.Vector3();
    this.rig.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-5) forward.set(0, 0, -1);
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, THREE.Object3D.DEFAULT_UP).normalize();
    const step = 0.5;
    this.hover.x = THREE.MathUtils.clamp(
      this.hover.x + (right.x * screenRight + forward.x * screenUp) * step,
      -aimLimit,
      aimLimit,
    );
    this.hover.z = THREE.MathUtils.clamp(
      this.hover.z + (right.z * screenRight + forward.z * screenUp) * step,
      -aimLimit,
      aimLimit,
    );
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
      this.rig.targetDist = 16.5;
    } else if (preset === 'side') {
      this.rig.targetPitch = 0.22;
      this.rig.targetDist = 15.2;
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

  public setAimVelocity(vx: number, vy: number): void {
    this.aimVelX = THREE.MathUtils.clamp(vx, -1, 1);
    this.aimVelY = THREE.MathUtils.clamp(vy, -1, 1);
  }

  public setInteractionMode(mode: InteractionMode): void {
    this.interactionMode = mode;
    this.dragMode = 'none';
  }

  private emitSnapshot(height: number, force = false): void {
    const now = performance.now();
    if (!force && now - this.lastEmitTime < 100) return;
    this.lastEmitTime = now;
    this.callbacks.onSnapshot({
      height,
      target: this.target,
      best: this.best,
      holdProgress: Math.min(1, this.holdTime / 2.0),
      tray: this.tray.map((t) => ({
        shape: t.shape,
        shapeLabel: SHAPE_LABELS[t.shape],
        material: t.material,
        densityHint: MATERIAL_META[t.material].densityHint,
      })),
      selected: this.selected,
      won: this.won,
      fallen: this.fallenCount,
      maxFallen: MAX_FALLEN_BLOCKS,
      over: this.over,
      sway: this.sway,
      rerollsLeft: this.rerollsLeft,
      endless: this.endless,
    });
  }

  private updateAimFromPointer(e: { clientX: number; clientY: number }): void {
    const el = this.pipeline.renderer.domElement;
    const aimLimit = Math.max(1.8, this.baseHalf - 0.35);
    this.raycaster.setFromCamera(pointerToNdc(e, el, _ndc), this.rig.camera);
    if (this.raycaster.ray.intersectPlane(_groundPlane, _hit)) {
      this.hover.set(
        THREE.MathUtils.clamp(_hit.x, -aimLimit, aimLimit),
        0,
        THREE.MathUtils.clamp(_hit.z, -aimLimit, aimLimit),
      );
    }
  }

  private hitsPlinthOrTower(e: { clientX: number; clientY: number }): boolean {
    const el = this.pipeline.renderer.domElement;
    this.raycaster.setFromCamera(pointerToNdc(e, el, _ndc), this.rig.camera);
    if (this.raycaster.intersectObject(this.ghost, false).length > 0) return true;
    if (
      this.blocks.list.length > 0 &&
      this.raycaster.intersectObjects(this.blocks.list.map((b) => b.mesh), false).length > 0
    ) {
      return true;
    }
    if (this.raycaster.ray.intersectPlane(_groundPlane, _hit)) {
      if (Math.abs(_hit.x) <= this.baseHalf + 0.6 && Math.abs(_hit.z) <= this.baseHalf + 0.6) {
        return true;
      }
    }
    return false;
  }

  private bindInput(): void {
    const el = this.pipeline.renderer.domElement;
    const sig = this.abort.signal;
    const aimLimit = Math.max(1.8, this.baseHalf - 0.35);
    let downX = 0;
    let downY = 0;
    let pendingDrop = false;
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
          pendingDrop = false;
          activePointerId = null;
          return;
        }

        activePointerId = e.pointerId;
        this.lastX = downX = e.clientX;
        this.lastY = downY = e.clientY;
        pendingDrop = false;

        if (e.button === 2 || e.button === 1 || this.interactionMode === 'orbit') {
          this.dragMode = 'orbit';
          return;
        }

        // Dedicated Piece mode: canvas drag strictly aims the block (never orbits).
        this.dragMode = 'piece';
        pendingDrop = this.hitsPlinthOrTower(e);
        this.updateAimFromPointer(e);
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
          this.updateAimFromPointer(e);
        } else if (
          this.interactionMode === 'piece' &&
          e.pointerType === 'mouse' &&
          e.buttons === 0
        ) {
          this.updateAimFromPointer(e);
        }
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      },
      { signal: sig },
    );

    const endPointer = (e: PointerEvent) => {
      this.pinch.up(e.pointerId);
      if (e.pointerId === activePointerId) {
        if (pendingDrop && Math.hypot(e.clientX - downX, e.clientY - downY) <= 10) {
          this.dropPiece();
        }
        pendingDrop = false;
        this.dragMode = 'none';
        activePointerId = null;
      }
      if (this.pinch.count === 0) {
        this.dragMode = 'none';
        pendingDrop = false;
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
        if (action === 'geo.orbitLeft') this.rig.orbit(-55, 0);
        else if (action === 'geo.orbitRight') this.rig.orbit(55, 0);
        else if (action === 'geo.rotateYaw') this.rotateYaw(1);
        else if (action === 'geo.tip') this.tipPitch(1);
        else if (action === 'geo.place') {
          e.preventDefault();
          this.dropPiece();
        } else if (action === 'geo.tray1') this.selectTray(0);
        else if (action === 'geo.tray2') this.selectTray(Math.min(1, this.tray.length - 1));
        else if (action === 'geo.tray3') this.selectTray(Math.min(2, this.tray.length - 1));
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
      this.simTime += dt;
      this.rig.step(dt);

      if (this.aimVelX !== 0 || this.aimVelY !== 0) {
        const aimLimit = Math.max(1.8, this.baseHalf - 0.35);
        const forward = new THREE.Vector3();
        this.rig.camera.getWorldDirection(forward);
        forward.y = 0;
        if (forward.lengthSq() < 1e-5) forward.set(0, 0, -1);
        forward.normalize();
        const right = new THREE.Vector3().crossVectors(forward, THREE.Object3D.DEFAULT_UP).normalize();
        const speed = 4.4 * dt;
        this.hover.x = THREE.MathUtils.clamp(
          this.hover.x + (right.x * this.aimVelX + forward.x * this.aimVelY) * speed,
          -aimLimit,
          aimLimit,
        );
        this.hover.z = THREE.MathUtils.clamp(
          this.hover.z + (right.z * this.aimVelX + forward.z * this.aimVelY) * speed,
          -aimLimit,
          aimLimit,
        );
      }

      this.world.timestep = dt;
      this.world.step();
      this.blocks.sync();

      // Despawn blocks that fall off the plinth and enforce the 5-fallen-block limit
      let fellThisFrame = false;
      for (let i = this.blocks.list.length - 1; i >= 0; i--) {
        const b = this.blocks.list[i];
        const p = b.body.translation();
        if (hasBlockFallen(p.y, p.x, p.z, this.baseHalf)) {
          this.scene.remove(b.mesh);
          b.mesh.geometry.dispose();
          if (b.mesh.userData.ownsMaterial) {
            (b.mesh.material as THREE.Material).dispose();
          }
          this.world.removeRigidBody(b.body);
          this.blocks.list.splice(i, 1);
          if (!this.won && !this.over) {
            this.fallenCount += 1;
            fellThisFrame = true;
            if (this.fallenCount >= MAX_FALLEN_BLOCKS) {
              this.over = true;
              this.holdTime = 0;
              SFX.gameover();
            } else {
              SFX.lock();
            }
          }
        }
      }

      // Compute live tower sway (0..1) from active settled/settling blocks
      let maxMotion = 0;
      for (const b of this.blocks.list) {
        const spawnedAt = (b.mesh.userData.spawnedAt as number | undefined) ?? 0;
        if (this.simTime - spawnedAt < 0.6) continue;
        const lv = b.body.linvel();
        const av = b.body.angvel();
        const speed = Math.hypot(lv.x, lv.y, lv.z) + Math.hypot(av.x, av.y, av.z) * 0.4;
        if (speed > maxMotion) maxMotion = speed;
      }
      this.sway = THREE.MathUtils.damp(this.sway, Math.min(1, maxMotion / 0.8), 6, dt);

      const { settledHeight: height, spawnTopHeight } = this.towerMetrics();
      if (height > this.best + 0.05) {
        this.best = height;
        if (this.best >= this.nextRerollHeight) {
          this.nextRerollHeight += 2.0;
          this.rerollsLeft = Math.min(3, this.rerollsLeft + 1);
        }
        this.callbacks.onBestHeight?.(height);
      }

      // Goal Beacon turns emerald & pulses during the 2s stability hold; hides in Endless mode
      const showBeacon = !this.endless;
      this.targetLine.visible = showBeacon;
      this.targetTag.visible = showBeacon;
      if (showBeacon) {
        const beaconMat = this.targetLine.material as THREE.LineBasicMaterial;
        if (this.holdTime > 0 && !this.won) {
          beaconMat.color.setHex(0x34d399);
          beaconMat.opacity = 0.7 + 0.3 * Math.sin(this.simTime * 10);
        } else {
          beaconMat.color.setHex(0xf59e0b);
          beaconMat.opacity = 0.92;
        }
      }

      // Show PB ring only when chasing it in Endless mode or within 1.0 m of beating it
      if (this.pbLine && this.pbTag) {
        const showPb =
          this.pbHeight > 0.5 &&
          (this.endless || (height >= this.pbHeight - 1.0 && Math.abs(this.pbHeight - this.target) > 0.25));
        this.pbLine.visible = showPb;
        this.pbTag.visible = showPb;
      }

      // Surface-projected reticle: raycast straight down to top block or plinth
      const reticleY = this.surfaceYAt(
        this.hover.x,
        this.hover.z,
        Math.max(spawnTopHeight, 2.0) + 4.0,
      );
      const ghostY = this.dropHeightFor(this.tray[this.selected], reticleY);
      const showAim = (!this.won || this.endless) && !this.over;
      this.ghost.visible = showAim;
      this.dropGuide.visible = showAim;
      this.dropReticle.visible = showAim;
      this.ghost.position.set(this.hover.x, ghostY, this.hover.z);

      this.dropReticle.position.set(this.hover.x, reticleY + 0.025, this.hover.z);
      const pulse = 1 + 0.08 * Math.sin(this.simTime * 5);
      this.dropReticle.scale.set(pulse, 1, pulse);

      const posAttr = this.dropGuide.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, this.hover.x, reticleY + 0.025, this.hover.z);
      posAttr.setXYZ(1, this.hover.x, ghostY, this.hover.z);
      posAttr.needsUpdate = true;

      // Gently lift camera target as tower climbs
      const desiredTargetY = Math.max(2.0, Math.min(height * 0.65 + 1.0, this.target + 1.5));
      this.rig.target.y = THREE.MathUtils.damp(this.rig.target.y, desiredTargetY, 4, dt);

      if (!this.won && !this.endless && !this.over && height >= this.target) {
        this.holdTime += dt;
        if (this.holdTime >= 2.0) {
          this.won = true;
          SFX.stageClear();
          this.callbacks.onWin?.(height);
          this.emitSnapshot(height, true);
        }
      } else if (!this.won && !this.over) {
        this.holdTime = Math.max(0, this.holdTime - dt * 1.5);
      }

      this.emitSnapshot(height, fellThisFrame);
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
    this.blocks.clear();
    this.scene.remove(this.plinthGroup);
    this.plinthGroup.traverse((obj) => {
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
    this.floorGuide.geometry.dispose();
    (this.floorGuide.material as THREE.Material).dispose();
    this.targetLine.geometry.dispose();
    (this.targetLine.material as THREE.Material).dispose();
    const targetTagMat = this.targetTag.material as THREE.SpriteMaterial;
    targetTagMat.map?.dispose();
    targetTagMat.dispose();
    if (this.pbLine) {
      this.pbLine.geometry.dispose();
      (this.pbLine.material as THREE.Material).dispose();
    }
    if (this.pbTag) {
      const pbTagMat = this.pbTag.material as THREE.SpriteMaterial;
      pbTagMat.map?.dispose();
      pbTagMat.dispose();
    }
    this.ghost.geometry.dispose();
    (this.ghost.material as THREE.Material).dispose();
    this.dropGuide.geometry.dispose();
    (this.dropGuide.material as THREE.Material).dispose();
    this.dropReticle.geometry.dispose();
    (this.dropReticle.material as THREE.Material).dispose();
    this.pipeline.dispose();
    this.world.free();
  }
}
