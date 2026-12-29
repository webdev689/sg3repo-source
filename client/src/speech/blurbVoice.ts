// The resident, radio portrait and recorded dialogue all share one mouth clock.
import { styles } from '../platform/deliveryStyle.ts';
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
  [316, 2220, 2860, 3640],
  [485, 1340, 1710, 3390], // curled
  [564, 1850, 2500, 3560], // open front
  [423, 1830, 2560, 3600],
  [612, 1190, 2370, 3480],
  [602, 956, 2380, 3280], // rounded
  [462, 824, 2440, 3440],
  [697, 1670, 2460, 3590],
];
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function blurbSamples(line: BlurbLine) {
  const rate = speechRate;
  const n = Math.round(rate * (Number.isFinite(line.duration) ? Math.max(0, Math.min(12, line.duration)) : 0));
  const out = new Float32Array(n);
  if (!n || n < rate * 0.02 || !/[\p{L}\p{N}]/u.test(line.text)) return out;
  const { voice, grains, random } = blurbPlan(line);
  const { size, pitchHz, breath, age, rasp, resonance, nasal, precision } = voice;
  const mood = line.mood ?? 'relaxed',
    style = styles[mood];
  const whispered = mood === 'whispering';
  const tremor = 4.2 + random() * 2.3,
    vibrato = random() * TAU;
  const radio = line.channel === 'radio',
    tape = line.channel === 'recording';
  const highCut = 1 - Math.exp((-TAU * (radio ? 234 : tape ? 152 : 72)) / rate);
  const lowCut = 1 - Math.exp((-TAU * (radio ? 3570 : tape ? 5450 : 11700)) / rate);
  const poles = [94, 120, 171, 247].map((b) => Math.exp((-Math.PI * b * size) / rate));
  const weights = [0.75 * resonance, 1.04 - nasal * 0.21, 0.77, 0.42 * precision];
  const nosePole = Math.exp((-Math.PI * 103) / rate);
  const noseCoeff = 2 * nosePole * Math.cos((TAU * 287 * size) / rate);
  let phase = random(),
    cycle = 1,
    jitter = 1,
    odd = false,
    prevPulse = 0;
  let nose1 = 0,
    nose2 = 0;
  const delay1 = new Float64Array(4),
    delay2 = new Float64Array(4),
    a = new Float64Array(4);
  let energy = 0,
    voiced = 0;
  let prev = vowelModes[0]!,
    phrase = 0,
    lastPitch = pitchHz;
  for (const [k, grain] of grains.entries()) {
    const start = Math.max(0, Math.ceil(rate * grain.begin));
    const stop = Math.min(n, Math.floor(rate * (grain.begin + grain.length)));
    const width = stop - start;
    if (!(width >= 96)) continue;
    if (!grain.linked) {
      delay1.fill(0);
      delay2.fill(0);
      nose1 = nose2 = 0;
    }
    if (!k || grains[k - 1]!.end) {
      phrase = 0;
      prev = vowelModes[0]!;
    }
    const after = grains[k + 1];
    const target = vowelModes[grain.tract ?? grain.vowel]!,
      next = vowelModes[grain.glide ?? (grain.end ? 0 : (after?.tract ?? after?.vowel ?? 0))]!;
    const joins = !!after?.linked;
    const accentPeak = 0.24 + random() * 0.35;
    const lift = (grain.linked ? 0.033 : 0.083) + random() * 0.081;
    const entry = phrase === 0 ? 0.061 : 0;
    const bend = grain.end === '?' ? 0.24 : grain.end === '!' ? -0.15 : /[.,:;…]/.test(grain.end) ? -0.207 : -0.044;
    const stress = grain.stress ?? 1;
    const fundamental =
      pitchHz *
      style.pitch *
      (1 + entry + (random() - 0.5) * 0.093 + (stress - 0.94) * 0.17 - 0.022 * Math.min(6, phrase));
    const attack = grain.attack ?? 'soft';
    const stopSound = attack === 'stop',
      fricative = attack === 'hiss',
      hum = attack === 'hum';
    const accent = (0.89 + 0.18 * random()) * stress * (phrase === 0 ? 1.085 : 1);
    const closure = (stopSound ? 0.11 : fricative ? 0.16 : grain.linked ? 0.005 : 0.039) * precision;
    const duration = width / rate,
      gasp = grain.catch ? Math.min(0.085 / duration, 0.36) : 0;
    const end = grain.cut ? 0.025 : joins ? 0.017 : 0.134;
    const rough = rasp * (mood === 'injured' ? 1.85 : style.drive);
    const detune = 1 + (random() - 0.5) * 0.047;
    const beginEnergy = energy;
    const coda = grain.coda;
    const leadPitch = lastPitch;
    let prevAir = 0,
      smoothPulse = 0,
      radiation = 0,
      highState = 0,
      lowState = 0,
      lowState2 = 0;
    let jet = 0,
      airLow = 0,
      fricativeLow = 0;
    let pitch = 0,
      aperture = 0,
      hiss = 0,
      voicedGain = 0,
      aspirate = 0,
      nose = 0;
    for (let i = 0; i < width; i++) {
      const t = i / width;
      if (!(i % 32)) {
        const sec = (start + i) / rate,
          voicing = (t - gasp) / (1 - gasp);
        const shake = Math.sin(TAU * tremor * sec + vibrato) + 0.33 * Math.sin(53 * sec);
        const onset = (grain.linked ? 0.78 : hum ? 0.59 : 0.41) * (1 - smooth(voicing / 0.39));
        const offset = (grain.glide ? 0.91 : joins ? 0.37 : 0.23) * smooth((voicing - 0.48) / 0.52);
        const gesture =
          voicing < accentPeak ? smooth(voicing / accentPeak) : 1 - smooth((voicing - accentPeak) / (1 - accentPeak));
        const shape = lift * gesture * stress + bend * smooth((voicing - 0.36) / 0.64);
        pitch = fundamental * (0.985 + style.range * shape + style.shake * shake - (style.fall * (start + i)) / n);
        if (grain.linked) pitch += (leadPitch - pitch) * (1 - smooth(voicing / 0.51));
        aperture = 0.547 + 0.044 * Math.sin(Math.PI * t) + 0.08 * (age - 0.5) - 0.045 * (style.drive - 1);
        const opening =
          grain.linked && !stopSound && !fricative
            ? 0.67 + 0.33 * smooth(voicing / 0.18)
            : smooth((voicing - closure) / (0.1 / style.drive));
        const release = smooth((voicing - 0.72) / 0.28);
        voicedGain =
          opening *
          (1 - (joins ? 0.16 : coda === 'stop' || coda === 'hiss' ? 0.96 : 0.52) * release) *
          (1 + shake * style.shake * 1.85);
        if (mood === 'injured') voicedGain *= 1 - 0.38 * smooth((voicing - 0.51) / 0.22);
        // Short stop burst, sustained fricative, lip hum and diffuse aspirate have distinct envelopes.
        const releaseAt = voicing - 0.035;
        hiss = stopSound
          ? 0.95 * smooth(releaseAt / 0.024) * Math.exp(-Math.max(0, releaseAt) * 26)
          : fricative
            ? 0.74 * smooth(voicing / 0.035) * (1 - smooth((voicing - 0.1) / 0.21))
            : 0;
        if (coda === 'hiss') hiss += 0.71 * smooth((voicing - 0.7) / 0.18);
        if (coda === 'stop') hiss += 0.52 * Math.exp(-Math.abs(voicing - 0.914) * 58);
        aspirate =
          (gasp && t < gasp ? 0.38 * Math.sin((Math.PI * t) / gasp) : 0) +
          (attack === 'air' ? 0.36 * (1 - smooth(voicing / 0.29)) : 0) +
          voicedGain * (whispered ? 0.49 : 0.086 * style.air * breath * (1 + 0.75 * release));
        nose =
          nasal +
          (coda === 'nasal' ? 0.68 * smooth((voicing - 0.54) / 0.29) : 0) +
          (hum ? 0.68 * (1 - smooth(voicing / 0.38)) : 0);
        for (let j = 0; j < 4; j++) {
          const frequency =
            size * detune * (target[j]! + onset * (prev[j]! - target[j]!) + offset * (next[j]! - target[j]!));
          a[j] = 2 * poles[j]! * Math.cos((TAU * frequency) / rate);
        }
      }
      phase += (pitch * jitter) / rate;
      if (phase >= 1) {
        phase--;
        odd = !odd;
        jitter = 1 + (random() - 0.5) * (0.013 + age * 0.018 + style.shake);
        cycle = 1 + (random() - 0.5) * (0.08 + rough) + (odd ? rough : -rough) * 0.44;
      }
      const peak = aperture * 0.748;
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
      airLow += 0.097 * (air - airLow);
      fricativeLow += 0.69 * (air - fricativeLow);
      const burst = hiss * (fricative ? fricativeLow - jet : jet - airLow);
      const pulse = whispered ? 0 : voicedGain * cycle * smoothPulse;
      const source = pulse + aspirate * (jet - 0.78 * airLow) * (whispered ? 1 : 0.85 + flow) + 0.54 * burst;
      let wave = 0;
      for (let j = 0; j < 4; j++) {
        const mode = source + a[j]! * delay1[j]! - poles[j]! * poles[j]! * delay2[j]!;
        wave += weights[j]! * (1 - poles[j]!) * (mode - delay2[j]!);
        delay2[j] = delay1[j]!;
        delay1[j] = mode;
      }
      const mode = source + noseCoeff * nose1 - nosePole * nosePole * nose2;
      wave = wave * (1 - 0.52 * nose) + nose * (1 - nosePole) * (mode - nose2);
      nose2 = nose1;
      nose1 = mode;
      wave += 0.067 * burst + 0.038 * hiss * (jet - prevAir) + 0.013 * pulse;
      prevAir = jet;
      radiation += 0.077 * (wave - radiation);
      wave += 0.89 * (wave - radiation);
      highState += highCut * (wave - highState);
      wave -= highState;
      if (radio || tape)
        wave = Math.tanh((radio ? 6 : 3.8) * wave) / (radio ? 6 : 3.8) + (radio ? 0.0014 : 0.00064) * air;
      lowState += lowCut * (wave - lowState);
      lowState2 += lowCut * (lowState - lowState2);
      const env =
        smooth(i / Math.min(grain.linked ? 68 : 208, width * 0.095)) *
        smooth((width - i - 1) / Math.min(960, width * end));
      const sample = accent * env * lowState2;
      out[i + start] = sample;
      energy += sample * sample;
    }
    if (energy > beginEnergy) voiced += width;
    lastPitch = pitch;
    prev = target;
    phrase++;
  }
  if (energy > 1e-15) {
    // Retain natural rests. Don't boost a short interjection up to utterance length.
    const gain = style.level * Math.min(0.078 * Math.sqrt(n / energy), 0.147 * Math.sqrt(voiced / energy));
    for (let i = 0; i < n; i++) {
      const x = out[i]! * gain;
      out[i] = Math.abs(x) < 0.49 ? x : Math.sign(x) * (0.49 + 0.27 * Math.tanh((Math.abs(x) - 0.49) / 0.27));
    }
  }
  return out;
}
