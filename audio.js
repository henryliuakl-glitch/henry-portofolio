// Procedural drive audio. Starts after the first gesture so browsers allow playback.
export function createAudio() {
  let ctx = null,
    master = null,
    engine = null,
    engineGain = null,
    noise = null,
    noiseGain = null,
    musicGain = null,
    started = false,
    musicTimer = 0,
    step = 0;
  const chord = [
    [196.0, 246.94, 293.66],
    [174.61, 220.0, 261.63],
    [164.81, 196.0, 246.94],
    [146.83, 185.0, 220.0],
  ];
  function ensure() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    engine.frequency.value = 62;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(master);
    engine.start();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 900;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(band);
    band.connect(noiseGain);
    noiseGain.connect(master);
    noise.start();
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.045;
    musicGain.connect(master);
  }
  function tone(freq, dur, type, gain, when = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(musicGain || master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
  function scheduleMusic() {
    if (!ctx) return;
    const notes = chord[step % chord.length];
    notes.forEach((f, i) => tone(f, 1.7, "triangle", 0.18, i * 0.02));
    tone(notes[0] / 2, 1.8, "sine", 0.16);
    if (step % 2 === 0) tone(notes[2] * 2, 0.28, "sine", 0.05, 0.4);
    step++;
  }
  return {
    start() {
      ensure();
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume();
      if (!started) {
        started = true;
        scheduleMusic();
      }
    },
    update(dt, speed, wet, inside) {
      if (!ctx || !started) return;
      const mag = Math.min(1, Math.abs(speed) / 13.9);
      engine.frequency.setTargetAtTime(58 + mag * 92 + (speed < -0.2 ? 8 : 0), ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(inside ? 0 : 0.012 + mag * 0.05, ctx.currentTime, 0.08);
      noiseGain.gain.setTargetAtTime(
        inside ? 0 : wet > 0.2 ? 0.05 : mag * 0.025,
        ctx.currentTime,
        0.1,
      );
      musicGain.gain.setTargetAtTime(inside ? 0.03 : 0.05, ctx.currentTime, 0.2);
      musicTimer += dt;
      if (musicTimer > 1.85) {
        musicTimer = 0;
        scheduleMusic();
      }
    },
    knock() {
      if (!ctx || !started) return;
      tone(140, 0.16, "square", 0.22);
      tone(90, 0.22, "sawtooth", 0.12, 0.02);
    },
    bump() {
      if (!ctx || !started) return;
      tone(180, 0.12, "triangle", 0.16);
    },
    chime() {
      if (!ctx || !started) return;
      tone(523.25, 0.18, "sine", 0.12);
      tone(659.25, 0.22, "sine", 0.1, 0.08);
    },
  };
}
