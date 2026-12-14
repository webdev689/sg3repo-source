// Which of the forge's layers the ship shows in a frame, each at its frame: the hull; each leg at its share down and
// each launcher's door at its share open, as the flight has them; the engines' plumes at their thrust, flickering;
// each jet the flight fires, puffing up then full; a muzzle's flash just after its gun fires; the phaser's lens while
// its beam is on.
import type { Craft } from '../rules/flight.ts';

/** How fast the plumes and the lens flicker, frames a second; how long a jet's first puff and a flash's frames show,
 *  seconds. */
const FLICKER_HZ = 18;
const PUFF_SECONDS = 1 / 30;
const FLASH_SECONDS = 1 / 30;
const LEGS = ['gear_nose', 'gear_left', 'gear_right'];
const DOORS = ['door_left', 'door_right'];

/** What a frame of the ship shows besides the craft itself: the seconds played, how long each jet has fired, and how
 *  long since each gun last fired (Infinity for never). */
export interface Showing {
  readonly seconds: number;
  readonly jetSeconds: ReadonlyMap<string, number>;
  readonly fired: { readonly left: number; readonly right: number };
}

/** The layers `craft` shows and their frames, `frames` giving how many each layer has. */
export function shipLayers(craft: Craft, showing: Showing, frames: (layer: string) => number): [string, number][] {
  const shown: [string, number][] = [['hull', 0]];
  const share = (layer: string, value: number) => {
    const count = frames(layer);
    if (count > 0) shown.push([layer, Math.round(Math.max(0, Math.min(1, value)) * (count - 1))]);
  };
  for (const leg of LEGS) share(leg, craft.gear);
  for (const door of DOORS) share(door, craft.doors);
  const flicker = (layer: string) => {
    const count = frames(layer);
    if (count > 0) shown.push([layer, Math.floor(showing.seconds * FLICKER_HZ) % count]);
  };
  if (craft.thrust !== 'none') flicker(`thrust_${craft.thrust}`);
  if (craft.beam > 0) flicker('phaser');
  for (const jet of craft.jets) {
    const layer = `jet_${jet}`;
    if (frames(layer) > 1) shown.push([layer, (showing.jetSeconds.get(jet) ?? 0) < PUFF_SECONDS ? 0 : 1]);
  }
  for (const side of ['left', 'right'] as const) {
    const since = showing.fired[side];
    const frame = Math.floor(since / FLASH_SECONDS);
    if (frame >= 0 && frame < frames(`muzzle_${side}`)) shown.push([`muzzle_${side}`, frame]);
  }
  return shown;
}
