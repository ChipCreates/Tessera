import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { disposeObjectTree } from './sceneUtils';

describe('disposeObjectTree', () => {
  it('removes root from scene and disposes unique geometries, materials, and maps once', () => {
    const scene = new THREE.Scene();
    const root = new THREE.Group();
    const sharedTex = new THREE.Texture();
    const sharedMat = new THREE.MeshStandardMaterial({ map: sharedTex });
    const geo1 = new THREE.BoxGeometry(1, 1, 1);
    const geo2 = new THREE.BoxGeometry(1, 1, 1);

    const texSpy = vi.spyOn(sharedTex, 'dispose');
    const matSpy = vi.spyOn(sharedMat, 'dispose');
    const geo1Spy = vi.spyOn(geo1, 'dispose');
    const geo2Spy = vi.spyOn(geo2, 'dispose');

    root.add(new THREE.Mesh(geo1, sharedMat));
    root.add(new THREE.Mesh(geo2, sharedMat));
    scene.add(root);

    disposeObjectTree(root, scene);

    expect(scene.children).toHaveLength(0);
    expect(geo1Spy).toHaveBeenCalledTimes(1);
    expect(geo2Spy).toHaveBeenCalledTimes(1);
    expect(matSpy).toHaveBeenCalledTimes(1);
    expect(texSpy).toHaveBeenCalledTimes(1);
  });

  it('skips texture disposal when disposeMaps is false', () => {
    const tex = new THREE.Texture();
    const mat = new THREE.MeshStandardMaterial({ map: tex });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const texSpy = vi.spyOn(tex, 'dispose');
    const matSpy = vi.spyOn(mat, 'dispose');

    const mesh = new THREE.Mesh(geo, mat);
    disposeObjectTree(mesh, undefined, { disposeMaps: false });

    expect(matSpy).toHaveBeenCalledTimes(1);
    expect(texSpy).not.toHaveBeenCalled();
  });

  it('handles material arrays safely', () => {
    const m1 = new THREE.MeshBasicMaterial();
    const m2 = new THREE.MeshBasicMaterial();
    const s1 = vi.spyOn(m1, 'dispose');
    const s2 = vi.spyOn(m2, 'dispose');

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [m1, m2]);
    disposeObjectTree(mesh);

    expect(s1).toHaveBeenCalledTimes(1);
    expect(s2).toHaveBeenCalledTimes(1);
  });
});
