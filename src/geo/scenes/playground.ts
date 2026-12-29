import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { BlockKind, GeoScene, MaterialName, PlaygroundSnapshot } from '../host';
import { CameraRig } from '../core/cameraRig';
import { disposeObjectTree } from '../core/sceneUtils';
import { PinchTracker } from '../core/pinch';
import {
  createRenderPipeline,
  pointerToNdc,
  scheduleNextFrame,
  type RenderPipeline,
} from '../core/sceneSetup';
import { ARENA_HALF, buildArena } from '../systems/arena';
import { Blocks } from '../systems/blocks';
import { blockTopY, detectBridgeSpan, isBlockSettled, type QuatLike } from '../gameplay/towerMath';
import { SFX } from '../../game/sound';
import { actionForKey, getLiveBindings } from '../../game/bindings';

/**
 * GEO SANDBOX — Subordinate 3D physics playground inside Tessera.
 * Drag any block to lift & toss it; drag empty space or right-drag to orbit;
 * wheel to zoom; spawn shapes, energy blocks, or toggle Harbor/Neon lighting.
 */

const SPAWN_HEIGHT = 7;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const _ndc = new THREE.Vector2();
const _planeHit = new THREE.Vector3();

interface DragState {
  body: RAPIER.RigidBody;
  planeY: number;
  offset: THREE.Vector3;
  clientX: number;
  clientY: number;
  active: boolean;
}

export interface PlaygroundCallbacks {
  onSnapshot: (snap: PlaygroundSnapshot) => void;
}

export class PlaygroundScene implements GeoScene {
  private pipeline: RenderPipeline;
  private scene = new THREE.Scene();
  private rig: CameraRig;
  private world: RAPIER.World;
  private arenaGroup: THREE.Group;
  private blocks: Blocks;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private skyTexture: THREE.Texture | null = null;
  private neon = false;
  private clock = new THREE.Clock();
  private raycaster = new THREE.Raycaster();
  private drag: DragState | null = null;
  private orbiting = false;
  private lastX = 0;
  private lastY = 0;
  private pinch = new PinchTracker();
  private abort = new AbortController();
  private resizeObserver: ResizeObserver;
  private loopId = 0;
  private loopIsTimeout = false;
  private disposed = false;
  private lastEmitTime = 0;

  private constructor(
    private container: HTMLElement,
    world: RAPIER.World,
    private callbacks: PlaygroundCallbacks,
    private materialPool: MaterialName[] = [
      'solid', 'wood', 'stone', 'rubber', 'steel', 'brass', 'glass', 'crystal', 'ceramic', 'energy',
    ],
  ) {
    this.world = world;
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);

    this.rig = new CameraRig(w / h);
    this.rig.setDefaults(0.62, 0.54, 19.5, 1.5);

    this.scene.background = new THREE.Color(0x0c1524);
    this.scene.fog = new THREE.Fog(0x0c1524, 34, 72);

    this.pipeline = createRenderPipeline(container, this.scene, this.rig.camera, {
      bloomStrength: 0,
      bloomRadius: 0.55,
      bloomThreshold: 0.74,
      exposure: 1.05,
      loadHdriBackground: true,
      onSkyLoaded: (tex) => {
        this.skyTexture = tex;
        if (this.neon) this.scene.background = new THREE.Color(0x04060b);
      },
    });

    this.hemi = new THREE.HemisphereLight(0x8ca6cc, 0x1a2433, 0.95);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
    this.sun.position.set(-12, 18, 8);
    this.sun.castShadow = !this.pipeline.isSoftwareGl;
    this.sun.shadow.mapSize.set(
      this.pipeline.isSoftwareGl ? 1024 : 2048,
      this.pipeline.isSoftwareGl ? 1024 : 2048,
    );
    this.sun.shadow.bias = -0.00025;
    this.sun.shadow.normalBias = 0.035;
    Object.assign(this.sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
    this.scene.add(this.sun);

    const accentWarm = new THREE.PointLight(0xffb36b, 48, 38, 1.8);
    accentWarm.position.set(9, 10, 7);
    const accentCool = new THREE.PointLight(0x4db8ff, 38, 38, 1.8);
    accentCool.position.set(-10, 7, -8);
    this.scene.add(accentWarm, accentCool);

    this.arenaGroup = buildArena(this.scene, this.world);
    this.blocks = new Blocks(this.scene, this.world, this.materialPool);

    // Seed an inviting mixed stack on entry
    const starter: BlockKind[] = ['box', 'plank', 'box', 'cylinder', 'lpiece', 'wedge', 'beam', 'box'];
    starter.forEach((kind, i) => {
      this.blocks.spawn(kind, new THREE.Vector3(rand(-2.8, 2.8), 1.8 + i * 0.95, rand(-2.8, 2.8)));
    });

    this.emitSnapshot();
    this.bindInput();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  static async create(
    container: HTMLElement,
    callbacks: PlaygroundCallbacks,
    materialPool?: MaterialName[],
  ): Promise<PlaygroundScene> {
    await RAPIER.init();
    return new PlaygroundScene(container, new RAPIER.World({ x: 0, y: -9.81, z: 0 }), callbacks, materialPool);
  }

  public spawnShape(kind: BlockKind): void {
    const b = this.blocks.spawn(kind, new THREE.Vector3(rand(-3, 3), SPAWN_HEIGHT, rand(-3, 3)));
    SFX.materialImpact(b.material);
    this.emitSnapshot();
  }

  public spawnEnergy(): void {
    const b = this.blocks.spawn('box', new THREE.Vector3(rand(-3, 3), SPAWN_HEIGHT, rand(-3, 3)), this.materialPool.includes('energy') ? 'energy' : undefined);
    SFX.materialImpact(b.material);
    this.emitSnapshot();
  }

  public spawnCrystal(): void {
    const b = this.blocks.spawn('box', new THREE.Vector3(rand(-3, 3), SPAWN_HEIGHT, rand(-3, 3)), 'crystal');
    SFX.materialImpact(b.material);
    this.emitSnapshot();
  }

  public spawnBrass(): void {
    const b = this.blocks.spawn('box', new THREE.Vector3(rand(-3, 3), SPAWN_HEIGHT, rand(-3, 3)), 'brass');
    SFX.materialImpact(b.material);
    this.emitSnapshot();
  }

  public spawnRiverRock(): void {
    const b = this.blocks.spawn('riverrock', new THREE.Vector3(rand(-3, 3), SPAWN_HEIGHT, rand(-3, 3)), 'stone');
    SFX.materialImpact(b.material);
    this.emitSnapshot();
  }

  public spawnMixed(): void {
    this.blocks.spawnMixed(8, SPAWN_HEIGHT);
    SFX.towerDrop();
    this.emitSnapshot();
  }

  public clearBlocks(): void {
    this.blocks.clear();
    SFX.uiClick();
    this.emitSnapshot();
  }

  public toggleNeon(): void {
    this.neon = !this.neon;
    SFX.uiClick();
    const g = this.scene.getObjectByName('ground') as THREE.Mesh | undefined;
    const gm = g?.material as THREE.MeshStandardMaterial | undefined;

    if (this.neon) {
      this.scene.background = new THREE.Color(0x04060b);
      this.scene.fog = new THREE.Fog(0x04060b, 26, 60);
      this.sun.intensity = 0.35;
      this.hemi.intensity = 0.18;
      this.pipeline.setBloomStrength(0.8);
      if (gm) {
        gm.color.set(0x0a0e16);
        gm.roughness = 0.24;
        gm.metalness = 0.65;
      }
      this.pipeline.renderer.toneMappingExposure = 1.15;
    } else {
      this.scene.fog = new THREE.Fog(0x0c1524, 34, 72);
      this.sun.intensity = 2.2;
      this.hemi.intensity = 0.95;
      this.pipeline.setBloomStrength(0);
      if (gm) {
        gm.color.set(0xffffff);
        gm.roughness = 0.86;
        gm.metalness = 0.08;
      }
      this.pipeline.renderer.toneMappingExposure = 1.05;
      this.scene.background = this.skyTexture ?? new THREE.Color(0x0c1524);
    }
    this.emitSnapshot();
  }

  public resetCamera(): void {
    this.rig.reset();
  }

  public setOrbitVelocity(vx: number, vy: number): void {
    this.rig.setOrbitVelocity(vx, vy);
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

  private emitSnapshot(force = true): void {
    const now = performance.now();
    if (!force && now - this.lastEmitTime < 150) return;
    this.lastEmitTime = now;

    const list = this.blocks.list;
    const distinctMats = new Set<MaterialName>();
    let settledHeight = 0;
    const settledBlocks: Array<{
      kind: BlockKind;
      material: MaterialName;
      x: number;
      y: number;
      z: number;
      top: number;
      q: QuatLike;
    }> = [];

    for (const b of list) {
      distinctMats.add(b.material);
      const p = b.body.translation();
      const q = b.body.rotation();
      if (isBlockSettled(b.body.linvel(), b.body.angvel(), 1.0)) {
        const top = blockTopY(b.kind, p.y, q);
        settledHeight = Math.max(settledHeight, top);
        settledBlocks.push({
          kind: b.kind,
          material: b.material,
          x: p.x,
          y: p.y,
          z: p.z,
          top,
          q,
        });
      }
    }

    // Max distinct materials stacked within a single vertical column (radius 1.15m)
    // using a spatial hash grid to avoid O(N^2) pairwise scans every emit.
    const COL_RADIUS = 1.15;
    const COL_RADIUS_SQ = COL_RADIUS * COL_RADIUS;
    const buckets = new Map<string, typeof settledBlocks>();
    for (const b of settledBlocks) {
      const gx = Math.floor(b.x / COL_RADIUS);
      const gz = Math.floor(b.z / COL_RADIUS);
      const key = `${gx},${gz}`;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
      }
      list.push(b);
    }
    let maxColumnMaterials = 0;
    const colMats = new Set<MaterialName>();
    for (const anchor of settledBlocks) {
      colMats.clear();
      const gx = Math.floor(anchor.x / COL_RADIUS);
      const gz = Math.floor(anchor.z / COL_RADIUS);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const cell = buckets.get(`${gx + dx},${gz + dz}`);
          if (!cell) continue;
          for (const other of cell) {
            const ox = other.x - anchor.x;
            const oz = other.z - anchor.z;
            if (ox * ox + oz * oz <= COL_RADIUS_SQ) {
              colMats.add(other.material);
            }
          }
        }
      }
      if (colMats.size > maxColumnMaterials) maxColumnMaterials = colMats.size;
    }

    // Bridge detection: orientation-agnostic settled plank at y >= 1.0m supported at both ends
    const bridgeDetected = detectBridgeSpan(settledBlocks);

    this.callbacks.onSnapshot({
      bodies: this.blocks.count,
      totalMass: this.blocks.totalMass,
      neon: this.neon,
      settledHeight,
      distinctMaterials: distinctMats.size,
      maxColumnMaterials,
      bridgeDetected,
    });
  }

  private mouseOnPlane(clientX: number, clientY: number, y: number, out = _planeHit): THREE.Vector3 {
    const el = this.pipeline.renderer.domElement;
    this.raycaster.setFromCamera(pointerToNdc({ clientX, clientY }, el, _ndc), this.rig.camera);
    const { origin, direction } = this.raycaster.ray;
    const t = Math.abs(direction.y) > 0.001 ? (y - origin.y) / direction.y : 0;
    return out.copy(origin).addScaledVector(direction, t);
  }

  private bindInput(): void {
    const el = this.pipeline.renderer.domElement;
    const sig = this.abort.signal;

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
          this.drag = null;
          this.orbiting = false;
          activePointerId = null;
          return;
        }
        activePointerId = e.pointerId;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        if (e.button === 2 || e.button === 1) {
          this.orbiting = true;
          return;
        }
        this.raycaster.setFromCamera(pointerToNdc(e, el, _ndc), this.rig.camera);
        const rayTargets: THREE.Object3D[] = new Array(this.blocks.list.length);
        for (let i = 0; i < this.blocks.list.length; i++) rayTargets[i] = this.blocks.list[i].mesh;
        const hit = this.raycaster.intersectObjects(rayTargets)[0];
        if (hit) {
          const body = (hit.object.userData.block as { body: RAPIER.RigidBody }).body;
          const p = body.translation();
          const planeY = Math.max(p.y, 1.4);
          const onPlane = this.mouseOnPlane(e.clientX, e.clientY, planeY);
          this.drag = {
            body,
            planeY,
            offset: new THREE.Vector3(p.x - onPlane.x, 0, p.z - onPlane.z),
            clientX: e.clientX,
            clientY: e.clientY,
            active: true,
          };
          body.wakeUp();
        } else {
          this.orbiting = true;
        }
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
          if (Math.abs(pinchDelta.dx) > 0.2 || Math.abs(pinchDelta.dy) > 0.2) {
            this.rig.orbit(pinchDelta.dx * 0.65, pinchDelta.dy * 0.65);
          }
          return;
        }
        if (e.pointerId !== activePointerId) return;
        if (this.drag) {
          this.drag.clientX = e.clientX;
          this.drag.clientY = e.clientY;
        } else if (this.orbiting) {
          this.rig.orbit(e.clientX - this.lastX, e.clientY - this.lastY);
        }
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      },
      { signal: sig },
    );

    const endPointer = (e: PointerEvent) => {
      this.pinch.up(e.pointerId);
      if (e.pointerId === activePointerId) {
        this.drag = null;
        this.orbiting = false;
        activePointerId = null;
      }
      if (this.pinch.count === 0) {
        this.drag = null;
        this.orbiting = false;
      }
    };

    el.addEventListener('pointerup', endPointer, { signal: sig });
    el.addEventListener('pointercancel', endPointer, { signal: sig });

    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.rig.zoom(e.deltaY > 0 ? 1.1 : 0.9);
      },
      { passive: false, signal: sig },
    );

    el.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: sig });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        const action = actionForKey(getLiveBindings(), 'geo', e.key);
        if (action === 'geo.place') {
          e.preventDefault();
          this.spawnShape('box');
        } else if (action === 'geo.tray1') this.spawnShape('sphere');
        else if (action === 'geo.tray2') this.spawnShape('plank');
        else if (action === 'geo.tray3') this.spawnEnergy();
        else if (action === 'geo.orbitLeft') this.rig.orbit(-55, 0);
        else if (action === 'geo.orbitRight') this.rig.orbit(55, 0);
      },
      { signal: sig },
    );
  }

  private stepDrag(): void {
    if (!this.drag?.active) return;
    const target = this.mouseOnPlane(this.drag.clientX, this.drag.clientY, this.drag.planeY).add(
      this.drag.offset,
    );
    target.x = THREE.MathUtils.clamp(target.x, -ARENA_HALF + 0.6, ARENA_HALF - 0.6);
    target.z = THREE.MathUtils.clamp(target.z, -ARENA_HALF + 0.6, ARENA_HALF - 0.6);
    const p = this.drag.body.translation();
    this.drag.body.setLinvel(
      {
        x: (target.x - p.x) * 12,
        y: (this.drag.planeY - p.y) * 12,
        z: (target.z - p.z) * 12,
      },
      true,
    );
    const av = this.drag.body.angvel();
    this.drag.body.setAngvel({ x: av.x * 0.8, y: av.y * 0.8, z: av.z * 0.8 }, true);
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
      this.stepDrag();
      this.world.timestep = dt;
      this.world.step();
      this.blocks.sync();
      this.emitSnapshot(false);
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
    disposeObjectTree(this.arenaGroup, this.scene, { disposeMaps: false });
    this.pipeline.dispose();
    this.world.free();
  }
}
