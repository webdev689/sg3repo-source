// The callsign is still spoken. Keep the same throat and register as the surrounding blurb.
import { callPlan, hiss, slides, stops, tract } from '../platform/callPlan.ts';
import { voiceOf } from '../platform/blurbPlan.ts';
import { styles } from '../platform/deliveryStyle.ts';
import type { VoiceMood } from '../platform/messages.ts';
const tau = 2 * Math.PI;
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function target(id: string, closing: boolean) {
  return tract[slides[id]?.[closing ? 1 : 0] ?? id]!;
}

export function nameVoice(
  name: string,
  speaker: string,
  rate: number,
  seconds: number,
  mood: VoiceMood = 'relaxed',
): Float32Array {
  const n = Math.round(rate * seconds);
  if (!Number.isFinite(n) || n < 1 || rate < 8000 || rate > 384000 || n > 12 * rate) return new Float32Array(0);
  const out = new Float32Array(n);
  const { units, duration, natural } = callPlan(name, seconds);
  const style = styles[mood];
  if (!units.length) return out;
  let seed = 2166136261;
  for (let k = 0; k < speaker.length; k++) seed = Math.imul(seed ^ speaker.charCodeAt(k), 16777619);
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const { pitchHz, size } = voiceOf(speaker);
  const base = pitchHz * style.pitch;
  const count = Math.min(n, Math.round(rate * duration)),
    scale = natural / count;
  // The first four resonators model the vocal tract. The fifth is the
  // constriction that shapes the high-frequency noise during a consonant.
  const phase1 = new Float64Array(5),
    phase2 = new Float64Array(5),
    coeff = new Float64Array(5);
  const radius = [75, 107, 156, 265, 900].map((w) => Math.exp((-Math.PI * w * size) / rate));
  function mode(k: number, x: number) {
    const decay = radius[k]!,
      response = x + coeff[k]! * phase1[k]! - decay * decay * phase2[k]!;
    const y = (1 - decay) * (response - phase2[k]!);
    phase2[k] = phase1[k]!;
    phase1[k] = response;
    return y;
  }
  let phi = 0,
    fundamental = base,
    jitter = 1,
    shimmer = 1,
    prev = 0,
    source = 0,
    pressure = 0,
    jet = 0;
  let weight2 = 0.72,
    weight3 = 0.51,
    high = 0,
    low = 0,
    peak = 0;
  const cutHigh = 1 - Math.exp((-tau * 137) / rate),
    cutLow = 1 - Math.exp((-tau * 5950) / rate);
  const tractState = new Float64Array(7);
  const contour = (random() - 0.5) * 0.095;
  let smoothAir = 0;
  const breathBase = (0.14 + 0.07 * random()) * style.air;
  for (const [j, unit] of units.entries()) {
    const { id, start, end, stress } = unit;
    const dur = end - start;
    const from = target(id, false),
      into = target(id, true);
    const before = target(units[j - 1]?.id ?? id, true),
      after = target(units[j + 1]?.id ?? id, false);
    const noise = hiss[id],
      plosive = stops.includes(id);
    const strong = units[j - 1]?.stress ?? 0;
    const onset = plosive ? ('CJ'.includes(id) ? 0.31 : 0.49) : 0;
    if (noise) {
      radius[4] = Math.exp((-Math.PI * noise[2]!) / rate);
      coeff[4] = 2 * radius[4] * Math.cos((tau * Math.min(rate * 0.42, noise[1]! * size)) / rate);
    }
    const begin = Math.ceil(start / scale),
      finish = Math.min(count, Math.ceil(end / scale));
    let amp = 0,
      breath = 0,
      friction = 0;
    for (let i = begin; i < finish; i++) {
      const x = i * scale - start,
        t = x / dur;
      if ((i - begin) % 16 === 0) {
        // Round the articulation toward both neighbors at each boundary.
        const ease = slides[id] ? smooth((t - 0.17) / 0.68) : 0;
        for (let k = 1; k < 7; k++) {
          const a = Math.min(k === 4 ? 19 : 38, 0.44 * dur);
          const pre = 0.5 * smooth(1 - x / a),
            post = 0.5 * smooth(1 - (dur - x) / a);
          let goal = mix(from[k]!, into[k]!, ease);
          if (id === 'h' && k !== 4) goal = after[k]!;
          tractState[k] = goal * (1 - pre - post) + pre * before[k]! + post * after[k]!;
          if (k <= 3)
            tractState[k]! *= 1 + 0.008 * Math.sin(6.283 * t + 1.5 * k) + 0.018 * Math.sin((i * 17) / rate + 0.4 * k);
        }
        for (let k = 0; k < 4; k++) {
          const frequency = (k === 3 ? 3540 : tractState[k + 1]!) * size;
          coeff[k] = 2 * radius[k]! * Math.cos((tau * Math.min(rate * 0.43, frequency)) / rate);
        }
        weight2 = tractState[5]!;
        weight3 = tractState[6]!;
        const emphasis = Math.sin(Math.PI * t) * stress;
        const fraction = i / count;
        fundamental =
          base *
          (0.996 +
            0.126 * Math.sin(4.58 * fraction + contour) +
            0.112 * emphasis +
            0.053 * strong -
            0.131 * smooth((fraction - 0.6) / 0.4) +
            0.014 * Math.sin((i * 34) / rate));
        amp =
          tractState[4]! *
          (0.71 + 0.23 * emphasis) *
          (0.87 + 0.13 * Math.sin((i * 44) / rate) - 0.23 * smooth((fraction - 0.76) / 0.24));
        friction = 0;
        breath = breathBase * amp;
        if (noise) {
          const attack = Math.max(0, t - onset);
          const burst = plosive && !'CJ'.includes(id);
          const air = burst
            ? smooth(attack / 0.027) * Math.exp(-attack * 11)
            : smooth(attack / 0.12) * smooth((1 - t) / 0.15);
          friction = 0.79 * noise[3]! * air;
          if (burst) breath += 0.73 * smooth(attack / 0.025) * smooth((1 - t) / 0.23);
          if (id === 'h') breath += 0.68 * air;
        }
      }
      phi += (fundamental * jitter) / rate;
      if (phi >= 1) {
        phi--;
        jitter = 0.979 + 0.042 * random();
        shimmer = 0.83 + 0.31 * random();
      }
      // A slow opening and a quick closure generate the pressure pulse.
      const flow =
        phi < 0.415
          ? 0.5 - 0.5 * Math.cos((Math.PI * phi) / 0.415)
          : phi < 0.565
            ? Math.cos((Math.PI * (phi - 0.415)) / 0.3)
            : 0;
      source += 0.53 * (((flow - prev) * rate * 0.125) / base - source);
      prev = flow;
      const air = random() + random() - 1;
      jet += 0.46 * (air - jet);
      smoothAir += 0.08 * (air - smoothAir);
      const excitation =
        (mood === 'whispering' ? 0 : amp * (source * shimmer + 0.05 * flow * jet)) +
        breath * (jet - 0.82 * smoothAir) * (1.05 + flow);
      let output =
        mode(0, excitation) +
        weight2 * mode(1, excitation) +
        weight3 * mode(2, excitation) +
        0.37 * mode(3, excitation);
      pressure += 0.082 * (output - pressure);
      output += 0.97 * (output - pressure);
      output += friction * (0.54 * mode(4, air) + 0.045 * (air - jet));
      high += cutHigh * (output - high);
      low += cutLow * (output - high - low);
      const sample = low * smooth(i / (rate * 0.016)) * smooth((count - i - 1) / (rate * 0.023));
      out[i] = sample;
      peak = Math.max(peak, Math.abs(sample));
    }
  }
  if (peak > 0) for (let i = 0; i < count; i++) out[i] = (0.67 * Math.min(1, style.level) * out[i]!) / peak;
  return out;
}
