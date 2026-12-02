// APEX COAST GP — audio.js
// All sound is synthesized with WebAudio: no audio files, nothing to
// load. A sawtooth engine whose pitch follows speed, filtered noise
// for the skid and the nitrous whoosh, and short beeps for the lights
// and the finish. Everything starts on the player's first key press.

export function makeAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let noiseBuffer = null;
  let skidSrc = null;
  let skidGain = null;
  let nosSrc = null;
  let nosGain = null;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      return false;
    }
    // Shared noise buffer for skid and nitrous.
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 700;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();

    skidSrc = ctx.createBufferSource();
    skidSrc.buffer = noiseBuffer;
    skidSrc.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSrc.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(ctx.destination);
    skidSrc.start();

    nosSrc = ctx.createBufferSource();
    nosSrc.buffer = noiseBuffer;
    nosSrc.loop = true;
    const nosFilter = ctx.createBiquadFilter();
    nosFilter.type = 'highpass';
    nosFilter.frequency.value = 1200;
    nosGain = ctx.createGain();
    nosGain.gain.value = 0;
    nosSrc.connect(nosFilter);
    nosFilter.connect(nosGain);
    nosGain.connect(ctx.destination);
    nosSrc.start();
    return true;
  }

  function beep(freq, dur, vol, when = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    // Call from the first keydown / click: browsers need a gesture.
    unlock() {
      if (started) return;
      if (!ensure()) return;
      started = true;
      if (ctx.state === 'suspended') ctx.resume();
    },
    // Per-frame: engine pitch from speed, skid while drifting,
    // whoosh while the nitrous burns.
    update(speed, maxSpeed, drifting, nosActive, racing) {
      if (!ctx || !started) return;
      const sp = Math.min(1, speed / maxSpeed);
      engineOsc.frequency.setTargetAtTime(55 + sp * 165 + (nosActive ? 40 : 0), ctx.currentTime, 0.08);
      engineFilter.frequency.setTargetAtTime(500 + sp * 1600, ctx.currentTime, 0.1);
      engineGain.gain.setTargetAtTime(racing ? 0.05 + sp * 0.06 : 0.02, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, ctx.currentTime, 0.06);
      nosGain.gain.setTargetAtTime(nosActive ? 0.09 : 0, ctx.currentTime, 0.08);
    },
    light() { beep(880, 0.12, 0.16); },
    go() { beep(1320, 0.35, 0.2); },
    lap() { beep(660, 0.12, 0.14); beep(990, 0.2, 0.14, 0.12); },
    nearMiss() { beep(1180, 0.08, 0.1); },
    bump() { beep(140, 0.18, 0.2); },
    scrape() { beep(220, 0.06, 0.08); },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.3, 0.16, i * 0.14));
    },
  };
}
