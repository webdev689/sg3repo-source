// A small English callsign voice for the radio. Everything is rendered here,
// including the glottal source, turbulent consonants and the filter motion.
// Phones: a father, A trap, e bed, i kit, I fleece, O law, u foot, U goose,
// ^ strut, @ schwa, R nurse, E day, Y high, W now, Q boy, H go.
// S sh, Z zh, C ch, J j, G ng, T thin, D this. ' stresses the next vowel.
const lexicon = new Map<string, string>();
const words = (
  "mac mAk mack mAk max mAks kestrel kestr@l orion @r'Y@n rook ruk echo ekH raven rEv@n " +
  'archer arCR falcon fOlk@n hawk hOk ghost gHst shadow SAdH nova nHv@ wolf wulf fox faks ' +
  'viper vYpR alpha Alf@ bravo bravH charlie CarlI delta delt@ ranger rEnJR pilot pYl@t ' +
  "commander k@m'AndR rookie rukI ember embR eagle Ig@l ace Es reaper rIpR spectre spektR " +
  'blaze blEz blade blEd knight nYt night nYt blue blU raum rWm stargrim stargrim ' +
  'vale vEl latch lAC wick wik knot nat gauge gEJ flare fler spoke spHk rivet riv@t moss mOs ' +
  'spur spR west west flit flit match mAC orbit Orbit tin tin patch pAC brass brAs cable kEb@l ' +
  'key kI hinge hinJ tread tred wire wYr clutch kl^C stitch stiC toll tHl glass glAs finch finC ' +
  'bolt bHlt piston pist@n rail rEl deck dek mill mil gate gEt clay klE spring spriG rudder r^dR ' +
  'drum dr^m leaf lIf elm elm reed rId peak pIk cricket krik@t cloud klWd trace trEs mossy mOsI ' +
  'spark spark pike pYk rain rEn slip slip copper kapR zip zip tap tAp dolly dalI string striG ' +
  'pitch piC rose rHz light lYt loft lOft jack JAk frost frOst stone stHn lucky l^kI tag tAg ' +
  'mara mar@ ivo YvH nia nI@ linn lin ada Ed@ esme ezmE hana han@ finn fin sol sHl idris idris ' +
  'anja any@ theo TIH eva Iv@ emre emrE yana yan@ silo sYlH merle mRl nelle nel luc lUk nori nOrI ' +
  'dima dIm@ abel Eb@l rae rE tali talI bram brAm otto atH mina mIn@ dev dev tyne tYn lev lev sora sOr@ ' +
  "dey dE renn ren ro rH din din marin m@r'In seo sEH nasri nasrI holt hHlt alves Alvez hale hEl " +
  'grimm grim li lI nunes nUnez bell bel gray grE das das ash AS doss dOs rao rW hayes hEz ferri ferI ' +
  "ward wOrd quill kwil lund l^nd wynn win voss vOs lake lEk bhandari b@nd'arI wren ren " +
  'ray rE xray eksrE friendly frendlI neo nIH link liGk axe Aks rock rak rookies rukIz phoenix fIniks ' +
  'hunter h^ntR axel Aks@l atlas Atl@s zeus zUs loki lHkI thor TOr luna lUn@ snake snEk falco fOlkH ' +
  'michael mYk@l daniel dAny@l matthew mATyU joshua JaSU@ alex Al@ks james JEmz chris kris ' +
  'john Jan sean SOn mike mYk sara ser@ sarah ser@ luke lUk jake JEk matt mAt david dEvid ' +
  "venn ven iles Ylz reyes rEes okafor Hk'afOr crimson krimz@n " +
  'zero zIrH one w^n two tU three TrI four fOr five fYv six siks seven sev@n eight Et nine nYn'
)
  .trim()
  .split(/\s+/);
for (let i = 0; i < words.length; i += 2) lexicon.set(words[i]!, words[i + 1]!);
const digits = ['zIrH', 'w^n', 'tU', 'TrI', 'fOr', 'fYv', 'siks', 'sev@n', 'Et', 'nYn'];
const letters = 'E bI sI dI I ef JI EC Y JE kE el em en H pI kyU ar es tI yU vI d^b@yU eks wY zI'.split(' ');
const onset: Record<string, string> = { c: 'k', q: 'k', j: 'J', x: 'ks', a: 'A', e: 'e', i: 'i', o: 'a', u: '^' };
const long: Record<string, string> = { a: 'E', e: 'I', i: 'Y', o: 'H', u: 'U' };
const chunks = new Map(
  Object.entries({
    ight: 'Yt',
    eigh: 'E',
    ough: 'H',
    tion: 'S@n',
    tch: 'C',
    dge: 'J',
    ph: 'f',
    ch: 'C',
    sh: 'S',
    th: 'T',
    wh: 'w',
    ng: 'G',
    nk: 'Gk',
    qu: 'kw',
    ck: 'k',
    ee: 'I',
    ea: 'I',
    oo: 'U',
    ai: 'E',
    ay: 'E',
    ey: 'E',
    ei: 'E',
    ou: 'W',
    ow: 'W',
    au: 'O',
    aw: 'O',
    oi: 'Q',
    oy: 'Q',
    oa: 'H',
    ar: 'ar',
    er: 'R',
    ur: 'R',
    ir: 'R',
    or: 'Or',
  }),
);

function spell(word: string) {
  if (lexicon.has(word)) return lexicon.get(word)!;
  if (/^\digit/.test(word)) return [...word].map((digit) => digits[Number(digit)]).join('|');
  if (word.length === 1 || !/[aeiouy]/.test(word))
    return [...word].map((letter) => letters[letter.charCodeAt(0) - 97]).join('|');
  let rest = word
    .replace(/^(?:kn|gn)/, 'n')
    .replace(/^wr/, 'r')
    .replace(/^ps/, 's');
  let result = '';
  while (rest) {
    const a = rest[0]!;
    let phone = '',
      skip = 1;
    for (let k = Math.min(4, rest.length); k >= 2; k--) {
      const part = chunks.get(rest.slice(0, k));
      if (part) {
        phone = part;
        skip = k;
        break;
      }
    }
    if (!phone) {
      if (rest === 'e' && result.length > 1) break;
      if (rest === 'le' && /[^aeiou]le$/.test(word)) {
        phone = '@l';
        skip = 2;
      } else if (/^c[eiy]/.test(rest)) phone = 's';
      else if (/^g[eiy]/.test(rest)) phone = 'J';
      else if (/^[aeiou][^aeiouwxy]e$/.test(rest)) phone = long[a]!;
      else if (a === 'y')
        phone = rest.length === 1 ? (/[aeiou]/.test(word) ? 'I' : 'Y') : /^[aeiou]/.test(rest.slice(1)) ? 'y' : 'i';
      else if (a === 'a' && rest.length === 1) phone = '@';
      else if (rest === 'es' && /[^scxz]es$/.test(word)) {
        phone = 'z';
        skip = 2;
      } else if (rest === 's' && /[aeiouylndg]s$/.test(word)) phone = 'z';
      else phone = onset[a] ?? a;
      if (skip === 1 && rest[1] === a && !/[aeiou]/.test(a)) skip = 2;
    }
    result += phone;
    rest = rest.slice(skip);
  }
  return result;
}

function phones(name: string) {
  const tokens = name
    .slice(0, 64)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .match(/[a-z]+|[0-9]+/g);
  const sequence = tokens?.map(spell).join('|') ?? '';
  // The local profile permits punctuation-only IDs. Match the opening
  // radio's existing fallback when there are no letters or numbers to say.
  return sequence || 'fOr';
}

// Milliseconds, F1–F3 in Hz, voice gain, relative F2 and F3 gains.
const tract: Record<string, number[]> = {
  a: [166, 770, 1140, 2500, 1, 0.73, 0.45],
  A: [177, 740, 1740, 2460, 1, 0.97, 0.68],
  e: [139, 546, 1880, 2500, 1, 1, 0.65],
  i: [120, 395, 1990, 2610, 0.91, 1.02, 0.72],
  I: [145, 287, 2320, 3020, 0.94, 1.22, 0.67],
  u: [135, 428, 1035, 2190, 0.92, 0.75, 0.41],
  U: [163, 309, 817, 2220, 0.95, 0.62, 0.28],
  O: [165, 530, 875, 2410, 1, 0.69, 0.31],
  '^': [135, 640, 1210, 2430, 1, 0.73, 0.47],
  '@': [96, 488, 1420, 2430, 0.76, 0.76, 0.51],
  R: [154, 455, 1295, 1665, 0.94, 0.69, 0.99],
  y: [76, 253, 2350, 3020, 0.53, 1.15, 0.71],
  w: [81, 265, 713, 2170, 0.62, 0.58, 0.36],
  r: [79, 365, 1205, 1555, 0.74, 0.74, 1.08],
  l: [80, 340, 1025, 2790, 0.72, 0.54, 0.7],
  m: [87, 268, 1170, 2150, 0.73, 0.19, 0.2],
  n: [87, 282, 1690, 2570, 0.68, 0.41, 0.25],
  G: [107, 273, 2050, 2450, 0.7, 0.4, 0.32],
  '|': [50, 390, 1520, 2480, 0, 0.72, 0.51],
};
const slides: Record<string, string> = { E: 'ei', Y: 'ai', W: 'au', Q: 'Oi', H: 'Ou' };
const vowels = 'aAeiIuUO^@REYWQH';
const stops = 'ptkbdgCJ';
// Place of articulation controls the release burst and formant transitions.
const hiss: Record<string, number[]> = {
  // duration, center frequency, width, noise, F2 target, F3 target
  p: [88, 1290, 950, 0.88, 995, 2150],
  b: [76, 1110, 850, 0.62, 1000, 2130],
  t: [88, 4950, 1550, 0.92, 1780, 2720],
  d: [73, 3990, 1350, 0.62, 1780, 2720],
  k: [107, 2400, 850, 1.04, 1830, 2210],
  g: [81, 2050, 700, 0.7, 1860, 2275],
  C: [137, 3070, 1170, 0.92, 1860, 2520],
  J: [122, 3040, 1170, 0.65, 1860, 2520],
  s: [114, 5080, 1600, 0.82, 1710, 2800],
  z: [97, 4440, 1520, 0.56, 1700, 2800],
  S: [128, 3110, 1150, 0.8, 1690, 2480],
  Z: [95, 2890, 1100, 0.62, 1690, 2480],
  f: [105, 3780, 2590, 0.31, 1250, 2200],
  v: [86, 3670, 2150, 0.26, 1250, 2230],
  T: [95, 4200, 2090, 0.27, 1650, 2480],
  D: [87, 4100, 2100, 0.22, 1650, 2480],
  h: [69, 1640, 1800, 0.12, 1490, 2420],
};
for (const [id, shape] of Object.entries(hiss))
  tract[id] = [shape[0]!, 310, shape[4]!, shape[5]!, 'bdgJzZvD'.includes(id) ? 0.47 : 0, 0.66, 0.44];

type Unit = { id: string; start: number; end: number; stress: number };
function gestures(code: string) {
  const parts: Unit[] = [];
  let t = 0,
    index = 0,
    primary = !code.includes("'");
  for (const id of code) {
    if (id === "'") {
      primary = true;
      continue;
    }
    const vocalic = vowels.includes(id);
    const stress = vocalic ? (primary ? 1 : index === 0 ? 0.34 : 0.09) : 0;
    if (vocalic) {
      primary = false;
      index++;
    }
    const pair = slides[id];
    const length = (pair ? 184 : (tract[id]?.[0] ?? 48)) * (vocalic ? 0.89 + 0.28 * stress : 1);
    parts.push({ id, start: t, end: t + length, stress });
    t += length;
  }
  return parts;
}

// Mirror Stargrim's voiceOf cast so a name stays in the same vocal register.
const cast = new Map<string, number[]>([
  ['Venn', [112, 0.91]],
  ['Iles', [198, 1.11]],
  ['Okafor', [143, 1.02]],
  ['Reyes', [171, 1.05]],
  ['You', [131, 0.97]],
]);
const tau = 2 * Math.PI;
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function target(id: string, closing: boolean) {
  return tract[slides[id]?.[closing ? 1 : 0] ?? id]!;
}

export function nameVoice(name: string, speaker: string, rate: number, seconds: number): Float32Array {
  const n = Math.round(rate * seconds);
  if (!Number.isFinite(n) || n < 1 || rate < 8000 || rate > 384000 || n > 12 * rate) return new Float32Array(0);
  const out = new Float32Array(n);
  const units = gestures(phones(name));
  if (!units.length) return out;
  let seed = 2166136261;
  for (let k = 0; k < speaker.length; k++) seed = Math.imul(seed ^ speaker.charCodeAt(k), 16777619);
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const [base = 130, size = 1] = cast.get(speaker) ?? [105 + random() * 121, 0.89 + random() * 0.23];
  const natural = units.at(-1)!.end,
    duration = Math.min(seconds, natural * 0.00148);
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
  const breathBase = 0.14 + 0.07 * random();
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
        amp * (source * shimmer + 0.05 * flow * jet) + breath * (jet - 0.82 * smoothAir) * (1.05 + flow);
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
  if (peak > 0) for (let i = 0; i < count; i++) out[i] = (0.67 * out[i]!) / peak;
  return out;
}
