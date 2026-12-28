// Synthesized Web Audio sound effects shared across 2D Falling, 3D Blast,
// 3D Tower, Campaign transitions, and the Geo Sandbox — zero external files.

const createSoundEngine = () => {
  let ctx: AudioContext | null = null;
  let globalMuted = false;

  const ensure = () => {
    if (globalMuted) return null;
    if (!ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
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
    rotate: () => tone(340, 0.055, 'triangle', 0.045, 430),
    hold: () => tone(280, 0.07, 'sine', 0.045, 220),
    lock: () => tone(120, 0.08, 'triangle', 0.07, 75),
    drop: () => tone(180, 0.11, 'sawtooth', 0.05, 65),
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
    rotate3d: () => tone(370, 0.05, 'triangle', 0.04, 460),
    tip3d: () => tone(290, 0.065, 'sine', 0.045, 410),
    blastPlane: (planes = 1) => {
      tone(220, 0.22, 'sawtooth', 0.06, 95);
      tone(440, 0.2, 'triangle', 0.07, 660, 40);
      tone(554, 0.24, 'sine', 0.06, 880, 95);
      if (planes > 1) tone(659, 0.32, 'triangle', 0.075, 1046, 150);
    },
    towerDrop: () => tone(165, 0.11, 'triangle', 0.065, 95),
    stageClear: () => {
      tone(440, 0.16, 'triangle', 0.065, 440);
      tone(554.37, 0.18, 'triangle', 0.065, 554.37, 90);
      tone(659.25, 0.26, 'sine', 0.07, 880, 180);
    },
    spawn: () => tone(310, 0.045, 'sine', 0.035, 380),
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
