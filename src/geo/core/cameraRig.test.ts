import { describe, expect, it } from 'vitest';
import { CameraRig } from './cameraRig';

describe('CameraRig', () => {
  it('initializes camera and normalizes yaw degrees to [0, 360)', () => {
    const rig = new CameraRig(1.6, -Math.PI / 2, 0.5, 20);
    expect(rig.getYawDegrees()).toBe(270);
    expect(rig.camera.aspect).toBeCloseTo(1.6, 5);
  });

  it('pulls camera distance back on portrait aspect ratios', () => {
    const wide = new CameraRig(1.6);
    wide.setDefaults(0.5, 0.5, 20, 1.5);

    const tall = new CameraRig(0.5);
    tall.setDefaults(0.5, 0.5, 20, 1.5);

    expect(tall.dist).toBeGreaterThan(wide.dist);
  });

  it('clamps orbit pitch and zoom distance within safe bounds', () => {
    const rig = new CameraRig(1.5, 0, 0.5, 20);
    rig.orbit(0, 10000);
    expect(rig.targetPitch).toBeCloseTo(1.38, 5);

    rig.orbit(0, -10000);
    expect(rig.targetPitch).toBeCloseTo(0.14, 5);

    rig.zoomImmediate(100);
    expect(rig.dist).toBeCloseTo(68, 5);

    rig.zoomImmediate(0.001);
    expect(rig.dist).toBeCloseTo(6.5, 5);
  });

  it('uses shortest-path delta in snapYaw across the -PI/+PI wrap', () => {
    const rig = new CameraRig(1.5, Math.PI - 0.1, 0.5, 20);
    rig.snapYaw(-Math.PI + 0.1);
    // Should step +0.2 rad forward, not -6.08 rad backward
    expect(rig.targetYaw - (Math.PI - 0.1)).toBeCloseTo(0.2, 5);
  });

  it('toggles top view on/off and resets cleanly', () => {
    const rig = new CameraRig(1.5, 0.6, 0.55, 19);
    rig.setDefaults(0.6, 0.55, 19, 1.5);

    expect(rig.toggleTopView()).toBe(true);
    expect(rig.targetPitch).toBeCloseTo(1.34, 5);
    expect(rig.targetYaw).toBeCloseTo(0, 5);

    expect(rig.toggleTopView()).toBe(false);
    expect(rig.targetPitch).toBeCloseTo(0.55, 5);
    expect(rig.targetYaw).toBeCloseTo(0.6, 5);

    rig.stepYaw(1.0);
    rig.reset();
    expect(rig.targetYaw).toBeCloseTo(0.6, 5);
  });

  it('damps toward target angles on step() and applies orbit velocity', () => {
    const rig = new CameraRig(1.5, 0, 0.5, 20);
    rig.stepYaw(1);
    rig.step(1 / 60);
    expect(rig.yaw).toBeGreaterThan(0);
    expect(rig.yaw).toBeLessThan(1);

    const before = rig.targetYaw;
    rig.setOrbitVelocity(0.5, 0);
    rig.step(1 / 60);
    expect(rig.targetYaw).toBeLessThan(before);
  });

  it('guards resize against zero or negative aspect ratios', () => {
    const rig = new CameraRig(1.5);
    rig.resize(0);
    expect(rig.camera.aspect).toBeCloseTo(0.1, 5);
  });
});
