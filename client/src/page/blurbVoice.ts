// The resident, radio portrait and recorded dialogue all share one mouth clock.
import { blurbPlan } from '../platform/blurbPlan.ts';
import type { BlurbLine } from '../platform/messages.ts';

/**
 * A wordless utterance. The same deterministic timing serves the resident, the
 * portrait and the rendered audition. The only audio input is a pressure pulse
 * and a seeded turbulence source. A speaker never changes identity by channel.
 */
export const speechRate = 48000;
const TAU = 2 * Math.PI;
const vowelModes = [
  [450, 1520, 2420, 3520], // neutral tract
  [480, 1410, 2430, 3560],
  [744, 1190, 2540, 3650],
  [403, 878, 2320, 3340],
  [356, 2110, 2790, 3640],
];
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function blurbSamples(line: BlurbLine) {
  const rate = speechRate;
  const n = Math.round(rate * (Number.isFinite(line.duration) ? Math.max(0, Math.min(12, line.duration)) : 0));
  const out = new Float32Array(n);
  if (!n || n < rate * 0.02 || !/[\p{L}\p{N}]/u.test(line.text)) return out;
  const { voice, grains, random } = blurbPlan(line);
  const { size, pitchHz, breath } = voice;
  const radio = line.channel === 'radio',
    tape = line.channel === 'recording';
  const highCut = 1 - Math.exp((-TAU * (radio ? 234 : tape ? 152 : 72)) / rate);
  const lowCut = 1 - Math.exp((-TAU * (radio ? 3570 : tape ? 5450 : 11700)) / rate);
  const poles = [94, 120, 171, 247].map((b) => Math.exp((-Math.PI * b * size) / rate));
  const weights = [0.75, 1.04, 0.77, 0.42];
  const delay1 = new Float64Array(4),
    delay2 = new Float64Array(4),
    a = new Float64Array(4);
  let energy = 0,
    voiced = 0;
  let prev = vowelModes[0]!,
    phrase = 0;
  for (const [k, grain] of grains.entries()) {
    const start = Math.max(0, Math.ceil(rate * grain.begin));
    const stop = Math.min(n, Math.floor(rate * (grain.begin + grain.length)));
    const width = stop - start;
    if (!(width >= 96)) continue;
    delay1.fill(0);
    delay2.fill(0);
    if (!k || grains[k - 1]!.end) {
      phrase = 0;
      prev = vowelModes[0]!;
    }
    const target = vowelModes[grain.vowel]!,
      next = vowelModes[grain.end ? 0 : (grains[k + 1]?.vowel ?? 0)]!;
    const bend = grain.end === '?' ? 0.24 : grain.end === '!' ? -0.15 : /[.,:;…]/.test(grain.end) ? -0.207 : -0.044;
    const fundamental = pitchHz * (1.03 + (random() - 0.5) * 0.144 - 0.018 * Math.min(6, phrase));
    const articulation = random(),
      click = articulation < 0.29,
      fricative = articulation > 0.73;
    const accent = (0.84 + 0.28 * random()) * (phrase === 0 ? 1.12 : 1);
    const closure = click ? 0.107 : fricative ? 0.14 : 0.036;
    let phase = random(),
      jitter = 1,
      cycle = 1;
    let highState = 0,
      radiation = 0,
      lowState = 0,
      lowState2 = 0,
      jet = 0,
      prevAir = 0,
      prevPulse = 0,
      smoothPulse = 0;
    let pitch = 0,
      aperture = 0,
      hiss = 0,
      voicedGain = 0;
    const detune = 1 + (random() - 0.5) * 0.082;
    const beginEnergy = energy;
    for (let i = 0; i < width; i++) {
      const t = i / width;
      if (!(i % 32)) {
        const onset = 0.43 * (1 - smooth(t / 0.35)),
          offset = 0.28 * smooth((t - 0.61) / 0.39);
        pitch = fundamental * (0.94 + 0.14 * Math.sin(2.8 * t + 0.1) + bend * smooth((t - 0.38) / 0.62));
        aperture = 0.566 + 0.041 * Math.sin(Math.PI * t) + 0.027 * (breath - 1);
        hiss = (fricative ? 0.88 : click ? 0.75 : 0.088) * (1 - smooth((t - 0.028) / (click ? 0.069 : 0.19)));
        voicedGain = smooth((t - closure) / 0.119) * (1 - 0.43 * smooth((t - 0.74) / 0.26));
        for (let j = 0; j < 4; j++) {
          const frequency =
            size * detune * (target[j]! + onset * (prev[j]! - target[j]!) + offset * (next[j]! - target[j]!));
          a[j] = 2 * poles[j]! * Math.cos((TAU * frequency) / rate);
        }
      }
      phase += (pitch * jitter) / rate;
      if (phase >= 1) {
        phase -= 1;
        jitter = 0.99 + 0.02 * random();
        cycle = 0.934 + 0.132 * random();
      }
      // Glottis opens slowly and closes quickly. Use the differentiated flow
      // as the source, then smooth the edge of the closure before the tract.
      const peak = aperture * 0.758;
      const flow =
        phase < peak
          ? 0.5 - 0.5 * Math.cos((Math.PI * phase) / peak)
          : phase < aperture
            ? Math.cos((0.5 * Math.PI * (phase - peak)) / (aperture - peak))
            : 0;
      smoothPulse += 0.55 * ((((flow - prevPulse) * rate) / fundamental) * 0.115 - smoothPulse);
      prevPulse = flow;
      const air = random() + random() - 1;
      jet += 0.47 * (air - jet);
      const source = voicedGain * (cycle * smoothPulse + 0.175 * breath * (0.21 + flow) * jet) + 0.48 * hiss * jet;
      let wave = 0;
      for (let j = 0; j < 4; j++) {
        const mode = source + a[j]! * delay1[j]! - poles[j]! * poles[j]! * delay2[j]!;
        wave += weights[j]! * (1 - poles[j]!) * (mode - delay2[j]!);
        delay2[j] = delay1[j]!;
        delay1[j] = mode;
      }
      wave += 0.106 * hiss * (jet - prevAir) + 0.015 * voicedGain * smoothPulse;
      prevAir = jet;
      // Radiation at the lips tilts energy toward upper formants.
      radiation += 0.077 * (wave - radiation);
      wave += 0.89 * (wave - radiation);
      highState += highCut * (wave - highState);
      wave -= highState;
      if (radio || tape)
        wave = Math.tanh((radio ? 6 : 3.8) * wave) / (radio ? 6 : 3.8) + (radio ? 0.0014 : 0.00064) * air;
      lowState += lowCut * (wave - lowState);
      lowState2 += lowCut * (lowState - lowState2);
      const env = smooth(i / Math.min(208, width * 0.153)) * smooth((width - i - 1) / Math.min(960, width * 0.29));
      const sample = accent * env * lowState2;
      out[i + start] = sample;
      energy += sample * sample;
    }
    if (energy > beginEnergy) voiced += width;
    prev = target;
    phrase++;
  }
  if (energy > 1e-15) {
    // Retain natural rests. Don't boost a short interjection up to utterance length.
    const gain = Math.min(0.078 * Math.sqrt(n / energy), 0.147 * Math.sqrt(voiced / energy));
    for (let i = 0; i < n; i++) {
      const x = out[i]! * gain;
      out[i] = Math.abs(x) < 0.49 ? x : Math.sign(x) * (0.49 + 0.27 * Math.tanh((Math.abs(x) - 0.49) / 0.27));
    }
  }
  return out;
}
