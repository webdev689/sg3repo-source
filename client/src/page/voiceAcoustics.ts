// The voice keeps its own send. In particular, a recording played under a direction
// follows the effects bus and never passes through a second room or radio.
import type { BlurbLine } from '../platform/messages.ts';

type Room = 'cabin' | 'cavern';
const spaces = new WeakMap<BaseAudioContext, Partial<Record<Room, AudioBuffer>>>();
const early = {
  // Seconds and pressure. The bulkheads return a short, bright double reflection.
  cabin: [
    [0.0057, 0.134],
    [0.0092, -0.096],
    [0.0148, 0.072],
    [0.021, 0.057],
    [0.0291, -0.044],
  ],
  cavern: [
    [0.026, 0.15],
    [0.0431, -0.123],
    [0.069, 0.109],
    [0.0933, 0.082],
    [0.128, -0.062],
  ],
} as const;

/** One mono impulse per space and device rate. Keep the direct arrival at sample zero
 *  so the same panner, gain, lip timing and stop envelope cover the entire voice. */
function impulse(audio: BaseAudioContext, room: Room): AudioBuffer {
  const saved = spaces.get(audio) ?? {};
  const prior = saved[room];
  if (prior) return prior;
  const rate = audio.sampleRate;
  const cave = room === 'cavern';
  const length = Math.round((cave ? 0.82 : 0.21) * rate);
  const result = audio.createBuffer(1, length, rate);
  const data = result.getChannelData(0);
  // A repeatable diffuse tail. High frequencies fade sooner than the body of the
  // reflection. Measure its energy separately from the first wall strikes.
  const first = Math.round((cave ? 0.051 : 0.012) * rate);
  const decay = Math.exp(-6.9 / (length - first));
  let state = cave ? 7547 : 9581;
  let wash = 0,
    last = 0,
    weight = 1,
    energy = 0;
  const cutoff = 1 - Math.exp((-2 * Math.PI * (cave ? 3650 : 7400)) / rate);
  for (let i = first; i < length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    wash += cutoff * (0.3 + 0.7 * weight) * (state / 2147483648 - 1 - wash);
    // Strip the low rumble from the long return.
    last += (850 / rate) * (wash - last);
    const value = (wash - last) * weight * Math.min(1, (i - first) / (0.007 * rate));
    energy += value * value;
    data[i] = value;
    weight *= decay;
  }
  const level = (cave ? 0.155 : 0.084) / Math.sqrt(energy);
  for (let i = first; i < length; i++) data[i] = data[i]! * level;
  for (const [delay, pressure] of early[room]) {
    const index = Math.round(delay * rate);
    data[index] = data[index]! + pressure;
  }
  data[0] = cave ? 0.86 : 0.91;
  saved[room] = result;
  spaces.set(audio, saved);
  return result;
}

const fraction = (value = 0) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);
/** Full cover takes 10 dB off the voice, including how much the other buses duck for it. */
export const transmission = (obstruction: number) => 10 ** (-0.5 * fraction(obstruction));
export const wallCutoff = (obstruction: number) => 17500 * (880 / 17500) ** fraction(obstruction);

// A degraded receiver loses packets. Keep some voice under the loss and add
// no noise of our own in a scripted rest. Anchor every dip to caption time so
// a late render or a seek back into a transmission catches the same packets.
function dropouts(gain: AudioParam, line: BlurbLine, loss: number, start: number, seek: number, rate: number) {
  let seed = (line.take ?? 0) + 173;
  const phrase = line.script ?? line.text;
  for (let i = 0; i < Math.min(512, phrase.length); i++) seed = Math.imul(seed, 31) + phrase.charCodeAt(i);
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  let time = 0,
    value = 1;
  const point = (moment: number, target: number) => {
    if (moment > seek) {
      if (time <= seek) gain.setValueAtTime(value + (target - value) * ((seek - time) / (moment - time)), start);
      gain.linearRampToValueAtTime(target, start + (moment - seek) / rate);
    }
    time = moment;
    value = target;
  };
  for (let dip = 0.12 + 0.13 * random(); dip < Math.min(12, line.duration); dip += 0.29 + random() * 0.49) {
    const depth = loss * (0.46 + 0.44 * random());
    const span = 0.016 + 0.057 * random();
    point(dip, 1);
    point(dip + 0.004, 1 - depth);
    point(dip + 0.009, 1 - depth * 0.48);
    point(dip + span, 1 - depth);
    point(dip + span + 0.014, 1);
  }
}

/** Only synthesized voices provide a line. Effects pass straight through. */
export function voicePath(
  audio: BaseAudioContext,
  source: AudioNode,
  out: AudioNode,
  line: BlurbLine | undefined,
  obstruction: number,
) {
  const nodes: AudioNode[] = [];
  const add = <Node extends AudioNode>(node: Node) => {
    (nodes.at(-1) ?? source).connect(node);
    nodes.push(node);
    return node;
  };
  const lowPass = (cutoff: number) => {
    const filter = add(audio.createBiquadFilter());
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(cutoff, audio.sampleRate / 2);
    filter.Q.value = -3.01;
    return filter.frequency;
  };
  const loss = line?.channel === 'radio' ? fraction(line.interference) : 0;
  if (loss) lowPass(5450 * (1890 / 5450) ** loss);
  const receiver = loss ? add(audio.createGain()).gain : null;
  const room = line?.room;
  if (room === 'helmet') {
    const shell = add(audio.createBiquadFilter());
    shell.type = 'peaking';
    shell.frequency.value = 485;
    shell.Q.value = 1.22;
    shell.gain.value = 3.5;
    lowPass(4920);
  } else if (room === 'cabin' || room === 'cavern') {
    const chamber = add(audio.createConvolver());
    chamber.normalize = false;
    chamber.buffer = impulse(audio, room);
  }
  const wall = line?.channel === 'near' ? lowPass(wallCutoff(obstruction)) : null;
  // Gate the entire chain. A resonant shell or an occlusion filter can ring
  // after the last sample, even without a room impulse or a timely onended.
  const end = nodes.length ? add(audio.createGain()).gain : null;
  (nodes.at(-1) ?? source).connect(out);
  return {
    wall,
    begin(start: number, seek: number, until: number, rate: number) {
      if (receiver && line) dropouts(receiver, line, loss, start, seek, rate);
      if (!end) return;
      const fade = room === 'cabin' || room === 'cavern' ? 0.025 : 0.006;
      const trim = room === 'helmet' ? 0.85 : 1;
      end.value = trim;
      end.setValueAtTime(trim, Math.max(start, until - fade));
      end.linearRampToValueAtTime(0, until);
    },
    disconnect() {
      for (const node of nodes) node.disconnect();
    },
  };
}
