// Both grenade lessons read the room's state. No local countdown or attempt counter survives a retry.
import { fieldKeys, type FieldControls } from '../platform/keyBindings.ts';
import { fragClock } from '../platform/itemFacts.ts';
import type { Run } from './run.ts';

type Wall = Run['walls'][number];
type Throw = Pick<Run, 'action'> & { readonly frag: { age: number; born?: number } | null };

export function liveThrow({ action, frag }: Throw) {
  return action === 'frag' || (frag?.age ?? Infinity) < fragClock.fuse;
}

// Current rooms decide when the input will be accepted. Older frames predate
// that flag, and can still show a beacon in flight after the hand returns to idle.
export type LessonThrow = Throw & Pick<Run, 'frags' | 'blade' | 'support' | 'canFrag'>;
const idle = (run: LessonThrow) => run.action === 'idle' && !run.support?.flight && !liveThrow(run);
export function grenadeReady(run: LessonThrow) {
  return run.canFrag ?? (run.frags > 0 && !run.blade && idle(run));
}

const throwKey = (touch: boolean, pad: boolean, prefs?: FieldControls) =>
  touch ? 'Throw' : pad ? 'RB' : fieldKeys(prefs).grenade;

export function throwOrder(touch: boolean, pad: boolean, target: string, retry = false, prefs?: FieldControls) {
  const object = retry ? 'another grenade' : 'a frag grenade';
  // The touch control already supplies the verb.
  return (
    throwKey(touch, pad, prefs) +
    '   ' +
    (touch ? (retry ? 'Another grenade' : 'Frag grenade') : 'Throw ' + object) +
    ' at the ' +
    target +
    '.'
  );
}

// At seven metres a level throw clears the crest without bouncing back into the recruit.
// See crates/mission/tests/maze.rs. The whole marked stance is inside the automatic resupply radius.
export const throwLine = (seal: Wall) => seal.x + 7;
export const lineHalfWidth = 1.1;
const pastLine = (seal: Wall, x: number) => x < throwLine(seal) - 0.35;
export function atLine(seal: Wall, x: number, z: number) {
  return !pastLine(seal, x) && x <= throwLine(seal) + 0.4 && z >= seal.z - lineHalfWidth && z <= seal.z + lineHalfWidth;
}

export function westSeal(run: Pick<Run, 'walls'>) {
  return run.walls?.find((wall) => wall.kind === 'frag' && wall.broken < 0);
}

type West = LessonThrow & Pick<Run, 'p' | 'trace' | 't'>;

// Read the last real point of contact, not the reticle. An enemy, the ceiling or the wall beside the door never counts.
function struckSeal({ trace, t }: West, seal: Wall) {
  return (
    trace?.impact &&
    !trace.organic &&
    t >= trace.born &&
    t - trace.born < 4 &&
    Math.abs(trace.x - seal.x - seal.w / 2) < 0.015 &&
    Math.abs(trace.z - seal.z) <= seal.d / 2 &&
    trace.y >= 0 &&
    trace.y <= seal.high
  );
}

export function westGuide(run: West, seal: Wall, touch: boolean, pad: boolean, prefs?: FieldControls) {
  const { x, z } = run.p;
  const beyond = pastLine(seal, x);
  if (liveThrow(run)) {
    // If the player has turned to run, backing up would lead them toward the blast.
    const warning = !beyond ? '' : Math.sin(run.p.yaw) < 0 ? 'Back up! Live grenade.' : 'Get clear! Live grenade.';
    return { action: 'Stay back from the blast.', hint: '', field: warning, light: false };
  }
  // A newer grenade retires the old bullet correction, even after a miss.
  const missed = run.frag && run.frag.age >= fragClock.fuse;
  const shot = struckSeal(run, seal) && (!missed || (run.trace?.born ?? 0) > (run.frag?.born ?? 0));
  if (!run.frags) {
    const refill = beyond ? 'Back up to the yellow line for a grenade.' : 'Walk to the yellow line for a grenade.';
    return { action: refill, hint: 'You’ll pick one up automatically.', field: refill, light: false, shot };
  }
  if (run.blade?.drawn && run.blade.ready !== false && run.blade.action !== 'sheathe' && idle(run)) {
    const stow = touch
      ? 'Sheathe   Then throw a grenade.'
      : (pad ? 'Hold B' : fieldKeys(prefs).blade) + '   Sheathe to throw a grenade.';
    return { action: stow, hint: 'Aim for the orange X.', field: stow, light: false, shot };
  }
  const linedUp = atLine(seal, x, z);
  const ready = grenadeReady(run);
  const position = beyond ? 'Back up to the yellow line.' : 'Stand on the yellow line.';
  const toss = ready ? throwOrder(touch, pad, 'orange X', !!missed, prefs) : 'Use a grenade on the orange X.';
  const action = linedUp ? toss : position;
  const hint = linedUp ? 'Stand still as you throw.' : toss;
  let field = linedUp ? toss : 'Use a grenade · ' + position;
  if (shot && !beyond) {
    field =
      linedUp && ready
        ? throwKey(touch, pad, prefs) + '   Use a grenade · Bullets won’t work'
        : 'Bullets won’t work · Use a grenade from the line.';
  } else if (!ready && !shot) field = '';
  return { action, hint, field, light: linedUp && ready, shot };
}
