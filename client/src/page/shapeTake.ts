// The recording stays intact in the bank. These non-destructive edits move quiet lead-ins out of the way of
// movement and impact cues, and bring up the first gesture of a warning without shortening its countdown.
// Seconds removed, dB of lift, seconds held there and end of the return to the natural level.
const EDITS: Readonly<Record<string, readonly [skip: number, lift?: number, hold?: number, end?: number]>> = {
  cloth: [0, 8, 0.11, 0.23],
  rise: [0.05, 10, 0.15, 0.31],
  'move.crouch': [0.135],
  'foe.soldierStep.flats': [0, 5, 0.12, 0.21],
  fragDraw: [0, 7, 0.12, 0.23],
  fragRelease: [0.063],
  'link.open': [0.095],
  skitter: [0.164],
  'foe.skitterHurt': [0.115],
  skitterDown: [0.25],
  flickerCharge: [0, 13, 0.25, 0.76],
  flickerHurt: [0.123],
  'shrike.dive': [0.115],
  bwWindup: [0, 26, 0.14, 0.77],
  bwRage: [0.1],
  ductLeft: [0.19],
  ductRight: [0.19],
  hullFlex: [0, 6, 0.125, 0.36],
  hatchDrag: [0.427, 6, 0.115, 0.32],
  gate: [0.11],
  'drive.brake': [0.21],
  tankWake: [0.136],
  'axis.charge': [0, 7, 0.73, 1.54],
  'axis.wave': [0, 9, 0.15, 0.51],
  'air.ice': [0.343],
  'air.eruption': [0.19],
  'air.beast': [0.235],
  'air.singLow': [0.27],
  'air.singMid': [0.19],
  'air.singHigh': [0.085],
  'air.deep': [0.1],
};

export function shapeTake(
  audio: Pick<BaseAudioContext, 'createBuffer'>,
  name: string,
  source: AudioBuffer,
): AudioBuffer {
  const edit = EDITS[name];
  if (!edit) return source;
  const [skip, lift = 0, hold = 0, end = 0] = edit;
  const { sampleRate, numberOfChannels, length } = source;
  const first = Math.round(skip * sampleRate);
  if (first >= length) return source;
  const shaped = audio.createBuffer(numberOfChannels, length - first, sampleRate);
  const attack = Math.round(0.006 * sampleRate);
  const total = Math.min(shaped.length, Math.max(attack, Math.ceil(end * sampleRate)));
  for (let side = 0; side < numberOfChannels; side++) {
    const data = shaped.getChannelData(side);
    data.set(source.getChannelData(side).subarray(first));
    for (let i = 0; i < total; i++) {
      const t = i / sampleRate;
      const weight = t >= end ? 0 : t <= hold ? 1 : (end - t) / (end - hold);
      const fade = skip ? Math.min(1, i / attack) : 1;
      data[i]! *= fade * 10 ** ((lift * weight) / 20);
    }
  }
  return shaped;
}
