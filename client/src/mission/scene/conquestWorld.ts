// What a fight for command posts adds to its ground: a mast at each post, whose flag comes down and goes up as it is
// taken, the circle it is taken in, a mark over every soldier who fights beside the squad, and the way out. A flag has
// its side's colour, as the lamp and the circle do, with a band of its army's and the post's letter.
import { exposed } from '../ordnance/observer.ts';
import { inkOf, letters, sideInk } from '../../platform/postMark.ts';
import type { ConquestPost, ConquestState } from '../../rules/operation.ts';
import { accents } from '../arms/bladeAtlas.ts';
import { drawCrossfire } from '../hostiles/crossfire.ts';
import { badgeOf } from '../insignia.ts';
import { coal, frame, shining, siteKit, steel, trim } from '../operations/siteKit.ts';
import type { Point } from '../render/g.ts';
import { aidCase } from './aidCase.ts';
import { combinedArms } from './conquestArms.ts';
import { drawArmour } from './conquestArmour.ts';
import { evacuation } from './conquestRescue.ts';
import { reserves } from './conquestReserve.ts';
import { mastArray } from './conquestPosts.ts';
import { battleView, column, type BattleView } from './conquestEffects.ts';
import { battlefieldAir } from './conquestAtmosphere.ts';
import { fleet } from './conquestFleet.ts';
import { armyFire } from './conquestFire.ts';
import { gold } from './draw.ts';
import { drawFinds } from './finds.ts';
import { g, near, prefs, run } from './frame.ts';
import { boots, relief } from './level.ts';
import { groundRing, wayOut } from './missionParts.ts';
import { footing, seat } from './settled.ts';
import { cos, max, sin } from './shared.ts';
import { floorStamp } from './smoke.ts';

/** The mast's height, the height its flag hangs at with nobody's hold on it, and the flag, metres. */
const mast = 9.2,
  foot = 1.7;
const [long, deep, folds] = [2.9, 1.8, 7];
/** Nothing of a post's foot is drawn from further than this, metres: its flag and mast are. */
const detail = 170;

/** A flag, as it is sewn: its side's colour, a band of its army's by the mast, and the post's letter. */
const cloth = (side: 'ours' | 'theirs', army: ConquestState['ours'], letter: string) =>
  [1, -1].map((way) => sewn(side, army, letter, way));
const sewn = (side: 'ours' | 'theirs', army: ConquestState['ours'], letter: string, way: number) =>
  floorStamp(`flag${side}${army}${letter}${way}${Number(!!badgeOf(army))}`, 116, 72, (pen) => {
    pen.scale(2, 2);
    pen.fillStyle = sideInk[side];
    pen.fillRect(0, 0, 58, 36);
    pen.fillStyle = '#ffffff2e';
    pen.fillRect(0, 0, 58, 3);
    pen.fillStyle = '#06101b38';
    pen.fillRect(0, 30, 58, 6);
    pen.fillStyle = '#0a1622';
    pen.fillRect(0, 0, 22, 36);
    pen.fillStyle = accents[army];
    pen.fillRect(2, 0, 18, 36);
    const badge = badgeOf(army);
    if (badge) {
      pen.fillStyle = '#10181c';
      pen.fillRect(0, 8, 22, 20);
      pen.save();
      pen.translate(11, 18);
      pen.scale(way, 1);
      pen.drawImage(badge, -9, -9, 18, 18);
      pen.restore();
    }
    pen.fillStyle = '#0a1622';
    pen.font = '700 27px Space, sans-serif';
    pen.textAlign = 'center';
    pen.translate(40, 28);
    pen.scale(way, 1);
    pen.fillText(letter, 0, 0);
  });

/** The mast's four bolt-down shoes and cable drums. The yard finish changes to the colour of the side
 * holding it. Its strip lights are separate so that a flag halfway up never rebuilds the footprint or ring. */
function pedestal(x: number, y: number, z: number, ink: string, motor: boolean, lit: boolean) {
  const { box, bar, cable, drum } = siteKit(g, x, y, z, 0, 8);
  const powered = lit ? shining(parseInt(ink.slice(1), 16)) : coal;
  drum(0, 0, 0.27, 0.51, 0.56, frame, 8);
  drum(0, 0, 0.49, 0.57, 0.48, powered, 8);
  drum(0, 0, 0.55, 0.8, 0.36, steel, 8);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const u = 0.94 * side,
        w = 0.94 * end;
      box(u, 0.22, w, 0.35, 0.19, 0.35, coal);
      drum(u, w, 0.3, 0.42, 0.14, trim, 6);
      bar([u, 0.39, w], [side * 0.12, 1.5, end * 0.12], 0.057, trim);
      box(side * 0.76, 0.24, end * 0.52, 0.19, 0.14, 0.44, frame);
      cable([u, 0.28, w], [0.2 * side, 1.47, 0], 0.25, 0.024);
    }
    box(0, 0.23, side * 0.93, 1.22, 0.14, 0.23, coal);
    box(0, 0.31, side * 0.93, 1.07, 0.04, 0.12, powered);
    box(side * 0.92, 0.23, 0, 0.22, 0.15, 0.72, steel);
    for (let j = -2; j <= 2; j++) box(side * 0.92, 0.33, 0.12 * j, 0.23, 0.05, 0.064, trim);
  }
  drum(0, 0, mast - 0.1, mast + 0.16, 0.15, coal, 6);
  drum(0, 0, mast + 0.16, mast + 0.38, 0.1, powered, 6);
  if (motor) {
    // The gold chassis and wheels from the map, lit even before the first side raises its flag.
    const amber = lit ? shining(parseInt(gold.slice(1), 16)) : steel;
    drum(0, 0, mast + 0.38, mast + 0.93, 0.06, steel, 6);
    box(0, mast + 0.93, 0, 2.3, 0.25, 0.24, amber);
    box(0, mast + 0.93, 0, 0.23, 0.24, 2.3, amber);
    for (const side of [-0.66, 0.66]) {
      box(side, mast + 0.66, 0, 0.3, 0.3, 0.24, amber);
      box(0, mast + 0.66, side, 0.24, 0.3, 0.3, amber);
    }
  }
}

function progress(x: number, y: number, z: number, letter: string, hold: number, lit: boolean) {
  const step = Math.trunc(hold * 10),
    ink = lit ? shining(parseInt((hold > 0 ? sideInk.ours : sideInk.theirs).slice(1), 16)) : trim;
  const draw = () => {
    for (let i = 0; i < 10; i++) {
      const low = y + 1.58 + i * 0.27;
      g.rod([x, low, z], [x, low + 0.16, z], 0.108, i < Math.abs(step) ? ink : frame, 6);
    }
  };
  g.cache('capture/' + letter, draw, [x, y, z, step, lit].join(), 'visible');
}

/** Out from the mast at a height, on wind that turns slowly. */
function flag(x: number, y: number, z: number, picture: readonly ReturnType<typeof floorStamp>[], t: number) {
  const wind = 0.7 + 0.25 * sin(x * 0.05) + (prefs.steady ? 0 : 0.12 * sin(t * 0.23 + z)),
    [c, s] = [cos(wind), sin(wind)];
  const at = (n: number, down: number): Point => {
    const u = n / folds,
      // It is held at the mast, and swings wider towards its end.
      out = 0.24 * u * sin(u * 5.2 - (prefs.steady ? 0.6 : t * 5.1) + x),
      along = 0.07 + u * long * 0.95;
    return [x + c * along - s * out, y - down - 0.16 * u * u, z + s * along + c * out];
  };
  // Its letter reads the right way from both sides, but for the band, which is by the mast.
  const back = (g.cam.x - x) * s - (g.cam.z - z) * c > 0;
  for (let n = 0; n < folds; n++)
    g.tile(picture[Number(back)]!, at(n, 0), at(n + 1, 0), at(n + 1, deep), at(n, deep), [
      n / folds,
      0,
      (n + 1) / folds,
      1,
    ]);
}

function post(
  { x, z, radius, holder, hold, changed }: ConquestPost,
  n: number,
  { ours, theirs, t, theater, armour }: ConquestState<unknown>,
  see: BattleView,
) {
  const letter = letters[n]!;
  const role = theater?.roles[n];
  const motor = role === 2 || (role === undefined && armour.pool?.post === n);
  const damaged = !!((theater?.damaged ?? 0) & (1 << n));
  const lit = !damaged && theater?.event !== 5 && !(theater?.event === 8 && role === 3 && holder === 'theirs');
  const ground = seat(x, z, 1.15),
    y = ground.high,
    off = near(x, z),
    ink = inkOf(holder);
  // Never so thin that it is lost far off.
  const thick = max(0.055, off * 0.0011);
  g.rod([x, y, z], [x, y + mast, z], thick, '#8896a0', off < detail ? 8 : 4);
  if (hold) {
    const height = y + foot + (mast - 0.25 - foot) * Math.abs(hold);
    flag(x, height, z, hold > 0 ? cloth('ours', ours, letter) : cloth('theirs', theirs, letter), t);
  }
  if (lit) g.glow(x, y + mast + 0.2, z, max(0.7, off * 0.012), ink, prefs.steady ? 0.8 : 0.7 + 0.2 * sin(t * 2.4 + x));
  else {
    const strength = prefs.steady ? 0.52 : 0.48 + 0.29 * sin(t * 3.4 + n);
    g.glow(x, y + mast + 0.2, z, max(0.64, off * 0.01), '#ff922d', strength);
  }
  if (damaged && see([x, y + mast + 7, z], 14, 266)) column(g, [x, y + mast + 0.8, z], t, 13, prefs.steady);
  if (off > detail) return;
  progress(x, y, z, letter, hold, lit);
  if (lit && !prefs.steady && changed !== null && t >= changed && t - changed < 1.2) {
    const sweep = (t - changed) / 1.2;
    g.glow(x, y + 0.56 + sweep * mast, z, 1.5 + 0.7 * sweep, ink, 1.35 * sin(sweep * Math.PI));
  }
  const stand = () => {
    footing(x, z, 1.15, ground, '#1a232b');
    g.box(x, y + 0.09, z, 2.3, 0.18, 2.3, '#2d383f');
    g.box(x, y + 0.24, z, 1.5, 0.14, 1.5, '#4b5963');
    g.rod([x, y + 0.3, z], [x, y + 1.1, z], 0.17, '#39454d', 8);
    g.rod([x, y + 1.1, z], [x, y + 1.18, z], 0.2, ink, 8);
    pedestal(x, y, z, ink, motor && !damaged, lit);
    if (role !== undefined && (!motor || damaged)) mastArray(g, [x, y + mast + 0.38, z], role, lit, damaged, ink);
    groundRing(x, z, radius, ink, holder !== 'ours', 0.05);
  };
  g.cache(`post/${letter}`, stand, [x, y, z, radius, holder, motor, role, lit, damaged].join(), 'visible');
}

/** The mark of a soldier of the squad's own army. */
const chevron = () =>
  floorStamp('ally', 9, 7, (pen) => {
    pen.fillStyle = '#06121e';
    for (let y = 0; y < 7; y++) pen.fillRect(Math.max(0, y - 2), y, 9 - 2 * Math.max(0, y - 2), 1);
    pen.fillStyle = sideInk.ours;
    for (let y = 1; y < 5; y++) pen.fillRect(y, y, 9 - 2 * y, 1);
  });

/** Over the heads of those who fight beside the squad: whoever has none is the enemy's. */
export function allies({ friends }: Pick<ConquestState, 'friends'>, wounded?: (id: number) => boolean) {
  for (const soldier of friends) {
    const { x, z, hp, t, appearance } = soldier;
    if (hp <= 0 || t < 0 || appearance < 1 || wounded?.(soldier.id)) continue;
    const feet = boots(soldier);
    marked(x, feet + 2.02, z);
    // Only an actual treatment opens the case. Soldiers merely heading for
    // someone (or called off by another helper) keep their equipment packed.
    if (run.conquest && soldier.tends && near(x, z) < 42) {
      const yaw = soldier.rifle?.facing ?? 0;
      const cx = x + 0.47 * cos(yaw) + 0.21 * sin(yaw),
        cz = z + 0.47 * sin(yaw) - 0.21 * cos(yaw);
      const bottom = relief(cx, cz, feet);
      if (Math.abs(bottom - feet) > 0.42) continue;
      aidCase(g, cx, bottom - 0.061, cz, 0.58);
      const power = prefs.steady ? 0.44 : 0.63 + 0.29 * sin(run.t * 5);
      g.glow(cx, bottom + 0.28, cz, 0.59, sideInk.ours, power);
      if (!prefs.steady) g.light(cx, bottom + 0.39, cz, sideInk.ours, power * 0.2, 1.68);
    }
  }
}
export function marked(x: number, y: number, z: number, scale = 1) {
  const size = max(0.2, near(x, z) * 0.0125) * scale;
  g.sprite(chevron(), x, y, z, size * 1.29, size);
}

/** All of it, at the mission's time. */
export function drawConquest() {
  const { conquest, t } = run;
  if (!conquest) return;
  const see = battleView(g);
  for (const [n, one] of conquest.posts.entries()) post(one, n, conquest, see);
  battlefieldAir(g, conquest, prefs.steady, see, relief);
  allies(conquest);
  fleet(g, conquest, prefs.steady, see, relief);
  evacuation(g, run, see, prefs.steady);
  reserves(g, conquest, prefs.steady, see, relief, marked);
  const armour = drawArmour(marked, see);
  if (conquest.combined)
    combinedArms(g, conquest.combined.assets, armour?.mounts, run.vehicles, conquest.t, prefs.steady, see, relief);
  drawCrossfire(g, run, prefs.steady);
  armyFire(g, run.works, exposed(run), prefs.steady, see, relief);
  drawFinds(conquest.finds);
  if (conquest.exit.phase !== 'locked') wayOut(conquest.exit, t);
  return armour?.tip;
}
