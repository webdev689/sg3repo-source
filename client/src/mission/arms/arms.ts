// The first-person arms, as The Hollow Orbit's `arms/arms.js` publishes them. The host owns all firing and inventory;
// this only presents its snapshot: on the 2D overlay, and in the world through `g`.
import { beacon } from './beacon.ts';
import { fragWorld, storedFrag } from './frag.ts';
import { fragRelease, guns, release } from './guns.ts';
import { draw } from './overlay.ts';
import { pickup, mountedIcon } from './pickup.ts';
import { muzzle } from './pose.ts';
import { boot, pickups, prepare } from './sheets.ts';

/** The arms: `await Arms.ready` (it fetches tone 2's sheets and the icons on first asking), `prepare(tone)` a skin
 *  tone's hands, then `draw(ctx, state)` the hands, weapon and HUD each frame, `muzzle(state)` the flash's place,
 *  and `pickup`, `beacon` and `fragWorld` the props in the world. `guns`, `release` and `fragRelease` are the rules'
 *  too. */
export const Arms = {
  fragRelease,
  fragWorld,
  release,
  pickupArt: (key: string) => pickups[key],
  get ready(): Promise<void> {
    return boot();
  },
  guns,
  prepare,
  draw,
  pickup,
  mountedIcon,
  storedFrag,
  beacon,
  muzzle,
};
