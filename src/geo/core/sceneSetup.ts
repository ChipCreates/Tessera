import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Quality } from './quality';
import { disposeMaterialCache, setMaxAnisotropy } from '../systems/textures';
import { disposeGeometryCache } from '../systems/blocks';

let cachedSoftwareGl: boolean | null = null;
let activePipelines = 0;

/** Detect software WebGL (SwiftShader, llvmpipe, WARP) once via GPU renderer string. */
export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    cachedSoftwareGl = true;
  }
  return cachedSoftwareGl;
}

export interface RenderPipeline {
  renderer: THREE.WebGLRenderer;
  /** Adaptive quality tiers (restored from the original Tessera Geo). */
  quality: Quality;
  composer: EffectComposer | null;
  bloom: UnrealBloomPass | null;
  isSoftwareGl: boolean;
  setBloomStrength: (strength: number) => void;
  render: (scene: THREE.Scene, camera: THREE.Camera) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

/**
 * Create a calibrated PBR WebGLRenderer with automatic software-WebGL guard,
 * immediate procedural RoomEnvironment IBL, and optional HDRI sky upgrade.
 */
export function createRenderPipeline(
  container: HTMLElement,
  scene: THREE.Scene,
  camera: THREE.Camera,
  options: {
    bloomStrength?: number;
    bloomRadius?: number;
    bloomThreshold?: number;
    exposure?: number;
    loadHdriBackground?: boolean;
    onSkyLoaded?: (tex: THREE.Texture) => void;
  } = {},
): RenderPipeline {
  const isSoftwareGl = detectSoftwareGl();
  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);

  // Context creation can fail transiently (GPU process hiccup, context
  // budget after many scene mounts). Retry once with gentler attributes
  // before giving up — Chip hit "Error creating WebGL context" entering
  // Blast in a long-lived tab (2026-12-28).
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'low-power',
      failIfMajorPerformanceCaveat: false,
    });
  }
  renderer.setSize(width, height);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = options.exposure ?? 1.08;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
  container.appendChild(renderer.domElement);

  // Immediate procedural studio environment so steel, glass & varnished wood
  // have crisp specular reflections on frame 1 even before HDRI arrives.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const fallbackEnvRT = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = fallbackEnvRT.texture;
  roomEnv.dispose();
  pmrem.dispose();

  // Upgrade to Harbor HDRI environment asynchronously if available.
  let hdriEnvRT: THREE.WebGLRenderTarget | null = null;
  let hdriRawTex: THREE.Texture | null = null;
  let disposed = false;
  activePipelines += 1;

  new RGBELoader().load(
    `${import.meta.env.BASE_URL}env/harbor_sky_1k.hdr`,
    (tex) => {
      if (disposed) {
        tex.dispose();
        return;
      }
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const pm = new THREE.PMREMGenerator(renderer);
      hdriEnvRT = pm.fromEquirectangular(tex);
      scene.environment = hdriEnvRT.texture;
      if (options.loadHdriBackground) {
        hdriRawTex = tex;
        scene.background = tex;
        scene.backgroundBlurriness = 0.35;
        scene.backgroundIntensity = 0.52;
        options.onSkyLoaded?.(tex);
      } else {
        tex.dispose();
      }
      pm.dispose();
    },
    undefined,
    () => {
      // RoomEnvironment fallback already active — stay silent.
    },
  );

  // Post-processing bloom on real GPUs with MSAA render target so beveled
  // edges stay silky smooth (plain EffectComposer bypasses canvas AA).
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (!isSoftwareGl) {
    const rt = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      options.bloomStrength ?? 0.38,
      options.bloomRadius ?? 0.45,
      options.bloomThreshold ?? 0.8,
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  // Adaptive quality (original Tessera quality.ts, wired back in the
  // 2026-12-28 merge): starts from device hints, steps down if FPS sags.
  // Software WebGL is pinned low; the pipeline owns container sizing.
  const applyContainerSize = () => {
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    renderer.setSize(w, h);
    composer?.setPixelRatio(renderer.getPixelRatio());
    composer?.setSize(w, h);
  };
  const quality = new Quality(
    renderer,
    (strength) => {
      if (bloom) bloom.strength = strength;
    },
    scene,
    {
      baseBloom: options.bloomStrength ?? 0.38,
      forceLow: isSoftwareGl,
      applySize: applyContainerSize,
    },
  );

  return {
    renderer,
    quality,
    composer,
    bloom,
    isSoftwareGl,
    setBloomStrength: (strength: number) => {
      if (bloom) bloom.strength = strength;
    },
    render: (sc: THREE.Scene, cam: THREE.Camera) => {
      quality.tick();
      if (composer) composer.render();
      else renderer.render(sc, cam);
    },
    resize: (w: number, h: number) => {
      const safeW = Math.max(w, 1);
      const safeH = Math.max(h, 1);
      renderer.setSize(safeW, safeH);
      composer?.setPixelRatio(renderer.getPixelRatio());
      composer?.setSize(safeW, safeH);
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      fallbackEnvRT.dispose();
      hdriEnvRT?.dispose();
      hdriRawTex?.dispose();
      composer?.dispose?.();
      activePipelines = Math.max(0, activePipelines - 1);
      if (activePipelines === 0) {
        disposeMaterialCache();
        disposeGeometryCache();
      }
      renderer.dispose();
      // Actually release the WebGL context: renderer.dispose() alone keeps
      // it alive, and every Blast/Tower/Geo mount creates a new one.
      // Without this, a long session exhausts Chrome's context budget and
      // entering Blast fails with "Error creating WebGL context".
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

/**
 * Software-WebGL-safe loop pacing: waits for GPU commands via fenceSync + 80ms
 * breathing room on software WebGL so UI stays responsive; uses standard rAF on GPU.
 */
export function scheduleNextFrame(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  cb: () => void,
  setTimer: (id: number, isTimeout: boolean) => void,
): void {
  if (!isSoftwareGl) {
    setTimer(requestAnimationFrame(cb), false);
    return;
  }
  const gl = renderer.getContext() as WebGL2RenderingContext | null;
  if (!gl || typeof gl.fenceSync !== 'function') {
    setTimer(window.setTimeout(cb, 80), true);
    return;
  }
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (state === gl.UNSIGNALED) {
      setTimer(window.setTimeout(poll, 5), true);
    } else {
      if (sync) gl.deleteSync(sync);
      setTimer(window.setTimeout(cb, 80), true);
    }
  };
  setTimer(window.setTimeout(poll, 5), true);
}

/** Convert pointer event client coords to NDC relative to the canvas rect. */
export function pointerToNdc(
  e: { clientX: number; clientY: number },
  el: HTMLElement,
  out: THREE.Vector2,
): THREE.Vector2 {
  const rect = el.getBoundingClientRect();
  const w = Math.max(rect.width, 1);
  const h = Math.max(rect.height, 1);
  return out.set(((e.clientX - rect.left) / w) * 2 - 1, -((e.clientY - rect.top) / h) * 2 + 1);
}
