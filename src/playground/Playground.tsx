// Three.js playground foundation — lazy-loaded chunk, never in first paint.
//
// This is the seed of the locked 2026-12-22 block-blast playground design
// (docs/design/): an 8x8 volume where beveled tiles settle, on the road to
// Blast (8x8x6, full planes clear) and Tower. This pass proves the stack
// inside Tessera — scene, materials, orbit, resize, disposal — without
// implementing Blast gameplay yet.

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { TETROMINOES, PENTOMINOES } from '../game/engine';

const GRID = 8;

export default function Playground({ onClose }: { onClose: () => void }) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f17);
    scene.fog = new THREE.Fog(0x0b0f17, 18, 34);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);

    scene.add(new THREE.AmbientLight(0x93c5fd, 0.55));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(6, 12, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);
    const rim = new THREE.PointLight(0x38bdf8, 30, 30);
    rim.position.set(-7, 5, -6);
    scene.add(rim);

    // 8x8 base plate + grid — the Blast footprint.
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(GRID + 0.6, 0.35, GRID + 0.6),
      new THREE.MeshStandardMaterial({ color: 0x131926, roughness: 0.65, metalness: 0.25 }),
    );
    base.position.y = -0.18;
    base.receiveShadow = true;
    scene.add(base);
    const grid = new THREE.GridHelper(GRID, GRID, 0x38bdf8, 0x27334a);
    grid.position.y = 0.01;
    scene.add(grid);

    // Beveled-look tile: rounded-feel box via scaled geometry + edge lines.
    const tileGeo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
    const edgeGeo = new THREE.EdgesGeometry(tileGeo);
    const palette = [...TETROMINOES, ...PENTOMINOES].map((p) => p.color);

    interface FallingTile {
      group: THREE.Group;
      targetY: number;
      speed: number;
      settled: boolean;
    }
    const tiles: FallingTile[] = [];
    const heights = new Map<string, number>();
    let spawnTimer = 0;

    const spawnTile = () => {
      const gx = Math.floor(Math.random() * GRID);
      const gz = Math.floor(Math.random() * GRID);
      const key = `${gx},${gz}`;
      const level = heights.get(key) ?? 0;
      if (level >= 6) return; // the locked Blast volume is 6 layers
      heights.set(key, level + 1);
      const color = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(
        tileGeo,
        new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.12 }),
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const edges = new THREE.LineSegments(
        edgeGeo,
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28 }),
      );
      group.add(mesh, edges);
      group.position.set(gx - GRID / 2 + 0.5, 9 + Math.random() * 3, gz - GRID / 2 + 0.5);
      scene.add(group);
      tiles.push({ group, targetY: level + 0.46, speed: 0, settled: false });
    };

    // Slow auto-orbit; drag to take over.
    let azimuth = 0.7;
    let polar = 0.95;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const el = renderer.domElement;
    el.style.touchAction = 'none';
    const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; lastY = e.clientY; };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      azimuth -= (e.clientX - lastX) * 0.008;
      polar = THREE.MathUtils.clamp(polar - (e.clientY - lastY) * 0.006, 0.35, 1.35);
      lastX = e.clientX; lastY = e.clientY;
    };
    const onUp = () => { dragging = false; };
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const resize = () => {
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    const clock = new THREE.Clock();
    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      spawnTimer -= dt;
      if (spawnTimer <= 0 && tiles.length < 140) {
        spawnTile();
        spawnTimer = 0.22;
      }
      for (const t of tiles) {
        if (t.settled) continue;
        t.speed += 18 * dt; // gravity settle, as designed
        t.group.position.y -= t.speed * dt;
        if (t.group.position.y <= t.targetY) {
          t.group.position.y = t.targetY;
          t.settled = true;
        }
      }
      if (!dragging) azimuth += dt * 0.12;
      const radius = 13.5;
      camera.position.set(
        radius * Math.sin(polar) * Math.sin(azimuth),
        radius * Math.cos(polar) + 1.5,
        radius * Math.sin(polar) * Math.cos(azimuth),
      );
      camera.lookAt(0, 1.2, 0);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry.dispose();
          const mat = obj.material as THREE.Material | THREE.Material[];
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 bg-[#0b0f17] flex flex-col">
      <div className="flex items-center justify-between px-4 py-3">
        <div>
          <div className="text-sm font-extrabold tracking-tight text-white">GEO SANDBOX</div>
          <div className="text-[10px] tracking-widest uppercase text-slate-400">
            Build. Balance. Break. Play. — foundation preview
          </div>
        </div>
        <button onClick={onClose} className="btn-tactile px-3 py-1.5 rounded-lg text-xs font-bold text-slate-200">
          ✕ Close
        </button>
      </div>
      <div ref={mountRef} className="flex-1 min-h-0" />
      <div className="px-4 py-2 text-center text-[10px] text-slate-500">
        8×8 volume, tiles settling with gravity — the base the locked Blast design builds on. Drag to orbit.
      </div>
    </div>
  );
}
