// First contact in the wreck. A cue is one short mono buffer, even when a whole pack comes through.
// The game's FX event owns the onset and bearing. The score owns the room, gain, pause and cut.
const LENGTHS = {
  ductLeft: 2.81,
  ductRight: 2.72,
  ventWest: 1.32,
  ventEast: 1.28,
  doorHit1: 0.76,
  doorHit2: 0.52,
  doorHit3: 1.36,
  doorHit4: 0.63,
  doorHit5: 0.66,
  doorBreak: 1.53,
  doorRush: 2.38,
  hullFlex: 2.79,
  blindTap: 2.14,
  looseGlass: 1.52,
  hatchDrag: 2.58,
  wireSnap: 1.04,
  nestRustle: 2.05,
};

type Contact = keyof typeof LENGTHS;
export const CONTACTS = Object.keys(LENGTHS) as readonly Contact[];

export function isContact(name: string): name is Contact {
  return Object.hasOwn(LENGTHS, name);
}

/** A moving claw run comes in from the distance along the duct on the indicated side. */
export function contactPan(name: Contact, param: AudioParam, side: number, t: number): void {
  // Project the narrow overhead duct spacing across the stereo field. Preserve yaw and center.
  const bearing = side / (0.33 + 0.67 * Math.abs(side));
  if (name === 'nestRustle') {
    param.setValueAtTime(bearing, t);
    param.linearRampToValueAtTime(bearing * 0.48, t + 0.94);
    param.linearRampToValueAtTime(-bearing * 0.56, t + 1.49);
    return;
  }
  if (name === 'ventWest' || name === 'ventEast') {
    param.value = bearing;
    return;
  }
  if (name !== 'ductLeft' && name !== 'ductRight') {
    param.value = side;
    return;
  }
  param.setValueAtTime(bearing * 0.36, t);
  param.linearRampToValueAtTime(bearing * 0.55, t + 0.93);
  param.linearRampToValueAtTime(bearing, t + LENGTHS[name] - 0.81);
}
