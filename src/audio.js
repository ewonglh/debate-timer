/**
 * Zero-dependency Web Audio API bell / knock / chime synthesizer.
 * Designed for crisp audibility across classrooms and debate halls,
 * working completely offline in single-file HTML mode.
 */

export function createAudioEngine() {
  let audioCtx = null;

  function ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function scheduleBrassBell(ctx, startTime, volume) {
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.0001, volume), startTime);
    master.connect(ctx.destination);

    const partials = [
      { freq: 1046.5, amp: 0.55, decay: 1.15 },
      { freq: 2093.0, amp: 0.30, decay: 0.72 },
      { freq: 2816.0, amp: 0.22, decay: 0.48 },
      { freq: 4186.0, amp: 0.12, decay: 0.28 }
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(p.amp, startTime + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + p.decay);
      osc.connect(gain);
      gain.connect(master);
      osc.start(startTime);
      osc.stop(startTime + p.decay + 0.03);
    }

    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(3400, startTime);
    clickOsc.frequency.exponentialRampToValueAtTime(900, startTime + 0.025);
    clickGain.gain.setValueAtTime(0.28, startTime);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.03);
    clickOsc.connect(clickGain);
    clickGain.connect(master);
    clickOsc.start(startTime);
    clickOsc.stop(startTime + 0.035);
  }

  function scheduleTableKnock(ctx, startTime, volume) {
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.0001, volume), startTime);
    master.connect(ctx.destination);

    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(320, startTime);
    bodyOsc.frequency.exponentialRampToValueAtTime(115, startTime + 0.065);
    bodyGain.gain.setValueAtTime(0.0001, startTime);
    bodyGain.gain.linearRampToValueAtTime(0.95, startTime + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(master);
    bodyOsc.start(startTime);
    bodyOsc.stop(startTime + 0.1);

    const bufferSize = Math.floor(ctx.sampleRate * 0.04);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, startTime);
    filter.Q.setValueAtTime(1.8, startTime);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.85, startTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.04);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(master);
    noise.start(startTime);
    noise.stop(startTime + 0.045);
  }

  function scheduleSoftChime(ctx, startTime, volume) {
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.0001, volume * 0.8), startTime);
    master.connect(ctx.destination);

    const notes = [
      { freq: 880, offset: 0, decay: 0.65, amp: 0.55 },
      { freq: 1318.5, offset: 0.04, decay: 0.55, amp: 0.3 }
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, startTime + n.offset);
      gain.gain.setValueAtTime(0.0001, startTime + n.offset);
      gain.gain.exponentialRampToValueAtTime(n.amp, startTime + n.offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + n.offset + n.decay);
      osc.connect(gain);
      gain.connect(master);
      osc.start(startTime + n.offset);
      osc.stop(startTime + n.offset + n.decay + 0.03);
    }
  }

  function ring(strikes = 1, profile = 'bell', volume = 0.85) {
    const ctx = ensureContext();
    if (!ctx) return false;
    const count = Math.min(3, Math.max(1, Math.round(strikes)));
    const safeVol = Math.min(1, Math.max(0, Number(volume) || 0));
    if (safeVol <= 0) return false;

    const spacingSec = profile === 'knock' ? 0.19 : 0.28;
    const baseTime = ctx.currentTime + 0.015;

    for (let i = 0; i < count; i += 1) {
      const t = baseTime + i * spacingSec;
      if (profile === 'knock') {
        scheduleTableKnock(ctx, t, safeVol);
      } else if (profile === 'chime') {
        scheduleSoftChime(ctx, t, safeVol);
      } else {
        scheduleBrassBell(ctx, t, safeVol);
      }
    }
    return true;
  }

  return {
    unlock: ensureContext,
    ring
  };
}
