// Synthesized sound effects — zero external audio files.
const createSoundEngine = () => {
  let ctx: AudioContext | null = null;
  const ensure = () => {
    if (!ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  };
  const tone = (freq: number, dur: number, type: OscillatorType = "triangle", gainVal = 0.06, slideTo: number | null = null) => {
    try {
      const ac = ensure();
      if (!ac) return;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      gain.gain.setValueAtTime(gainVal, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch {}
  };
  return {
    move: () => tone(210, 0.04, "sine", 0.03),
    rotate: () => tone(340, 0.055, "triangle", 0.045, 430),
    hold: () => tone(280, 0.07, "sine", 0.045, 220),
    lock: () => tone(120, 0.08, "triangle", 0.07, 75),
    drop: () => tone(180, 0.11, "sawtooth", 0.05, 65),
    clear: (lines: number) => {
      const base = lines >= 4 ? 520 : 380;
      tone(base, 0.14, "triangle", 0.07, base * 1.45);
      setTimeout(() => tone(base * 1.25, 0.18, "sine", 0.06, base * 1.8), 60);
      if (lines >= 4) setTimeout(() => tone(880, 0.28, "triangle", 0.07, 1180), 120);
    },
    gameover: () => {
      tone(260, 0.22, "sawtooth", 0.06, 150);
      setTimeout(() => tone(160, 0.35, "sawtooth", 0.06, 70), 180);
    }
  };
};

export const SFX = createSoundEngine();
export type SfxName = keyof typeof SFX;
