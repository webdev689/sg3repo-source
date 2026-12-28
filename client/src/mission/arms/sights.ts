// One live sight on the current receiver. A weapon owns its mount and silhouette, the fitting
// selects its optical power, and the projected mark is independently interchangeable.
import { FOUNDRY_MODELS, type Foundry, type WeaponSkin } from '../../../../shared/armory.ts';
import { skinned } from '../../platform/armory.ts';
import { hex, mix } from '../keel/ink.ts';
import type { Point } from '../render/g.ts';
import { type FieldFinish, lensWater, SHADE, shadeOn } from './fieldFinish.ts';
import type { Firearm } from './firearmAtlas.ts';
import type { Firing } from './firearmMotion.ts';
import { sightMotion } from './sightMotion.ts';
import { arc, dark, face, line, mark, projection, type Mark, type Pen, type SightOptions } from './reflex.ts';
export type { SightOptions };
type Weapon = (typeof FOUNDRY_MODELS)[Foundry][number];
type Kind = 'iron' | 'projection' | 'reflex' | 'optic' | 'scope';
export interface Sight {
  weapon: string;
  maker: Foundry;
  kind: Kind;
  mount: number;
  width: number;
  mark: Mark;
  radius: number;
}
const metal = {
  Crimson: {
    shade: '#202832',
    mid: '#46535f',
    light: '#94a6ae',
    trim: '#c83641',
    lamp: '#ff7256',
    glass: '#ce665a16',
    foot: [45, 46],
  },
  Jovian: {
    shade: '#21233a',
    mid: '#515674',
    light: '#a0afd0',
    trim: '#365dea',
    lamp: '#82d7ff',
    glass: '#4494cb1c',
    foot: [45, 40],
  },
  Saturnian: {
    shade: '#162425',
    mid: '#46595a',
    light: '#a2b4af',
    trim: '#128e75',
    lamp: '#61ffbf',
    glass: '#47bc9b14',
    foot: [39, 33],
  },
  Dorset: {
    shade: '#20293f',
    mid: '#455672',
    light: '#90a1b8',
    trim: '#826ca0',
    lamp: '#d3bbee',
    glass: '#a383cf17',
    foot: [35, 45],
  },
} as const;
type Finish = Record<'shade' | 'mid' | 'light' | 'trim' | 'lamp' | 'glass', string> & {
  foot: readonly [number, number];
};
// Integral irons take the receiver finish. Purchased optics keep their own anodizing.
const finishes = new Map<string, Finish>();
function coated(maker: Foundry, skin: WeaponSkin) {
  const key = maker + skin;
  const cached = finishes.get(key);
  if (cached) return cached;
  const m = metal[maker];
  const tint = (hex: string) => {
    const pixel = skinned(parseInt(hex.slice(5) + hex.slice(3, 5) + hex.slice(1, 3), 16), skin);
    return '#' + [0, 8, 16].map((shift) => ((pixel >>> shift) & 255).toString(16).padStart(2, '0')).join('');
  };
  const result = { ...m, shade: tint(m.shade), mid: tint(m.mid), light: tint(m.light), trim: tint(m.trim) };
  finishes.set(key, result);
  return result;
}
/** The metal of a sight in the light its gun stands in: shaded, then coloured by the lamp, as the gun's own plate is.
 *  The glass, the lamp and the mark keep their own. */
function inLight(m: Finish, shade: number, light: Point | undefined): Finish {
  const peak = light ? Math.max(...light) : 0;
  if (!shade && peak < 0.018) return m;
  const lamp = light ? hex(light.map((v) => (255 * v) / (peak || 1))) : SHADE;
  const on = (part: string) => mix(mix(part, SHADE, shade), lamp, 0.16 * peak);
  return { ...m, shade: on(m.shade), mid: on(m.mid), light: on(m.light), trim: on(m.trim) };
}

// Receiver datums on the authored ADS camera, never a crop from a held or inventory view.
// The width is the outside of the iron gate or the clear radius of a peep sight.
const stations = {
  Claret: [77, 21],
  Sanguine: [77, 22],
  Rouge: [72, 16],
  Insurgent: [77, 20],
  Carmine: [0, 0],
  Horizon: [85, 34],
  Firmament: [85, 35],
  Oracle: [85, 32],
  Warden: [85, 36],
  Undertow: [0, 0],
  Furrow: [80, 23],
  Thresher: [80, 24],
  Solstice: [80, 21],
  Sickle: [80, 25],
  Equinox: [0, 0],
  Sentry: [73, 11],
  Barrage: [60, 7],
  Longwatch: [0, 0],
  Breacher: [72, 16],
  Marshal: [0, 0],
} as const satisfies Record<Weapon, readonly [number, number]>;
const makers = new Map<string, Foundry>();
for (const key of Object.keys(FOUNDRY_MODELS) as Foundry[])
  for (const name of FOUNDRY_MODELS[key]) makers.set(name, key);

export function sightFor(
  weapon: string,
  view: Pick<Firearm, 'turns' | 'zoom' | 'glass'>,
  stock: boolean,
): Sight | undefined {
  const maker = makers.get(weapon);
  if (!maker) return;
  const [mount, width] = stations[weapon as Weapon];
  const kind = view.glass
    ? 'scope'
    : view.zoom >= 1.5
      ? 'optic'
      : !stock
        ? 'reflex'
        : view.turns
          ? 'projection'
          : 'iron';
  const pattern: Record<Foundry, Mark> = { Crimson: 'chevron', Jovian: 'point', Saturnian: 'fork', Dorset: 'cross' };
  const style = kind === 'reflex' ? 'fork' : kind === 'optic' || kind === 'scope' ? pattern[maker] : 'point';
  return { weapon, maker, kind, mount, width, mark: style, radius: view.glass?.[0] ?? 0 };
}

function mountBlock(g: Pen, m: Finish, y: number, w: number) {
  face(g, dark, -w + 3, y - 7, w - 3, y - 7, w, y - 4, w, y + 1, -w, y + 1, -w, y - 4);
  face(g, m.mid, -w + 1, y - 4, -w + 3, y - 6, w - 3, y - 6, w - 1, y - 4, w - 1, y, -w + 1, y);
  face(g, m.shade, -w + 1, y, -w + 1, y - 1.7, w - 4, y - 1.7, w - 1, y - 4, w - 1, y);
  line(g, m.light, 0.78, -w + 1, y - 3.9, -w + 3, y - 5.7, w - 3, y - 5.7);
  line(g, dark, 2, -w * 0.52, y - 3.1, w * 0.52, y - 3.1);
  line(g, m.trim, 0.8, -w * 0.44, y - 3.1, w * 0.44, y - 3.1);
}

function iron(g: Pen, s: Sight, m: Finish) {
  const w = s.width,
    h = s.mount - 54;
  // The front blade, the two lit inserts and the rear gate all share one bore.
  const floor = s.maker === 'Dorset' ? Math.max(h, w + 3) : h;
  face(g, dark, -1.15, 0, 1.15, 0, 1.35, 6, 6.5, 11, 8, floor, -8, floor, -6.5, 11, -1.35, 6);
  face(g, m.mid, -1, 6, 1, 6, 5.5, 11, -5.5, 11);
  line(g, m.light, 0.6, -5.4, 10.7, -1, 6, 1, 6);
  if (s.maker === 'Dorset') {
    if (s.weapon !== 'Barrage') mountBlock(g, m, h, s.weapon === 'Sentry' ? 18 : 13);
    arc(g, dark, w + 1.7, 4.8);
    arc(g, m.mid, w + 1.7, 2.7);
    arc(g, m.light, w + 2.8, 0.8, 2.8, 5.3);
    arc(g, m.shade, w + 1.1, 1.2, -0.5, 1.3);
    for (const dir of [-1, 1]) line(g, m.lamp, 0.9, dir * w, 0, dir * (w + 2.4), 0);
    return;
  }
  if (s.maker === 'Jovian') {
    face(g, dark, -w, 2, -w + 9, 2, 0, 17, w - 9, 2, w, 2, w, 11, w - 6, h, -w + 6, h, -w, 11);
    for (const k of [-1, 1]) {
      g.save();
      g.scale(k, 1);
      face(g, k < 0 ? m.mid : m.shade, 0, 19, w - 9, 3, w - 1, 3, w - 1, 10, w - 7, h - 2, 0, h - 2);
      face(g, k < 0 ? m.light : m.mid, 0, 19, w - 9, 3, w - 2, 3, 0, 23);
      line(g, m.trim, 2.3, 9, 18, w - 6, 6);
      line(g, m.lamp, 0.75, 9, 17, w - 10, 8);
      g.restore();
    }
    mountBlock(g, m, h, 29);
    return;
  }
  const hooked = s.maker === 'Saturnian';
  const tip = hooked ? -23 : -Math.round(w * 0.7);
  const foot = hooked ? w - 2 : w * 0.46;
  const bottom = hooked ? h - 3 : h - 5;
  for (const k of [-1, 1]) {
    g.save();
    g.scale(k, 1);
    const points = [w - 9, tip, w, tip + 9, w, bottom - (w - foot), foot, bottom, 0, bottom];
    g.lineJoin = 'bevel';
    line(g, dark, 6.8, ...points);
    line(g, k < 0 ? m.mid : m.shade, 4.7, ...points);
    line(g, k < 0 ? m.light : m.mid, 1.65, w - 9, tip, w, tip + 9, w, 3);
    line(g, m.trim, 1.44, w, 5, w, bottom - (w - foot), foot, bottom, 0, bottom);
    line(g, dark, 3.5, w - 2.8, 0, w + 2.65, 0);
    line(g, m.lamp, 1.85, w - 2.1, 0, w + 2.1, 0);
    g.restore();
  }
  mountBlock(g, m, h, hooked ? 26 : Math.ceil(foot + 5));
}

function windowFrame(g: Pen, s: Sight, m: Finish) {
  const prism = s.kind === 'optic',
    h = m.foot[prism ? 1 : 0];
  const w = prism ? 26 : s.maker === 'Jovian' ? 23 : 19;
  const low = prism ? 21 : 15;
  const cut = s.maker === 'Jovian' ? 2 : s.maker === 'Dorset' ? 5 : 8;
  const foot = prism ? 23 : 21;
  // The lower shoe overlaps the receiver, even on the handgun's most tilted frame.
  face(
    g,
    dark,
    -w,
    low - 1,
    w,
    low - 1,
    w + 4,
    low + 5,
    w + 4,
    h - 6,
    foot,
    h + 1,
    -foot,
    h + 1,
    -w - 4,
    h - 6,
    -w - 4,
    low + 5,
  );
  face(g, m.shade, -w - 2, low + 4, w + 2, low + 4, w + 2, h - 6, foot - 1, h, -foot + 1, h, -w - 2, h - 6);
  face(g, m.mid, -w - 2, low + 5, w - 7, low + 5, w - 13, h - 3, -foot + 1, h - 3, -w - 2, h - 6);
  line(g, m.light, 1.1, -w - 2, h - 7, -w - 2, low + 4, -w + 2, low, 0, low);
  mountBlock(g, m, h - 1, foot + 2);
  if (!prism) {
    const rail = low + (h - low) * 0.53;
    face(g, m.shade, -w, rail - 3, w, rail - 3, w - 3, rail + 2, -w + 3, rail + 2);
    line(g, m.light, 0.68, -w, rail - 3, w, rail - 3);
    line(g, dark, 1.5, -w * 0.56, rail, w * 0.56, rail);
  }
  const top = prism ? -24 : -18;
  g.beginPath();
  g.moveTo(-w, low);
  g.lineTo(-w, top + cut);
  g.lineTo(-w + cut, top);
  g.lineTo(w - cut, top);
  g.lineTo(w, top + cut);
  g.lineTo(w, low);
  g.closePath();
  g.fillStyle = m.glass;
  g.fill();
  g.lineJoin = 'bevel';
  g.strokeStyle = dark;
  g.lineWidth = prism ? 8 : 4.9;
  g.stroke();
  g.strokeStyle = m.mid;
  g.lineWidth = prism ? 5.8 : 2.7;
  g.stroke();
  line(g, m.light, 1.1, -w - 0.6, low - 1, -w - 0.6, top + cut, -w + cut, top - 0.6, w - cut, top - 0.6);
  for (const k of [-1, 1]) {
    line(g, m.trim, 1.1, k * (w - 0.4), top + cut + 4, k * (w - 0.4), top + cut, k * (w - cut), top);
    line(g, dark, 3.3, k * (w + 1), low + 5, k * (w + 1), low + 9);
    line(g, m.light, 0.75, k * (w + 1), low + 5.5, k * (w + 1), low + 7.7);
  }
}

function tube(g: Pen, s: Sight, m: Finish) {
  const long = s.kind === 'scope',
    r = long ? s.radius : 20,
    depth = long ? 11 : 7;
  if (long && s.maker !== 'Dorset') mountBlock(g, m, 49, 18);
  if (!long) {
    const h = m.foot[1];
    face(g, dark, -15, 20, 15, 20, 24, h - 6, 20, h + 1, -20, h + 1, -24, h - 6);
    face(g, m.shade, -14, 21, 14, 21, 22, h - 6, -22, h - 6);
    face(g, m.mid, -14, 21, -6, 21, -12, h - 6, -22, h - 6);
    line(g, m.light, 0.8, -14, 21, -22, h - 6);
    mountBlock(g, m, h, 22);
  }
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fillStyle = m.glass;
  g.fill();
  arc(g, dark, r + depth / 2, depth + 1.5);
  arc(g, m.shade, r + depth * 0.6, depth * 0.68);
  arc(g, m.mid, r + depth * 0.65, depth * 0.57, 2.45, 5.55);
  arc(g, m.light, r + depth * 0.87, 0.9, 2.95, 5.2);
  arc(g, dark, r + depth * 0.4, 0.85);
  arc(g, m.trim, r + 1.2, 1);
  arc(g, m.lamp, r + 1.2, 0.85, 3.85, 4.6);
  if (long)
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      arc(g, dark, r + depth * 0.88, 2.1, a - 0.023, a + 0.023);
    }
}

function stadia(g: Pen, s: Sight) {
  const scope = s.kind === 'scope';
  const r = scope ? s.radius : s.maker === 'Jovian' ? 22 : 18;
  for (const dir of [-1, 1]) {
    line(g, dark, 0.44, dir * 6.5, 0, dir * r, 0);
    line(g, dark, 1.42, dir * r * 0.74, 0, dir * r, 0);
    if (scope) for (const x of [12, 18, 24]) line(g, dark, 0.5, dir * x, -1.4, dir * x, 1.4);
  }
  for (let i = 0; i < 3; i++) {
    const y = 7 + i * (scope ? 5 : 3.25),
      a = 1.2 + i * 0.9;
    line(g, dark, 0.52, -a, y, a, y);
  }
}

export function drawSight(
  g: Pen,
  s: Sight,
  view: Firearm,
  f: Firing,
  options?: SightOptions,
  light?: Point,
  coat?: FieldFinish,
) {
  const worn = s.kind === 'iron' && f.finish ? coated(s.maker, f.finish) : metal[s.maker];
  const m = inLight(worn, shadeOn(coat, light, f.moving), light);
  const { a, b, x, y } = sightMotion(view, f);
  g.save();
  g.transform(a, b, -b, a, x, y);
  g.lineCap = 'butt';
  g.lineJoin = 'bevel';
  if (s.kind === 'iron') {
    iron(g, s, m);
    // Warden's original two charge bars lived on the retired gate. The same live
    // fill now drives a recessed strip on the new gate, below the sight line.
    if (s.weapon === 'Warden') {
      const y = s.mount - 54 - 3.1;
      const lit = 26 * Math.min(1, Math.max(0, f.fill));
      line(g, dark, 2.3, -14, y, 14, y);
      if (lit > 0) line(g, m.lamp, 1.3, -13, y, -13 + lit, y);
    }
  } else if (s.kind === 'projection') projection(g, s.maker, m.lamp);
  else {
    const round = s.kind === 'scope' || (s.kind === 'optic' && s.maker !== 'Jovian');
    if (round) tube(g, s, m);
    else windowFrame(g, s, m);
    // Rain stands on the glass inside its frame, below the mark.
    if (coat) {
      const [across, down] = round ? [s.radius || 20, s.radius || 20] : s.kind === 'optic' ? [23, 20] : [17, 14];
      lensWater(g, coat, 0, 0, across - 2, down - 2);
    }
    if (s.kind !== 'reflex') stadia(g, s);
  }
  const illuminated = s.kind === 'reflex' || s.maker === 'Crimson' || s.maker === 'Dorset';
  mark(g, s.mark, illuminated ? '#ff654b' : s.maker === 'Jovian' ? '#ffdc71' : m.lamp, options);
  g.beginPath();
  g.restore();
}
