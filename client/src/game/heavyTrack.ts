// What an ordnance weapon and its pack sound like: the rules name each thing the hands do and each thing a grenade or
// the fire does, and the burning itself goes on for as long as it burns.
import { PIECE } from '../mission/ordnance/clock.ts';
import type { Squadmate } from '../rules/squad.ts';
import type { HeldSound, StrikeSound } from '../platform/strikeSounds.ts';
import type { MissionEvent, MissionState } from '../rules/mission.ts';

export type HeavyRun = Partial<
  Pick<MissionState, 'gun' | 'action' | 'act' | 'ammo' | 'brought' | 'heavy' | 'landed' | 'blade'>
> & { squad?: { mates: readonly Pick<Squadmate, 'gun' | 'heavy' | 'p'>[] } | undefined };
/** Where a sound is from the player: how far off, and to which side. */
type Place = (x: number, z: number) => Pick<StrikeSound, 'far' | 'pan'>;
/** Seconds after its link opens that what it brought settles. */
const SETTLES = 0.95;

/** The hands' own sounds, by the rules' names for them. */
const HANDS: Readonly<Record<string, Omit<StrikeSound, 'far' | 'pan'>>> = {
  flameStart: { voice: 'flame.start', gap: 0.25 },
  flameStop: { voice: 'flame.stop' },
  flameEmpty: { voice: 'flame.empty' },
  flameHandle: { voice: 'flame.handle' },
  flameUnlatch: { voice: 'flame.unlatch' },
  flameLatch: { voice: 'flame.latch' },
  lobFire: { voice: 'lobber.fire' },
  lobTurn: { voice: 'lobber.turn', gain: 0.9 },
  lobHandle: { voice: 'lobber.handle' },
  lobUnlatch: { voice: 'lobber.unlatch' },
  lobLatch: { voice: 'lobber.latch' },
  lobClick: { voice: 'lobber.click', gap: 0.25 },
  lobFuse: { voice: 'lobber.fuse', gain: 1.2, gap: 0.05 },
  dryClick: { voice: 'ordnance.click', gap: 0.25 },
  packOn: { voice: 'ordnance.pack' },
  packFill: { voice: 'ordnance.fill' },
  packFilled: { voice: 'ordnance.filled', gain: 0.6, rate: 1.15 },
};
/** Whether the rules' sound `name` is one of these, which no other path plays. */
export const inHands = (name: string): boolean => Object.hasOwn(HANDS, name);

export class HeavyTrack {
  /** How hot the Flamethrower is, as its own gauge has it: a longer burn dies away louder. */
  private heat = 0;

  /** What is heard in the hands since `last`, and of the pieces a link brings. `from` places a sound in the world. */
  heard(
    run: HeavyRun & Pick<MissionState, 't'>,
    last: HeavyRun & Pick<MissionState, 't'>,
    events: readonly MissionEvent[],
    from: Place,
  ): StrikeSound[] {
    const press = run.heavy?.press ?? 0;
    const change = (run.t - last.t) * (press > 0.2 ? 0.34 * press : -0.16);
    this.heat = Math.max(0, Math.min(1, this.heat + change));
    const said: StrikeSound[] = [];
    for (const event of events) {
      const sound = event.kind === 'fx' ? HANDS[event.name] : undefined;
      if (event.kind !== 'fx' || !sound) continue;
      if (!event.at) said.push({ far: 0, pan: 0, ...sound, ...this.own(sound.voice, run) });
      else {
        // Another commander's hands are heard from where they stand.
        const [x, z] = event.at;
        const whose = run.squad?.mates.find(({ p }) => Math.hypot(p.x - x, p.z - z) < 0.5);
        said.push({ ...sound, voice: whose ? voiceFor(sound.voice, whose.gun) : sound.voice, ...from(x, z) });
      }
    }
    for (const { x, z, born } of run.landed ?? []) {
      const passed = (when: number) => run.t >= when && last.t < when;
      if (passed(born)) said.push({ voice: 'link.open', ...from(x, z), gap: 0.2 });
      if (passed(born + SETTLES)) said.push({ voice: 'link.land', ...from(x, z), gap: 0.2 });
    }
    const taken = last.landed?.some(
      ({ slot, born }) => slot !== PIECE.pack && slot !== PIECE.boost && !run.landed?.some((one) => one.born === born),
    );
    if (taken) said.push({ voice: 'link.land', far: 0, pan: 0 });
    return said;
  }

  /** What the state of the weapon makes of a sound. */
  private own(voice: string, run: HeavyRun): Partial<StrikeSound> {
    if (voice === 'flame.stop') return { gain: 0.55 + 0.45 * Math.min(1, this.heat * 2) };
    return { voice: voiceFor(voice, run.gun) };
  }
}

/** The voice of what the hands do to any ordnance weapon, for the one they hold. */
function voiceFor(voice: string, gun: HeavyRun['gun']): string {
  const weapon = gun === 'Flamethrower' ? 'flame' : gun === 'Lobber' ? 'lobber' : undefined;
  if (!weapon) return voice;
  return { 'ordnance.fill': `${weapon}.fill`, 'ordnance.filled': `${weapon}.latch` }[voice] ?? voice;
}

/** When, in a change of tank, the old one is off and the new one home, and how long the pilot light takes to catch. */
const [OFF, HOME, CATCHES] = [0.64, 1.92, 0.21];

const roar = (press: number) => ({ gain: 1.05 * press ** 1.4, cut: 900 + 7600 * press * press, rate: 1 });

/** The Flamethrower's own fire: its roar, louder and brighter with the pressure behind it, and its pilot light. And
 *  the roar of the one that burns loudest in another commander's hands. */
export function heavyBeds(run: HeavyRun, from: Place): HeldSound[] {
  const others = (run.squad?.mates ?? []).flatMap(({ gun, heavy, p }) => {
    const press = (gun === 'Flamethrower' && heavy?.press) || 0;
    if (press <= 0.02) return [];
    const { far, pan } = from(p.x, p.z);
    const { gain, cut, rate } = roar(press);
    const near = 1 / (1 + (far / 10) ** 1.5);
    return [{ id: 'flameNear', voice: 'flame.loop', rate, gain: gain * near, cut: 900 + (cut - 900) * near, pan }];
  });
  return [...own(run), ...others.sort((one, two) => two.gain - one.gain).slice(0, 1)];
}

function own({ gun, action, act = 0, ammo, brought, heavy, blade }: HeavyRun): HeldSound[] {
  if (gun !== 'Flamethrower' || !brought || blade?.drawn) return [];
  const press = heavy?.press ?? 0;
  const swapped = action === 'reload' && act >= OFF && act < HOME + CATCHES;
  const lit = (ammo?.Flamethrower ?? 0) > 0 && !swapped && !(action === 'equip' && act < CATCHES);
  return [
    ...(press > 0.02 ? [{ id: 'flame', voice: 'flame.loop', ...roar(press), pan: 0 }] : []),
    ...(lit ? [{ id: 'pilot', voice: 'flame.pilot', gain: 0.055, cut: 7000, rate: 1, pan: 0 }] : []),
  ];
}
