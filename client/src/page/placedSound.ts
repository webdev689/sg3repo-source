// An enemy's sound is heard from where the enemy stands, as No Shores places its world's (its listener.ts and
// worldSounds.ts): the sound stays at its point, and the ear moves and turns with the player's head while it plays.
import type { Ear, Spot } from '../platform/messages.ts';
import { contactPan, isContact } from './contactSound.ts';

/** How near a sound is heard whole, metres, and half as loud at twice that: a body's as No Shores' blows, and the
 *  guns, the Flicker's, the Bulwark's and the blows on the vents and the shutter, which warn or carry, as the
 *  Bulwark's footsteps, and a soldier's fall, as far off as the soldier is shot. */
const NEAR_M = 4;
const FAR_M = 16;
const CARRIES = /^(bw|crack|door|dorset|flicker|roar|soldierFall|vent)/;

/** What the effect `name` plays through at `t`: a point in the world, or a fixed `side`, from -1, left, to 1. */
export function place(
  audio: Pick<BaseAudioContext, 'createPanner' | 'createStereoPanner'>,
  name: string,
  side: number,
  t: number,
  spot?: Spot,
): AudioNode & { readonly pan?: AudioParam } {
  if (spot) {
    const panner = audio.createPanner();
    panner.panningModel = 'equalpower';
    panner.distanceModel = 'inverse';
    panner.refDistance = CARRIES.test(name) ? FAR_M : NEAR_M;
    [panner.positionX.value, panner.positionZ.value] = spot;
    return panner;
  }
  const panner = audio.createStereoPanner();
  if (isContact(name)) contactPan(name, panner.pan, side, t);
  else panner.pan.value = side;
  return panner;
}

/** Puts the page's ear where the player stands, facing as they look. */
export function listen({ listener }: Pick<BaseAudioContext, 'listener'>, { x, z, yaw }: Ear): void {
  const [ahead, along] = [Math.sin(yaw), -Math.cos(yaw)];
  // Firefox lacks the listener's parameters and takes its older calls.
  if (!(listener.positionX as AudioParam | undefined)) {
    listener.setPosition(x, 0, z);
    listener.setOrientation(ahead, 0, along, 0, 1, 0);
    return;
  }
  [listener.positionX.value, listener.positionZ.value] = [x, z];
  [listener.forwardX.value, listener.forwardZ.value] = [ahead, along];
}
