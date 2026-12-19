/** A 44.1 kHz decoder can floor the fractional frame for a whole 48 kHz bar.
 * Only repair the single-frame rounding case. Treat truncated data as an error. */
export function clockedBuffer(buffer: AudioBuffer, duration: number) {
  const { length, sampleRate, numberOfChannels } = buffer;
  const expected = Math.round(duration * sampleRate);
  if (length === expected) return buffer;
  if (Math.abs(length - expected) > 1) throw Error('Wrong length for timed sound: ' + duration);
  const result = new AudioBuffer({ length: expected, numberOfChannels, sampleRate });
  for (let channel = 0; channel < numberOfChannels; channel++) {
    const old = buffer.getChannelData(channel),
      pcm = result.getChannelData(channel);
    pcm.set(old.subarray(0, expected));
    if (expected > length) pcm[length] = ((old[length - 1] ?? 0) + (old[0] ?? 0)) * 0.5;
  }
  return result;
}
