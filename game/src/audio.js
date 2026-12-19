// WebAudio engine hum, wind rush and chimes — all synthesised, no assets.
export function createAudio() {
  let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 62;
      const sub = ctx.createOscillator(); sub.type = 'triangle'; sub.frequency.value = 31;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engine.connect(lp); sub.connect(lp); lp.connect(engineGain); engineGain.connect(ctx.destination);
      engine.start(); sub.start(); engine._sub = sub;
      // Wind: looped filtered noise, gain follows airspeed.
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      src.connect(bp); bp.connect(windGain); windGain.connect(ctx.destination);
      src.start();
    } catch { return false; }
    return true;
  }
  function tone(freq, dur, type = 'sine', vol = 0.16, when = 0) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    const t = ctx.currentTime + when;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur);
  }
  return {
    start: ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    update(p) {
      if (!ctx) return;
      const on = muted ? 0 : 1;
      engine.frequency.value = 48 + p.throttle * 74;
      if (engine._sub) engine._sub.frequency.value = 24 + p.throttle * 37;
      engineGain.gain.value += ((0.028 + p.throttle * 0.075) * on - engineGain.gain.value) * 0.12;
      windGain.gain.value += ((p.speed / 120) * 0.11 * on - windGain.gain.value) * 0.08;
    },
    ring() { tone(880, 0.35); tone(1318, 0.5, 'sine', 0.14, 0.09); },
    thud() { tone(58, 0.4, 'triangle', 0.3); },
    stall() { tone(1180, 0.14, 'square', 0.045); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, 'triangle', 0.16, i * 0.13)); },
  };
}
