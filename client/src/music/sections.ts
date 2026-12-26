// The album's own sections, as its studio's `score_voices.cpp` plays them and the Iron Vow's theme
// (tools/stargrim/vesselTheme.cjs.in) after it: several players, each with a seat, a pitch and a vibrato of its own,
// and a tone that opens as the note swells.
import {
  type Chance,
  chanceOf,
  close,
  RATE,
  scale,
  seedOf,
  silence,
  smooth,
  type Stereo,
  strength,
  TAU,
} from './sound.ts';

interface Section {
  readonly players: number;
  /** Seconds until it speaks, and that it rings on. */
  readonly attack: number;
  readonly release: number;
  /** How far apart they sit, and how far out of tune and how wide their vibrato is, cents. */
  readonly width: number;
  readonly cents: number;
  readonly waver: number;
  /** How high its dark and its bright sound reach, hertz. */
  readonly dark: number;
  readonly bright: number;
}
// prettier-ignore
export const SECTIONS = {
  strings: { players: 7, attack: 0.32, release: 0.53, width: 0.39, cents: 11, waver: 7, dark: 1160, bright: 3560 },
  horn: { players: 3, attack: 0.155, release: 0.27, width: 0.21, cents: 6, waver: 3, dark: 585, bright: 1910 },
  choir: { players: 8, attack: 0.46, release: 0.86, width: 0.58, cents: 14, waver: 10, dark: 1800, bright: 3400 },
  brass: { players: 4, attack: 0.084, release: 0.16, width: 0.32, cents: 7, waver: 2, dark: 550, bright: 1630 },
  bow: { players: 4, attack: 0.027, release: 0.086, width: 0.25, cents: 8, waver: 3, dark: 920, bright: 3480 },
  sub: { players: 1, attack: 0.118, release: 0.34, width: 0.02, cents: 0.5, waver: 0, dark: 190, bright: 360 },
  cello: { players: 2, attack: 0.165, release: 0.245, width: 0.16, cents: 3, waver: 8, dark: 976, bright: 3150 },
  bass: { players: 6, attack: 1, release: 1.7, width: 0.42, cents: 12, waver: 3, dark: 520, bright: 1500 },
  breath: { players: 2, attack: 0.115, release: 0.16, width: 0.08, cents: 3, waver: 4, dark: 900, bright: 2700 },
} as const satisfies Record<string, Section>;
export type SectionName = keyof typeof SECTIONS;

const bump = (pitch: number, middle: number, width: number) => 1 / (1 + ((pitch - middle) / width) ** 2);
/** How strong the partial `n`, at `pitch`, is in a section's body. */
function partial(kind: SectionName, n: number, pitch: number, tone: number, chance: Chance): number {
  switch (kind) {
    case 'breath': {
      const bore = bump(pitch, 1220, 420) + 0.42 * bump(pitch, 2350, 360);
      return n === 1 ? 1 : (0.38 + 0.77 * bore) / n ** 1.54;
    }
    case 'sub':
      return [0, 1, 0.58, 0.26, 0.12, 0.06][n] ?? 0;
    case 'choir': {
      const vowel = 0.126 + 1.1 * bump(pitch, 540, 105) + 0.84 * bump(pitch, 915, 195) + 0.25 * bump(pitch, 2420, 312);
      return vowel / n ** 0.79 + (n === 1 ? 0.15 : 0);
    }
    case 'horn':
    case 'brass': {
      const form = kind === 'horn' ? 758 : 484,
        body = 0.5 + 1.4 * bump(pitch, form, form * 0.67) + 0.54 * bump(pitch, form * 2.1, 300);
      // The horn keeps its round fundamental on soft entries. Brass retains the biting second partial.
      return (body / n ** (kind === 'horn' ? 1.04 : 0.91)) * (n === 2 ? 1.13 : 1) + (n === 1 ? 0.39 : 0);
    }
    case 'strings':
    case 'bow':
    case 'bass':
    case 'cello': {
      const body = tone < 170 ? 1 : 1.27,
        wood =
          0.26 +
          1.35 * bump(pitch, 278 * body, 73) +
          0.66 * bump(pitch, 455 * body, 74) +
          1.2 * bump(pitch, 577 * body, 170) +
          0.79 * bump(pitch, 1030 * body, 235) +
          0.52 * bump(pitch, 2260 * body, 525),
        bowed = Math.abs(Math.sin(Math.PI * n * (0.143 + 0.008 * (2 * chance() - 1))));
      return ((0.56 + 0.44 * wood) * bowed) / n ** 1.14 + (n === 1 ? 0.26 : 0);
    }
  }
}

const TABLE = 2048;
/** Each wave's partials: its number, its weight in the soft sound and in the loud, and where it starts. */
type Mode = readonly [n: number, soft: number, loud: number, phase: number];
/** One turn of a wave, soft and loud, as loud as each other. */
function turns(modes: readonly Mode[]): Stereo {
  const [soft, loud] = silence(TABLE + 1);
  for (const [n, weak, strong, phase] of modes) {
    let [now, before] = [Math.sin(phase), Math.sin(phase - (TAU * n) / TABLE)];
    const step = 2 * Math.cos((TAU * n) / TABLE);
    for (let i = 0; i < TABLE; i++) {
      soft[i]! += now * weak;
      loud[i]! += now * strong;
      [now, before] = [step * now - before, now];
    }
  }
  for (const wave of [soft, loud]) {
    scale([wave], 1 / strength([wave], TABLE));
    wave[TABLE] = wave[0]!;
  }
  return [soft, loud];
}

/** Each player's own two waves for a note, kept: the same player says it the same way each time. */
const WAVES = new Map<string, Stereo>();
/** No more than these are kept, 16 KB each. */
const MOST = 1200;
function wavesOf(kind: SectionName, tone: number, seat: number): Stereo {
  const key = `${kind}:${Math.round(tone * 10)}:${seat}`,
    known = WAVES.get(key);
  if (known) return known;
  const { dark, bright } = SECTIONS[kind],
    chance = chanceOf(seedOf(seat, key)),
    modes: Mode[] = [];
  for (let i = 0; i < 4; i++) chance();
  const throat = kind === 'choir' ? 0.83 + 0.34 * chance() : 0.96 + 0.08 * chance();
  for (let n = 1; n <= Math.min(92, Math.floor((0.46 * RATE) / tone)); n++) {
    const pitch = tone * n * throat,
      phase = (2 * chance() - 1) * (kind === 'horn' ? 0.55 : 1.6),
      weight = partial(kind, n, pitch, tone, chance) * (0.87 + 0.26 * chance());
    modes.push([n, weight * Math.exp(-pitch / dark), weight * Math.exp(-pitch / bright), phase]);
  }
  if (WAVES.size >= MOST) WAVES.clear();
  const made = turns(modes);
  WAVES.set(key, made);
  return made;
}

/** How far a player leans into the note, how much of the note is spoken, and how bright it is, `now` seconds in. */
function gesture(kind: SectionName, now: number, held: number, swell: number, phases: readonly [number, number]) {
  const start = Math.min(1, now / held),
    accent = Math.exp(-now * 9),
    blown = kind === 'horn' || kind === 'brass';
  let level =
      0.69 + 0.29 * (0.55 + 0.45 * Math.cos(TAU * (0.74 * start + 0.51))) + 0.055 * Math.sin(phases[1] + 3 * now),
    press =
      0.5 + swell * (start - 0.39) + 0.13 * Math.sin(2.9 * now + phases[1]) + 0.08 * Math.sin(0.63 * now + phases[0]);
  press = Math.min(1, Math.max(0, press));
  if (kind === 'bow') {
    level = (0.42 + 0.78 * Math.exp(-start * 3.7)) * (1 - 0.4 * start);
    press = 0.26 + 0.73 * Math.exp(-12 * now);
  }
  if (blown) {
    const push = 0.5 - 0.5 * Math.cos(TAU * (0.97 * start + 0.05));
    level = 0.65 + 0.35 * push + (kind === 'horn' ? 0.1 : 0.27) * accent;
    press *= 0.44 + 0.56 * push;
  }
  if (kind === 'sub') level = 0.99;
  if (kind === 'choir') press *= 0.6;
  if (kind === 'strings' || kind === 'cello') {
    const bow = Math.sin(phases[0] + 4.3 * now + 0.5 * Math.sin(now * 1.72));
    press *= 0.71 + 0.12 * bow;
    level *= 0.97 + 0.03 * bow;
  }
  if (kind === 'brass') press = Math.min(1, press + 0.53 * accent);
  return { press, level: level * (1 + swell * 0.35 * (2 * start - 1)) };
}

/** How often a player's bow, breath and pitch are set anew, samples. */
const BLOCK = 32;
/** The rush of a bow or a breath, soft-topped, which every player takes a stretch of: a second of it. */
const HUSH = 2 ** 15;
let hush: Float32Array | undefined;
function rush(): Float32Array {
  if (hush) return hush;
  const chance = chanceOf(0x5e55);
  hush = new Float32Array(HUSH);
  let breath = 0;
  for (let i = 0; i < HUSH; i++) hush[i] = breath = 0.76 * breath + 0.24 * (2 * chance() - 1);
  return hush;
}
/** A section's note at `tone` hertz, `held` seconds before it is let go, growing by `swell` as it is held. */
export function section(
  kind: SectionName,
  tone: number,
  held: number,
  swell: number,
  pan: number,
  chance: Chance,
  fromPitch?: number,
): Stereo {
  const { players, attack, release, width, cents, waver } = SECTIONS[kind],
    joined = fromPitch !== undefined,
    toneShift =
      Math.max(-4, Math.min(4, fromPitch ?? 0)) *
      (kind === 'cello' ? 0.012 : kind === 'horn' || kind === 'brass' ? 0.004 : 0.006),
    total = held + release,
    out = silence(Math.round(total * RATE)),
    [left, right] = out,
    blown = kind === 'horn' || kind === 'brass',
    air = kind === 'breath' ? 0.089 : kind === 'bow' ? 0.053 : 0.019,
    breath = rush();
  for (let seat = 0; seat < players; seat++) {
    const tuned = tone * 2 ** ((cents * (2 * chance() - 1)) / 1200),
      place = Math.min(0.94, Math.max(-0.94, pan + width * ((2 * (seat + 0.3 + 0.4 * chance())) / players - 1))),
      [toLeft, toRight] = [Math.sqrt((1 - place) / players), Math.sqrt((1 + place) / players)],
      [rate, ...phases] = [4.1 + 1.7 * chance(), TAU * chance(), TAU * chance()] as const,
      start = chance() * Math.min(0.035, held * 0.063),
      rise = Math.min(attack * (0.76 + 0.64 * chance()) * (joined ? 0.33 : 1), held * 0.31),
      scoop = (joined ? toneShift : blown ? -0.0065 : -0.003) * (0.83 + 0.34 * chance()),
      depth = (0.6 + 0.65 * chance()) * waver * 0.0005776,
      [soft, loud] = wavesOf(kind, tone, seat),
      pace = (tuned * TABLE) / RATE;
    const from = Math.floor(chance() * HUSH);
    let [spot, press, speed, power] = [chance() * TABLE, 0, pace, 0];
    for (let i = 0; i < left.length; i += BLOCK) {
      const block = Math.min(BLOCK, left.length - i),
        now = (i + block) / RATE - start;
      let [press1, speed1, power1] = [0, pace, 0];
      if (now > 0) {
        const { press: leant, level } = gesture(kind, now, held, swell, phases),
          swing = Math.sin(phases[0] + TAU * rate * now + 0.31 * Math.sin(3 * now)) * (1 - Math.exp(-4.1 * now)),
          bent = depth * (swing + 0.25 * Math.sin(5.6 * now + phases[1])) + scoop * Math.exp(-now * 21);
        // A bow or breath relaxes before the note dies, leaving the body of the instrument to ring.
        press1 = leant * (1 - 0.8 * smooth((now - held * 0.84) / release));
        speed1 = pace * (1 + bent);
        const releaseAt = smooth((total - now - start) / release);
        power1 = level * smooth(now / rise) * releaseAt;
      }
      const byPress = (press1 - press) / block,
        bySpeed = (speed1 - speed) / block,
        byPower = (power1 - power) / block;
      for (let k = i; k < i + block; k++) {
        press += byPress;
        speed += bySpeed;
        power += byPower;
        const n = spot | 0,
          part = spot - n,
          dull = soft[n]! + (soft[n + 1]! - soft[n]!) * part,
          open = loud[n]! + (loud[n + 1]! - loud[n]!) * part;
        spot += speed;
        if (spot >= TABLE) spot -= TABLE;
        const value = (dull + (open - dull) * press + breath[(from + k) & (HUSH - 1)]! * air) * power;
        left[k]! += value * toLeft;
        right[k]! += value * toRight;
      }
    }
  }
  return close(scale(out, 0.848 / Math.min(1.4, Math.max(0.63, strength(out)))), 0.02);
}
