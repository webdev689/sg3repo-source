// Standalone survey only. Generate a short bank of material sounds once, then play
// bounded voices from the mission events. Nothing streams or runs on the GPU.
import type { Contact } from './juniperCrossing.ts';
type Kind = 'wind' | 'rain' | 'engine' | 'rifle' | 'panther' | 'meerkat' | 'blast' | 'cut' | 'step' | 'mag';
const spans = {
  wind: 3,
  rain: 2.7,
  engine: 1,
  rifle: 0.59,
  panther: 0.68,
  meerkat: 1.38,
  blast: 1.85,
  cut: 0.42,
  step: 0.28,
  mag: 0.36,
};
export function sample(kind: Kind) {
  const data = new Float32Array(Math.round(24000 * spans[kind]));
  let seed = 311 + kind.length * 382;
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  const loop = kind === 'rain' || kind === 'wind' || kind === 'engine';
  const size = kind === 'blast' ? 2.92 : kind === 'meerkat' ? 2.12 : kind === 'panther' ? 1.28 : 1;
  let lo = 0,
    mid = 0,
    rustle = 0,
    peak = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / 24000,
      n = noise();
    lo += 0.021 * (n - lo);
    mid += 0.25 * (n - mid);
    rustle += 0.002 * (n - rustle);
    const pulse = (start: number, width: number) => (t < start ? 0 : Math.exp((start - t) / width));
    let v;
    if (kind === 'rain') v = (mid + (n - mid) * 0.15) * (0.71 + 3 * Math.abs(rustle));
    else if (kind === 'wind') v = (lo - rustle) * 1.5 + mid * 0.075;
    else if (kind === 'engine') {
      const phase = 2 * Math.PI * t * 31;
      v = (Math.sin(phase * 2) + Math.sin(phase * 3) * 0.5 + lo * 6 + mid * 0.46) * (0.7 + 0.24 * Math.sin(phase));
    } else if (kind === 'cut')
      v =
        (n + mid) * (0.6 * pulse(0, 0.025) + pulse(0.07, 0.008) + 0.24 * pulse(0.12, 0.055)) +
        4 * lo * pulse(0.04, 0.11);
    else if (kind === 'step') v = lo * 4 * pulse(0.012, 0.043) + mid * pulse(0, 0.085) + n * 0.32 * pulse(0.055, 0.05);
    else if (kind === 'mag')
      v =
        (mid * 2 + n) *
        (pulse(0, 0.024) + 0.3 * pulse(0.032, 0.01) + 0.62 * pulse(0.17, 0.032) + 0.6 * pulse(0.24, 0.01));
    else {
      const crack = n * pulse(0, 0.004) * 0.92 + mid * pulse(0.003, 0.022) * 1.7;
      const boom = Math.sin((510 * t + 3.2 * (1 - Math.exp(-t * 155))) / size) * 0.67 + 4.1 * lo;
      v = crack / size + boom * pulse(0.004, 0.064 * size) + (lo * 3.8 + mid * 0.21) * pulse(0.035, 0.142 * size);
      for (const gap of [0.058, 0.091, 0.183]) if (t > gap) v += data[i - Math.round(gap * 24000)]! * 0.166;
    }
    v *= Math.min(1, i / (loop ? 270 : 6), (data.length - i - 1) / (loop ? 270 : 360));
    peak = Math.max(peak, Math.abs(v));
    data[i] = v;
  }
  for (let i = 0; i < data.length; i++) data[i] = data[i]! / Math.max(0.001, peak);
  return data;
}

export function fieldSound(audio: BaseAudioContext) {
  const output = audio.createGain();
  output.gain.value = 0;
  const limiter = audio.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 6;
  output.connect(limiter).connect(audio.destination);
  const bank = new Map<Kind, AudioBuffer>();
  for (const name of Object.keys(spans) as Kind[]) {
    const pcm = sample(name);
    const clip = audio.createBuffer(1, pcm.length, 24000);
    clip.getChannelData(0).set(pcm);
    bank.set(name, clip);
  }
  let playing = 0;
  const voice = (kind: Kind, level: number, pan: number, rate: number, loop = false) => {
    const src = audio.createBufferSource(),
      stereo = audio.createStereoPanner(),
      gain = audio.createGain();
    src.buffer = bank.get(kind)!;
    src.loop = loop;
    gain.gain.value = level;
    stereo.pan.value = pan;
    src.playbackRate.value = rate;
    src.connect(stereo).connect(gain).connect(output);
    if (!loop) {
      playing++;
      src.onended = () => {
        playing--;
        src.disconnect();
        stereo.disconnect();
        gain.disconnect();
      };
    }
    src.start();
    return { pan: stereo.pan, level: gain.gain, rate: src.playbackRate };
  };
  const breeze = voice('wind', 0, -0.22, 0.84, true),
    rain = voice('rain', 0, 0.2, 1, true),
    motor = voice('engine', 0, 0, 1, true);
  let prev: Contact | undefined;
  let stride = 0;
  const silence = () => output.gain.setTargetAtTime(0, audio.currentTime, 0.016);
  return {
    silence,
    mix(s: Contact) {
      const t = audio.currentTime;
      const set = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.055);
      set(output.gain, 0.75);
      set(breeze.level, 0.054 + 0.023 * s.rain);
      const shelter = s.x > 4.18 && s.z > 21 && s.z < 29;
      set(rain.level, (shelter ? 0.041 : 0.133) * s.rain);
      const place = (x: number, z: number) => {
        const dx = x - s.x,
          dz = z - s.z;
        const d = Math.hypot(dx, dz);
        return { pan: (0.84 * (dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw))) / Math.max(d, 1), k: 1 / (1 + d * 0.093) };
      };
      let nearby = 0;
      for (const v of s.vehicles) {
        if (v[4] <= 0) continue;
        const { pan, k } = place(v[2], v[3]);
        if (k <= nearby) continue;
        nearby = k;
        set(motor.pan, pan);
        set(motor.rate, (v[0] === 'meerkat' ? 0.74 : 1) + Math.min(0.4, Math.abs(v[5]) * 0.041));
      }
      set(motor.level, nearby * 0.29);
      const one = (name: Kind, volume: number, pan = 0, priority = false) => {
        // Leave room for the player's trigger and the breaker in a dense volley.
        if (playing < (priority ? 20 : 16)) voice(name, volume, pan, 0.96 + 0.08 * ((s.time * 74) % 1));
      };
      if (prev) {
        if (s.shots > prev.shots) one('rifle', 0.81, 0, true);
        if (!s.down && s.reload > 0 && !prev.reload) one('mag', 0.27, 0, true);
        if (!s.power && prev.power) one('cut', 0.42, place(5, 25).pan, true);
        stride += Math.hypot(s.x - prev.x, s.z - prev.z);
        if (stride > 0.94) {
          stride %= 0.94;
          one('step', 0.145);
        }
        let used = 0;
        for (const [at, kind, x, z] of s.sound) {
          if (at <= prev.time + 1e-6 || used >= 5) continue;
          const { pan, k } = place(x, z);
          one(kind, (kind === 'rifle' ? 0.28 : kind === 'panther' ? 0.45 : 0.87) * k, pan);
          used++;
        }
      } else if (s.shots && s.time <= 0.1) one('rifle', 0.81, 0, true);
      prev = s;
    },
  };
}
