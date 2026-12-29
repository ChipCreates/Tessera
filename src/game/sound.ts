// Synthesized Web Audio sound effects shared across 2D Falling, 3D Blast,
// 3D Tower, Campaign transitions, and the Geo Sandbox — zero external files.

const createSoundEngine = () => {
  let ctx: AudioContext | null = null;
  let globalMuted = false;
  const sampleBuffers: Partial<Record<'drop' | 'rotate', AudioBuffer>> = {};
  let noiseBuf: AudioBuffer | null = null;
  let loadingSamples = false;

  const getNoiseBuffer = (ac: AudioContext): AudioBuffer => {
    if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
    const len = Math.max(1, Math.floor(ac.sampleRate * 0.2));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    noiseBuf = buf;
    return buf;
  };

  const loadSamples = (ac: AudioContext) => {
    if (loadingSamples) return;
    loadingSamples = true;
    const files: Array<['drop' | 'rotate', string]> = [
      ['drop', `${import.meta.env.BASE_URL}sfx/drop_003.wav`],
      ['rotate', `${import.meta.env.BASE_URL}sfx/switch_002.wav`],
    ];
    for (const [key, url] of files) {
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((buf) => (buf ? ac.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) sampleBuffers[key] = decoded;
        })
        .catch(() => {
          // Synthesized fallback stays active if unavailable
        });
    }
  };

  const ensure = () => {
    if (globalMuted) return null;
    if (!ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
        loadSamples(ctx);
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const playSample = (key: 'drop' | 'rotate', gainVal: number, fallback: () => void) => {
    try {
      const ac = ensure();
      const buf = sampleBuffers[key];
      if (!ac || !buf) {
        fallback();
        return;
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      const g = ac.createGain();
      g.gain.value = gainVal;
      src.connect(g);
      g.connect(ac.destination);
      src.start(ac.currentTime);
    } catch {
      fallback();
    }
  };

  const tone = (
    freq: number,
    dur: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.06,
    slideTo: number | null = null,
    delayMs = 0,
  ) => {
    const run = () => {
      try {
        const ac = ensure();
        if (!ac) return;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ac.currentTime);
        if (slideTo) {
          osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
        }
        gain.gain.setValueAtTime(gainVal, ac.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start();
        osc.stop(ac.currentTime + dur);
      } catch {
        // Ignore audio errors on locked contexts
      }
    };
    if (delayMs > 0) setTimeout(run, delayMs);
    else run();
  };

  return {
    setMuted: (muted: boolean) => {
      globalMuted = muted;
    },
    isMuted: () => globalMuted,
    move: () => tone(210, 0.04, 'sine', 0.03),
    rotate: () => playSample('rotate', 0.45, () => tone(340, 0.055, 'triangle', 0.045, 430)),
    hold: () => tone(280, 0.07, 'sine', 0.045, 220),
    lock: () => tone(120, 0.08, 'triangle', 0.07, 75),
    drop: () => playSample('drop', 0.55, () => tone(180, 0.11, 'sawtooth', 0.05, 65)),
    clear: (lines: number) => {
      const base = lines >= 4 ? 520 : 380;
      tone(base, 0.14, 'triangle', 0.07, base * 1.45);
      tone(base * 1.25, 0.18, 'sine', 0.06, base * 1.8, 60);
      if (lines >= 4) tone(880, 0.28, 'triangle', 0.07, 1180, 120);
    },
    gameover: () => {
      tone(260, 0.22, 'sawtooth', 0.06, 150);
      tone(160, 0.35, 'sawtooth', 0.06, 70, 180);
    },
    // Cohesive 3D Blast, Tower & Geo Sandbox tactile audio
    place3d: () => {
      tone(145, 0.09, 'triangle', 0.075, 82);
      tone(290, 0.05, 'sine', 0.035, 220, 15);
    },
    rotate3d: () => playSample('rotate', 0.4, () => tone(370, 0.05, 'triangle', 0.04, 460)),
    tip3d: () => tone(290, 0.065, 'sine', 0.045, 410),
    blastPlane: (planes = 1) => {
      tone(220, 0.22, 'sawtooth', 0.06, 95);
      tone(440, 0.2, 'triangle', 0.07, 660, 40);
      tone(554, 0.24, 'sine', 0.06, 880, 95);
      if (planes > 1) tone(659, 0.32, 'triangle', 0.075, 1046, 150);
    },
    towerDrop: () => playSample('drop', 0.5, () => tone(165, 0.11, 'triangle', 0.065, 95)),
    stageClear: () => {
      tone(440, 0.16, 'triangle', 0.065, 440);
      tone(554.37, 0.18, 'triangle', 0.065, 554.37, 90);
      tone(659.25, 0.26, 'sine', 0.07, 880, 180);
    },
    spawn: () => tone(310, 0.045, 'sine', 0.035, 380),
    /** Approved material-specific impact timbres (Chip, 2026-12-29). */
    materialImpact: (
      material:
        | 'solid'
        | 'wood'
        | 'stone'
        | 'rubber'
        | 'steel'
        | 'brass'
        | 'glass'
        | 'crystal'
        | 'ceramic'
        | 'energy',
    ) => {
      try {
        const ac = ensure();
        if (!ac) return;
        const now = ac.currentTime;
        const playOsc = (
          freq: number,
          endFreq: number | null,
          dur: number,
          type: OscillatorType,
          gainVal: number,
        ) => {
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, now);
          if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
          gain.gain.setValueAtTime(gainVal, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
          osc.connect(gain);
          gain.connect(ac.destination);
          osc.start(now);
          osc.stop(now + dur + 0.01);
        };
        const playNoise = (dur: number, gainVal: number, lpFreq = 1200) => {
          const src = ac.createBufferSource();
          src.buffer = getNoiseBuffer(ac);
          const flt = ac.createBiquadFilter();
          flt.type = 'lowpass';
          flt.frequency.value = lpFreq;
          const g = ac.createGain();
          g.gain.setValueAtTime(gainVal, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
          src.connect(flt);
          flt.connect(g);
          g.connect(ac.destination);
          src.start(now, 0, Math.min(dur, src.buffer.duration));
        };

        switch (material) {
          case 'wood':
            playOsc(230, 200, 0.11, 'triangle', 0.075);
            playOsc(510, 460, 0.07, 'sine', 0.04);
            break;
          case 'stone':
            playOsc(95, 58, 0.17, 'triangle', 0.09);
            playNoise(0.08, 0.045, 700);
            break;
          case 'rubber': {
            const osc = ac.createOscillator();
            const lfo = ac.createOscillator();
            const lfoGain = ac.createGain();
            const g = ac.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(115, now);
            osc.frequency.exponentialRampToValueAtTime(195, now + 0.18);
            lfo.frequency.value = 18;
            lfoGain.gain.value = 32;
            lfo.connect(lfoGain);
            lfoGain.connect(osc.frequency);
            g.gain.setValueAtTime(0.075, now);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
            osc.connect(g);
            g.connect(ac.destination);
            osc.start(now);
            lfo.start(now);
            osc.stop(now + 0.23);
            lfo.stop(now + 0.23);
            break;
          }
          case 'steel':
            playOsc(620, null, 0.36, 'sine', 0.055);
            playOsc(1480, null, 0.3, 'triangle', 0.032);
            playOsc(2320, null, 0.22, 'sine', 0.018);
            break;
          case 'brass':
            playOsc(495, null, 0.42, 'sine', 0.058);
            playOsc(1120, null, 0.34, 'triangle', 0.03);
            playOsc(1890, null, 0.24, 'sine', 0.016);
            break;
          case 'glass':
          case 'crystal':
            playOsc(material === 'crystal' ? 2280 : 1920, null, 0.34, 'sine', 0.044);
            playOsc(material === 'crystal' ? 3420 : 2890, null, 0.26, 'sine', 0.032);
            playOsc(4120, null, 0.16, 'sine', 0.016);
            break;
          case 'ceramic':
            playOsc(1180, 1140, 0.18, 'triangle', 0.055);
            playOsc(2140, null, 0.12, 'sine', 0.03);
            break;
          case 'energy':
            playOsc(440, 650, 0.28, 'sine', 0.05);
            playOsc(880, 1020, 0.24, 'triangle', 0.028);
            break;
          default: // solid
            playOsc(145, 82, 0.11, 'triangle', 0.075);
            playOsc(290, 210, 0.05, 'sine', 0.035);
            break;
        }
      } catch {
        // Ignore audio errors on locked contexts
      }
    },
    levelUp: () => {
      tone(440, 0.14, 'triangle', 0.06, 440);
      tone(659.25, 0.16, 'triangle', 0.06, 659.25, 90);
      tone(880, 0.24, 'sine', 0.065, 1174.66, 180);
    },
    uiClick: () => tone(420, 0.03, 'sine', 0.025, 480),
  };
};

export const SFX = createSoundEngine();
export type SfxName = Exclude<keyof typeof SFX, 'setMuted' | 'isMuted'>;
