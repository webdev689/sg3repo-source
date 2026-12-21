// The v6 tracks contain a sync pulse, pre-roll and two matching edges. Locate
// the pulse after browser resampling so neither encoder delay nor the pulse
// itself becomes part of the music. Each passage holds exactly eight bars.
export function passage(audio: Pick<BaseAudioContext, 'createBuffer'>, input: AudioBuffer): AudioBuffer {
  const rate = input.sampleRate;
  const left = input.getChannelData(0);
  let power = 0;
  let moment = 0;
  for (let i = 0; i < Math.round(0.14 * rate); i++) {
    const energy = (left[i] ?? 0) ** 2;
    power += energy;
    moment += i * energy;
  }
  if (!(power > 0.001)) throw Error('Missing music pilot');
  const start = Math.round(moment / power + 0.3 * rate);
  const length = Math.round(19.2 * rate);
  if (start + length > input.length) throw Error('Incomplete music passage');
  const result = audio.createBuffer(input.numberOfChannels, length, rate);
  const join = Math.floor(0.018 * rate);
  for (let channel = 0; channel < input.numberOfChannels; channel++) {
    const source = input.getChannelData(channel);
    const samples = result.getChannelData(channel);
    samples.set(source.subarray(start, start + length));
    for (let i = 0; i < join; i++) {
      const weight = 0.5 + 0.5 * Math.cos((i * Math.PI) / join);
      const index = length - 1 - i;
      samples[index] = samples[index]! + (source[start - 1 - i]! - samples[index]!) * weight;
    }
  }
  return result;
}
