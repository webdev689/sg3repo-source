// A deployed mission in the real rules, for the tests.
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { conquestGround } from '../mission/operations/conquestGround.ts';
import { planConquest } from '../mission/operations/conquestPlan.ts';
import { generateRegion } from '../mission/operations/regions.ts';
import type { FieldG } from '../mission/render/g.ts';
import type { Goer } from '../platform/briefing.ts';
import { missionFrom } from '../rules/mission.ts';

// The soldiers' art is painted on canvases as it is read. Here every stroke does nothing.
const stroke = (canvas: unknown): unknown =>
  new Proxy(() => undefined, {
    get: (_none, name) => (name === 'canvas' ? canvas : name === 'data' ? new Uint8ClampedArray(4) : stroke(canvas)),
    set: () => true,
    apply: () => stroke(canvas),
  });
globalThis.OffscreenCanvas = class {
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    [this.width, this.height] = [width, height];
  }
  readonly getContext = () => stroke(this);
} as unknown as typeof OffscreenCanvas;
const { alone, askedMission, Deployment, drill, groundOf, supplied } = await import('./deployment.ts');

export const OPTIONS = { assist: false, story: false, steady: false };
const FILE = { version: 3, alias: 'Mercer', save: 'pad', starter: 'Dorset' } as const;
const pen = {} as FieldG;

/** Three of a crew, as the briefing's page names them. */
export const squad: Goer[] = [0, 1, 2].map((variant) => {
  const record = openingRecruit('Mercer', { seed: variant + 5, points: 0, kills: 0 });
  return { record: starfarerRecord(record, 'Mercer')!, gun: { foundry: 'Jovian', variant: variant * 2, sight: 0 } };
});

/** The mission an address asks for, in the rules of `module`, played alone with whoever goes down. */
export function flight(module: WebAssembly.Module, search: string, file: unknown = FILE, goers: readonly Goer[] = []) {
  const [rules, place, kit] = [missionFrom(module), askedMission(search)!, supplied(file, search)];
  return { mission: new Deployment(pen, alone(rules, place, kit, goers), groundOf(place, kit)), rules };
}
/** One of the many Conquests on the field an address names, each `battle` planned by a seed of its own. */
export function conquest(module: WebAssembly.Module, search: string, battle: number) {
  const [rules, place, kit] = [missionFrom(module), askedMission(search)!, supplied(FILE, search)],
    seed = place.seed + battle,
    plan = planConquest(generateRegion(place.province, place.seed, place.shape), seed, place.level, drill(FILE));
  return { mission: new Deployment(pen, alone(rules, place, kit, []), conquestGround(plan, seed, null)), rules };
}
/** The soldier of `file` landed there, with the four pieces `brought` if there are any. */
export function landed(module: WebAssembly.Module, file: unknown = FILE, brought: readonly string[] = []) {
  const { mission, rules } = flight(module, `?operation=hold&seed=7031&bring=${brought.join(',')}`, file);
  return { mission, first: mission.land(OPTIONS), rules };
}
/** The rules themselves, landed with the four pieces `brought`. */
export function broughtMission(module: WebAssembly.Module, brought: readonly string[]) {
  const { rules } = landed(module, FILE, brought);
  return { mission: rules, state: () => rules.state()! };
}
