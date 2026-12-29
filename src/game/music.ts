// Tessera chiptune — original composition approved by Chip 2026-12-28 (v2 clip).
// D minor / phrygian, square lead + octave-down pulse double, galloping 16th
// square+triangle bass, kick/snare/hats, quiet pulse arp. Synthesized Web
// Audio, zero audio files. Ported faithfully from the approved offline render
// (notes, gains, decays); A section 8 bars, B section 8 bars, seamless loop.

const LEAD_A = [
  [74, 0, 77, 81, 79, 77, 76, 74], [77, 76, 74, 73, 74, 0, 69, 0],
  [70, 74, 77, 74, 75, 74, 70, 69], [73, 76, 81, 79, 77, 76, 73, 0],
  [74, 77, 81, 86, 84, 82, 81, 79], [77, 79, 81, 79, 77, 76, 74, 0],
  [79, 77, 75, 74, 70, 74, 79, 77], [76, 73, 69, 73, 76, 0, 0, 0],
];
const LEAD_B = [
  [77, 74, 70, 74, 77, 75, 74, 70], [73, 76, 81, 76, 79, 77, 76, 73],
  [74, 69, 65, 69, 74, 77, 76, 74], [74, 0, 0, 69, 77, 76, 74, 0],
  [82, 81, 79, 77, 75, 74, 70, 67], [69, 73, 76, 81, 79, 77, 76, 74],
  [77, 81, 86, 84, 82, 81, 79, 77], [76, 74, 73, 0, 69, 0, 0, 0],
];
const LEAD = [...LEAD_A, ...LEAD_B];
const ROOTS = [38, 38, 34, 33, 38, 38, 31, 33, 34, 33, 38, 38, 31, 33, 38, 33];
const THIRD = [3, 3, 4, 4, 3, 3, 3, 4, 4, 4, 3, 3, 3, 4, 3, 4];
const BASS_PAT = [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 7, 0, 12, 0, 10];
const BASE_BPM = 152;
const MAX_BPM = 172;
const STEPS_PER_LOOP = 16 * 16; // 16 bars of 16ths

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

const createMusicEngine = () => {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noiseBuf: AudioBuffer | null = null;
  let noiseHp: BiquadFilterNode | null = null;
  let pulseWave: PeriodicWave | null = null;
  const panBuses = new Map<number, AudioNode>();
  const noisePanBuses = new Map<number, AudioNode>();
  let visBound = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let nextStepTime = 0;
  let step = 0;
  let bpm = BASE_BPM;
  let targetBpm = BASE_BPM;

  let enabled = true;
  let volume = 0.7;
  let muted = false;
  let unlocked = false; // first user gesture seen (autoplay policy)

  const getPanBus = (pan: number): AudioNode => {
    if (pan === 0 || !ctx || typeof ctx.createStereoPanner !== 'function') return master!;
    const hit = panBuses.get(pan);
    if (hit) return hit;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(master!);
    panBuses.set(pan, p);
    return p;
  };

  const applyGain = (rampSec = 0.15) => {
    if (!ctx || !master) return;
    const target = enabled && !muted && !document.hidden ? volume * 0.55 : 0;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(target, ctx.currentTime, rampSec / 3);
  };

  const onVisibilityChange = () => {
    if (!ctx) return;
    if (document.hidden) {
      applyGain(0.05);
      ctx.suspend().catch(() => {});
    } else if (timer) {
      ctx.resume().catch(() => {});
      nextStepTime = Math.max(nextStepTime, ctx.currentTime + 0.06);
      applyGain();
    }
  };

  const ensure = (): AudioContext | null => {
    if (!ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      comp.connect(ctx.destination);
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(comp);
      noiseHp = ctx.createBiquadFilter();
      noiseHp.type = 'highpass';
      noiseHp.frequency.value = 5000;
      noiseHp.connect(master);
      const len = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      // 25% duty pulse wave via Fourier series
      const harmonics = 24;
      const real = new Float32Array(harmonics + 1);
      const imag = new Float32Array(harmonics + 1);
      for (let n = 1; n <= harmonics; n++) {
        real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * 0.25);
        imag[n] = (2 / (n * Math.PI)) * (1 - Math.cos(n * Math.PI * 0.25));
      }
      pulseWave = ctx.createPeriodicWave(real, imag);
      if (!visBound) {
        visBound = true;
        document.addEventListener('visibilitychange', onVisibilityChange);
      }
    }
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
    return ctx;
  };

  const envGain = (t: number, gainVal: number, dur: number, decay: number, dest: AudioNode) => {
    const g = ctx!.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gainVal, t + 0.003);
    g.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, gainVal * Math.exp(-decay * dur)),
      t + dur,
    );
    g.connect(dest);
    return g;
  };

  const note = (
    midi: number, t: number, dur: number, gainVal: number,
    kind: 'square' | 'triangle' | 'pulse', decay: number, pan = 0,
  ) => {
    const osc = ctx!.createOscillator();
    if (kind === 'pulse' && pulseWave) osc.setPeriodicWave(pulseWave);
    else osc.type = kind === 'pulse' ? 'square' : kind;
    osc.frequency.setValueAtTime(freq(midi), t);
    const g = envGain(t, gainVal, dur, decay, getPanBus(pan));
    osc.connect(g);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  const getNoiseBus = (pan: number): AudioNode => {
    if (pan === 0) return noiseHp!;
    const hit = noisePanBuses.get(pan);
    if (hit) return hit;
    const hp = ctx!.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5000;
    hp.connect(getPanBus(pan));
    noisePanBuses.set(pan, hp);
    return hp;
  };

  const noise = (t: number, dur: number, gainVal: number, decay: number, pan = 0) => {
    const src = ctx!.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const g = envGain(t, gainVal, dur, decay, getNoiseBus(pan));
    src.connect(g);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  };

  const kick = (t: number) => {
    const osc = ctx!.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(137, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.09);
    const g = envGain(t, 0.85, 0.16, 16, master!);
    osc.connect(g);
    osc.start(t);
    osc.stop(t + 0.18);
  };

  const scheduleStep = (s: number, t: number) => {
    const bar = Math.floor(s / 16) % 16;
    const six = s % 16;
    const beat = 60 / bpm;
    const sixDur = beat / 4;
    const root = ROOTS[bar];

    // Driving bass: square+triangle layered, galloping 16ths
    const acc = six % 4 === 0 ? 1.15 : 0.9;
    const bassMidi = root + BASS_PAT[six];
    note(bassMidi, t, sixDur * 0.95, 0.3 * acc, 'square', 7);
    note(bassMidi, t, sixDur * 0.95, 0.34 * acc, 'triangle', 5);

    // Quiet chord arp, pulse wave
    const tones = [root + 24, root + 24 + THIRD[bar], root + 31, root + 24 + THIRD[bar]];
    note(tones[six % 4], t, sixDur * 0.8, 0.045, 'pulse', 9, 0.12);

    // Lead + octave-down pulse double on eighth slots
    if (six % 2 === 0) {
      const m = LEAD[bar][six / 2];
      if (m) {
        note(m, t, (beat / 2) * 0.92, 0.2, 'square', 2.6);
        note(m - 12, t, (beat / 2) * 0.92, 0.085, 'pulse', 3.2);
      }
    }

    // Percussion: kick quarters, snare 2 & 4, hats 16ths, open hat bar end
    if (six % 4 === 0) {
      kick(t);
      const q = six / 4;
      if (q === 1 || q === 3) noise(t, 0.14, 0.3, 20);
    }
    noise(t, 0.035, six % 2 === 0 ? 0.1 : 0.16, 55, six % 2 === 0 ? -0.25 : 0.25);
    if (six === 15) noise(t, 0.22, 0.13, 13);
  };

  const tick = () => {
    if (!ctx) return;
    while (nextStepTime < ctx.currentTime + 0.12) {
      bpm += (targetBpm - bpm) * 0.04; // smooth tempo lift
      scheduleStep(step, nextStepTime);
      nextStepTime += 60 / bpm / 4;
      step = (step + 1) % STEPS_PER_LOOP;
    }
  };

  const start = () => {
    if (!unlocked || !enabled || muted || timer) return;
    const ac = ensure();
    if (!ac) return;
    step = 0;
    bpm = targetBpm;
    nextStepTime = ac.currentTime + 0.06;
    timer = setInterval(tick, 25);
    tick();
    applyGain();
  };

  const stop = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    applyGain(0.08);
  };

  return {
    /** Call on first user gesture; starts music if enabled. */
    unlock: () => {
      unlocked = true;
      start();
    },
    configure: (opts: { enabled?: boolean; volume?: number; muted?: boolean }) => {
      if (opts.enabled !== undefined) enabled = opts.enabled;
      if (opts.volume !== undefined) volume = Math.min(1, Math.max(0, opts.volume));
      if (opts.muted !== undefined) muted = opts.muted;
      if (enabled && !muted) start();
      else stop();
      applyGain();
    },
    /** Tempo lift with falling level: 152 at L1 → 172 cap. */
    setLevel: (level: number) => {
      targetBpm = Math.min(MAX_BPM, BASE_BPM + Math.max(0, level - 1) * 2);
    },
    isPlaying: () => timer !== null,
  };
};

export const MUSIC = createMusicEngine();
