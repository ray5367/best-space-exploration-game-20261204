// Synthesised sound effects through WebAudio — no audio files, no network.
// Everything is an oscillator blip shaped by a gain envelope. The context
// is created lazily on the first user gesture so browsers allow it.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let thrustNodes = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (muted) this.stopThrust();
      return muted;
    },
    isMuted() { return muted; },
    scanTick() { blip(880, 0.09, 'sine', 0.07, 1320); },
    scanDone() { blip(523, 0.12, 'triangle', 0.14); setTimeout(() => blip(784, 0.22, 'triangle', 0.14), 110); },
    pickup() { blip(660, 0.1, 'triangle', 0.13, 990); setTimeout(() => blip(990, 0.2, 'triangle', 0.12), 90); },
    damage() { blip(140, 0.25, 'sawtooth', 0.16, 60); },
    dock() { blip(392, 0.15, 'sine', 0.12); setTimeout(() => blip(523, 0.25, 'sine', 0.12), 130); },
    buy() { blip(784, 0.1, 'square', 0.06, 1046); },
    denied() { blip(220, 0.18, 'square', 0.07, 160); },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'triangle', 0.13), i * 140));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => blip(f, 0.4, 'sawtooth', 0.08), i * 170));
    },
    startThrust() {
      if (muted || thrustNodes) return;
      const c = ensure();
      if (!c) return;
      const osc = c.createOscillator();
      const gain = c.createGain();
      const filter = c.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.value = 52;
      filter.type = 'lowpass';
      filter.frequency.value = 240;
      gain.gain.value = 0.045;
      osc.connect(filter).connect(gain).connect(c.destination);
      osc.start();
      thrustNodes = { osc, gain };
    },
    stopThrust() {
      if (!thrustNodes) return;
      try { thrustNodes.osc.stop(); } catch { /* already stopped */ }
      thrustNodes = null;
    },
  };
}
