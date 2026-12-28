import { fieldFinish, type FieldFinish } from '../arms/fieldFinish.ts';
// What the first-person arms are drawn from each frame (`paint.js` `weaponState`), as ChatGPT's build gives it to
// `Arms.draw` and `Arms.muzzle`.
import { handOf } from '../../platform/fieldIdentity.ts';
import { reflected } from '../arms/bounce.ts';
import { kickOf, shotsFor } from '../arms/kick.ts';
import type { HeavyHands } from '../arms/guns.ts';
import type { Point, Projected } from '../render/g.ts';
import { carriedHeavy, isHeavy } from '../../rules/ordnance.ts';
import type { Gun, Run } from '../run.ts';
import { handsFull } from '../squad.ts';
import { edge, g, prefs, profile, run } from './frame.ts';
import { heavyHands } from './heavySight.ts';
import { pi } from './shared.ts';

/** The arms' state: the gun in hand and its rounds, the hands' action, and the HUD panel's readings. */
export interface WeaponState {
  armory?: NonNullable<Run['armory']>;
  blade?: NonNullable<Run['blade']>;
  bloom?: number;
  motion?: Run['p']['motion'];
  gripPoint?: Projected;
  sprint: boolean;
  stepPhase: number;
  yaw: number;
  gun: Gun | null;
  heavy?: HeavyHands;
  spill?: Point;
  finish?: FieldFinish;
  /** The seconds the player still burns. */
  alight?: number;
  ammo: number;
  hp: number;
  time: number;
  action: string;
  age: number;
  walk: number;
  aim: number;
  steady: boolean;
  tone: string | number;
  stamina: number;
  tired?: boolean;
  lagHp: number;
  maxHp?: number;
  maxStamina?: number;
  /** Whoever carries the gun keeps count, and it runs low. */
  counted?: boolean;
  secondary: Gun | '' | null;
  secondaryAmmo: number;
  hurt: number;
}

/** The arms' state this frame. */
export function weaponState(): WeaponState {
  const { p, ammo } = run,
    full = handsFull(run),
    gun = full ? null : run.gun;
  const movement = p.motion;
  const reach = movement?.kind === 'mantle' || movement?.kind === 'climb';
  const other = isHeavy(gun) ? (run.armory?.foundry ?? profile.starter) : (carriedHeavy(ammo) ?? null);
  const heavy = heavyHands(run, edge);
  const sky = g?.cam?.solar?.gains[1] ?? g?.cam?.atmosphere?.daylight?.[1];
  const finish = gun && fieldFinish(g?.cam, run.t, prefs.steady);
  const lamp = !prefs.steady ? g?.spill : undefined;
  return {
    ...(run.armory ? { armory: run.armory } : {}),
    ...(run.blade && !full ? { blade: run.blade } : {}),
    ...(run.trace ? { bloom: kickOf(shotsFor(run.fx), run.t, run.aim).bloom } : {}),
    ...(movement ? { motion: movement } : {}),
    ...(reach && movement.to ? { gripPoint: g.project(...movement.to) } : {}),
    ...(heavy ? { heavy } : {}),
    ...(finish ? { finish } : {}),
    ...(gun && (sky || lamp) ? { spill: reflected(sky, lamp) } : {}),
    ...(run.fire?.alight ? { alight: run.fire.alight } : {}),
    ...(run.grenade ? { grenade: run.grenade.kind } : {}),
    sprint: run.sprint,
    stepPhase: p.bob / (pi * 2),
    yaw: p.yaw,
    gun,
    ammo: ammo[gun!] || 0,
    hp: p.hp,
    time: run.t,
    action: run.action,
    age: run.act,
    walk: run.walk,
    aim: run.aim,
    steady: prefs.steady,
    tone: handOf(run, profile),
    stamina: p.stam,
    ...(p.tired !== undefined ? { tired: p.tired } : {}),
    lagHp: p.lag,
    ...(run.soldier && { maxHp: run.soldier.maxHp, maxStamina: run.soldier.maxStamina }),
    ...(run.soldier?.supply !== undefined && { counted: true }),
    secondary: other,
    secondaryAmmo: ammo[other as Gun] || 0,
    hurt: run.hurt,
  };
}
