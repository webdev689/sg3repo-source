// A reload's recording for a gun reloaded faster than it was made for: what the hands do comes sooner, and each knock
// of it is heard once, whole and at its own pitch.

/** What the recording is weighed and faded by, seconds; and the least and the most of a piece, in as many. */
const HOP_S = 0.004;
const [LEAST, MOST] = [15, 35];

/** `recording` at `pace` times its speed: cut where it is quietest, each piece begins sooner and dies away under the
 *  next. One made for a quicker gun than this is heard as it was made. */
export function quickened(
  audio: Pick<BaseAudioContext, 'createBuffer'>,
  recording: AudioBuffer,
  pace: number,
): AudioBuffer {
  if (pace <= 1.01) return recording;
  const { sampleRate } = recording;
  const from = recording.getChannelData(0);
  const { length } = from;
  const hop = Math.round(sampleRate * HOP_S);
  const power = Array.from({ length: Math.ceil(length / hop) }, (_none, index) =>
    from.subarray(index * hop, (index + 1) * hop).reduce((sum, value) => sum + value * value, 0),
  );
  const cuts = [0];
  for (let last = 0; last + MOST < power.length; cuts.push(last)) {
    const near = power.slice(last + LEAST, last + MOST);
    last += LEAST + near.indexOf(Math.min(...near));
  }
  const starts = cuts.map((cut) => Math.round((cut * hop) / pace));
  const out = audio.createBuffer(1, starts.at(-1)! + length - cuts.at(-1)! * hop, sampleRate);
  const to = out.getChannelData(0);
  for (const [index, cut] of cuts.entries()) {
    const first = cut * hop;
    // Each fades in over the hop the one before it fades out in.
    const next = cuts[index + 1];
    const end = next === undefined ? length : (next + 1) * hop;
    for (let step = 0; first + step < end; step++) {
      const rise = index ? Math.min(1, step / hop) : 1;
      const fall = next === undefined ? 1 : Math.min(1, (end - first - step) / hop);
      to[starts[index]! + step]! += from[first + step]! * rise * fall;
    }
  }
  return out;
}
