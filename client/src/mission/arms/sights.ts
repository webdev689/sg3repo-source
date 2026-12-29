// One live sight on the current receiver. A weapon owns its mount and silhouette, the fitting
// selects its optical power, and the projected mark is independently interchangeable.
import { FOUNDRY_MODELS, type Foundry } from '../../../../shared/armory.ts';
import { bead, drawIron } from './ironArt.ts';
import { emitter } from './emitter.ts';
import { drawOptic, type OpticPlate } from './opticPlate.ts';
import { hex } from '../keel/ink.ts';
import type { Point } from '../render/g.ts';
import { type FieldFinish, lensWater, SHADE, shadeOn } from './fieldFinish.ts';
import type { Firearm } from './firearmAtlas.ts';
import type { Firing } from './firearmMotion.ts';
import { sightMotion } from './sightMotion.ts';
import { dark, line, mark, projection, type Mark, type Pen, type SightOptions } from './reflex.ts';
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
const lamps = { Crimson: '#ff7256', Jovian: '#82d7ff', Saturnian: '#61ffbf', Dorset: '#d3bbee' } as const;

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
  return { weapon, maker, kind, mount, width, mark: 'point', radius: view.glass?.[0] ?? 0 };
}

export function drawSight(
  g: Pen,
  s: Sight,
  view: Pick<Firearm, 'turns'>,
  f: Pick<Firing, 'moving' | 'steady' | 'tick' | 'shift' | 'fill' | 'finish'>,
  options?: SightOptions,
  light?: Point,
  coat?: FieldFinish,
  plate?: OpticPlate,
) {
  const shade = shadeOn(coat, light, f.moving);
  const peak = light ? Math.max(...light) : 0;
  const cast = shade || peak >= 0.018 ? 0.16 * peak : 0;
  const lamp = light && cast ? hex(light.map((v) => (255 * v) / peak)) : SHADE;
  const accent = lamps[s.maker];
  const { a, b, x, y } = sightMotion(view, f);
  g.save();
  g.transform(a, b, -b, a, x, y);
  g.lineCap = 'butt';
  g.lineJoin = 'bevel';
  if (s.kind === 'iron') {
    drawIron(g, s, f.finish, shade, lamp, cast);
    // Warden's original two charge bars lived on the retired gate. The same live
    // fill now drives a recessed strip on the new gate, below the sight line.
    if (s.weapon === 'Warden') {
      const y = s.mount - 54 - 3.1;
      const lit = 26 * Math.min(1, Math.max(0, f.fill));
      line(g, dark, 2.3, -14, y, 14, y);
      if (lit > 0) line(g, accent, 1.3, -13, y, -13 + lit, y);
    }
    mark(g, s.mark, bead[s.maker], options);
  } else {
    if (s.kind === 'projection') projection(g, s.maker, accent);
    else if (plate) {
      drawOptic(g, plate, shade, lamp, cast);
      if (coat) lensWater(g, coat, 0, 0, plate.across - 2, plate.down - 2);
    }
    const tint =
      s.kind === 'reflex' || s.maker === 'Crimson' || s.maker === 'Dorset'
        ? '#ff654b'
        : s.maker === 'Jovian'
          ? '#ffdc71'
          : accent;
    emitter(g, s, tint, options);
  }
  g.beginPath();
  g.restore();
}
