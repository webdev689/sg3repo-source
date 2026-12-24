// A deployed mission in the real rules, for the tests.
import type { FieldG } from '../mission/render/g.ts';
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
const { askedHold, Deployment } = await import('./deployment.ts');

const OPTIONS = { assist: false, story: false, steady: false };
const FILE = { version: 3, alias: 'Mercer', save: 'pad', starter: 'Dorset' };
const pen = {} as FieldG;

/** The soldier of `file` landed in the rules of `module`, with the four pieces `brought` if there are any. */
export function landed(module: WebAssembly.Module, file: unknown = FILE, brought?: readonly string[]) {
  const rules = missionFrom(module);
  const mission = new Deployment(rules, pen, askedHold('?operation=hold&seed=7031')!, file, brought);
  return { mission, first: mission.land(OPTIONS), rules };
}
/** The rules themselves, landed with the four pieces `brought`. */
export function broughtMission(module: WebAssembly.Module, brought: readonly string[]) {
  const { rules } = landed(module, FILE, brought);
  return { mission: rules, state: () => rules.state()! };
}
