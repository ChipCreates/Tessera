import * as THREE from "three";

/** Orbit camera: right-drag / drag empty space to orbit, wheel to zoom. */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  yaw = 0.6;
  pitch = 0.55;
  dist = 20;
  readonly target = new THREE.Vector3(0, 1.5, 0);

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 200);
    this.update();
  }

  update(): void {
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist,
    );
    this.camera.lookAt(this.target);
  }

  orbit(dx: number, dy: number): void {
    this.yaw -= dx * 0.008;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.008, 0.12, 1.35);
    this.update();
  }

  zoom(factor: number): void {
    this.dist = THREE.MathUtils.clamp(this.dist * factor, 8, 40);
    this.update();
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
