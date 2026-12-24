// What an ordnance weapon and its pack sound like: the rules name each thing the hands do and each thing a grenade or
// the fire does, and the burning itself goes on for as long as it burns.
import { PIECE } from '../mission/ordnance/clock.ts';
import type { HeldSound, StrikeSound } from '../platform/strikeSounds.ts';
import type { MissionEvent, MissionState } from '../rules/mission.ts';

export type HeavyRun = Partial<
  Pick<MissionState, 'gun' | 'action' | 'act' | 'ammo' | 'brought' | 'heavy' | 'landed' | 'blade'>
>;
/** Seconds after its link opens that what it brought settles. */
const SETTLES = 0.95;

/** The hands' own sounds, by the rules' names for them. */
const HANDS: Readonly<Record<string, Omit<StrikeSound, 'far' | 'pan'>>> = {
  flameStart: { voice: 'flame.start', gap: 0.25 },
  flameStop: { voice: 'flame.stop' },
  flameEmpty: { voice: 'flame.empty' },
  flameUnlatch: { voice: 'flame.unlatch' },
  flameLatch: { voice: 'flame.latch' },
  lobFire: { voice: 'lobber.fire' },
  lobTurn: { voice: 'lobber.turn', gain: 0.9 },
  lobUnlatch: { voice: 'lobber.unlatch' },
  lobLatch: { voice: 'lobber.latch' },
  dryClick: { voice: 'ordnance.click', gap: 0.25 },
  packOn: { voice: 'ordnance.pack' },
  packFill: { voice: 'lobber.fill' },
  packFilled: { voice: 'lobber.latch', gain: 0.6, rate: 1.15 },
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
    from: (x: number, z: number) => Pick<StrikeSound, 'far' | 'pan'>,
  ): StrikeSound[] {
    const press = run.heavy?.press ?? 0;
    const change = (run.t - last.t) * (press > 0.2 ? 0.34 * press : -0.16);
    this.heat = Math.max(0, Math.min(1, this.heat + change));
    const said: StrikeSound[] = [];
    for (const event of events) {
      const sound = event.kind === 'fx' ? HANDS[event.name] : undefined;
      if (sound) said.push({ far: 0, pan: 0, ...sound, ...this.own(sound.voice, run, last) });
    }
    for (const { x, z, born } of run.landed ?? []) {
      const passed = (when: number) => run.t >= when && last.t < when;
      if (passed(born)) said.push({ voice: 'link.open', ...from(x, z), gap: 0.2 });
      if (passed(born + SETTLES)) said.push({ voice: 'link.land', ...from(x, z), gap: 0.2 });
    }
    const taken = last.landed?.some(
      ({ slot, born }) => slot !== PIECE.pack && !run.landed?.some((one) => one.born === born),
    );
    if (taken) said.push({ voice: 'link.land', far: 0, pan: 0 });
    return said;
  }

  /** What the state of the weapon makes of a sound. */
  private own(voice: string, run: HeavyRun, last: HeavyRun): Partial<StrikeSound> {
    if (voice === 'flame.stop') return { gain: 0.55 + 0.45 * Math.min(1, this.heat * 2) };
    // The same click, a little louder, says that the fuse was changed.
    if (voice === 'ordnance.click') return run.heavy?.bounce === last.heavy?.bounce ? {} : { gain: 1.2, gap: 0.05 };
    if (run.gun !== 'Flamethrower') return {};
    if (voice === 'lobber.fill') return { voice: 'flame.fill' };
    if (voice === 'lobber.latch') return { voice: 'flame.latch' };
    return {};
  }
}

/** When, in a change of tank, the old one is off and the new one home, and how long the pilot light takes to catch. */
const [OFF, HOME, CATCHES] = [0.64, 1.92, 0.21];

/** The Flamethrower's own fire: its roar, louder and brighter with the pressure behind it, and its pilot light. */
export function heavyBeds({ gun, action, act = 0, ammo, brought, heavy, blade }: HeavyRun): HeldSound[] {
  if (gun !== 'Flamethrower' || !brought || blade?.drawn) return [];
  const press = heavy?.press ?? 0;
  const swapped = action === 'reload' && act >= OFF && act < HOME + CATCHES;
  const lit = (ammo?.Flamethrower ?? 0) > 0 && !swapped && !(action === 'equip' && act < CATCHES);
  const same = { rate: 1, pan: 0 };
  return [
    ...(press > 0.02
      ? [{ id: 'flame', voice: 'flame.loop', gain: 1.05 * press ** 1.4, cut: 900 + 7600 * press * press, ...same }]
      : []),
    ...(lit ? [{ id: 'pilot', voice: 'flame.pilot', gain: 0.055, cut: 7000, ...same }] : []),
  ];
}
