import * as THREE from 'three';

/** Smoothly damped orbital camera rig for Blast 3D, Tower 3D, and Geo Sandbox. */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  yaw: number;
  pitch: number;
  dist: number;
  targetYaw: number;
  targetPitch: number;
  targetDist: number;
  readonly target = new THREE.Vector3(0, 1.5, 0);

  private defaultYaw: number;
  private defaultPitch: number;
  private defaultDist: number;
  private defaultTarget = new THREE.Vector3(0, 1.5, 0);
  private topView = false;
  private orbitVelX = 0;
  private orbitVelY = 0;

  constructor(aspect: number, yaw = 0.6, pitch = 0.55, dist = 19) {
    this.camera = new THREE.PerspectiveCamera(48, Math.max(aspect, 0.1), 0.1, 200);
    this.yaw = this.targetYaw = this.defaultYaw = yaw;
    this.pitch = this.targetPitch = this.defaultPitch = pitch;
    this.dist = this.targetDist = this.defaultDist = dist;
    this.apply();
  }

  private responsiveDist(baseDist: number, aspect: number): number {
    // On portrait phones, horizontal FOV narrows sharply — pull back so the
    // full 8x8 board / tower fits between the top HUD and bottom dock.
    if (aspect < 0.95) {
      return THREE.MathUtils.clamp(baseDist * (1.02 / Math.max(aspect, 0.46)), baseDist, 32);
    }
    return baseDist;
  }

  setDefaults(yaw: number, pitch: number, dist: number, targetY = 1.5): void {
    this.defaultYaw = yaw;
    this.defaultPitch = pitch;
    this.defaultDist = dist;
    this.topView = false;
    const fitted = this.responsiveDist(dist, this.camera.aspect);
    const portraitYOffset = this.camera.aspect < 0.85 ? -0.9 : 0;
    this.yaw = this.targetYaw = yaw;
    this.pitch = this.targetPitch = pitch;
    this.dist = this.targetDist = fitted;
    this.target.set(0, targetY + portraitYOffset, 0);
    this.defaultTarget.set(0, targetY + portraitYOffset, 0);
    this.apply();
  }

  reset(): void {
    this.topView = false;
    this.targetYaw = this.defaultYaw;
    this.targetPitch = this.defaultPitch;
    this.targetDist = this.responsiveDist(this.defaultDist, this.camera.aspect);
    this.target.copy(this.defaultTarget);
  }

  toggleTopView(): boolean {
    this.topView = !this.topView;
    if (this.topView) {
      this.targetPitch = 1.34;
      this.targetYaw = 0;
      this.targetDist = this.responsiveDist(this.defaultDist * 1.04, this.camera.aspect);
    } else {
      this.targetPitch = this.defaultPitch;
      this.targetYaw = this.defaultYaw;
      this.targetDist = this.responsiveDist(this.defaultDist, this.camera.aspect);
    }
    return this.topView;
  }

  orbit(dx: number, dy: number): void {
    this.topView = false;
    this.targetYaw -= dx * 0.008;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.008, 0.14, 1.38);
  }

  snapYaw(rad: number): void {
    this.topView = false;
    // Shortest-path angle delta so camera never spins the long way around
    const diff = Math.atan2(Math.sin(rad - this.targetYaw), Math.cos(rad - this.targetYaw));
    this.targetYaw += diff;
  }

  stepYaw(deltaRad: number): void {
    this.topView = false;
    this.targetYaw += deltaRad;
  }

  getYawDegrees(): number {
    const raw = (this.yaw * 180) / Math.PI;
    return ((Math.round(raw) % 360) + 360) % 360;
  }

  zoom(factor: number): void {
    this.targetDist = THREE.MathUtils.clamp(this.targetDist * factor, 6.5, 42);
  }

  zoomImmediate(factor: number): void {
    this.targetDist = THREE.MathUtils.clamp(this.targetDist * factor, 6.5, 42);
    this.dist = this.targetDist;
    this.apply();
  }

  setOrbitVelocity(vx: number, vy: number): void {
    this.orbitVelX = THREE.MathUtils.clamp(vx, -1, 1);
    this.orbitVelY = THREE.MathUtils.clamp(vy, -1, 1);
  }

  step(dt: number): void {
    if (this.orbitVelX !== 0 || this.orbitVelY !== 0) {
      this.topView = false;
      this.targetYaw -= this.orbitVelX * dt * 2.25;
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch + this.orbitVelY * dt * 1.75,
        0.14,
        1.38,
      );
    }
    const lambda = 14;
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, lambda, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, lambda, dt);
    this.dist = THREE.MathUtils.damp(this.dist, this.targetDist, 18, dt);
    this.apply();
  }

  apply(): void {
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist,
    );
    this.camera.lookAt(this.target);
  }

  resize(aspect: number): void {
    this.camera.aspect = Math.max(aspect, 0.1);
    this.camera.updateProjectionMatrix();
  }
}
