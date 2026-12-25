// What a fight for command posts adds to its ground: a mast at each post, whose flag comes down and goes up as it is
// taken, the circle it is taken in, a mark over every soldier who fights beside the squad, and the way out. A flag has
// its side's colour, as the lamp and the circle do, with a band of its army's and the post's letter.
import { inkOf, letters, sideInk } from '../../platform/postMark.ts';
import type { ConquestPost, ConquestState } from '../../rules/operation.ts';
import { accents } from '../arms/bladeAtlas.ts';
import type { Point } from '../render/g.ts';
import { drawArmour } from './conquestArmour.ts';
import { drawFinds } from './finds.ts';
import { g, near, prefs, run } from './frame.ts';
import { grade } from './level.ts';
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
  floorStamp(`flag${side}${army}${letter}${way}`, 58, 36, (pen) => {
    pen.fillStyle = sideInk[side];
    pen.fillRect(0, 0, 58, 36);
    pen.fillStyle = '#ffffff2e';
    pen.fillRect(0, 0, 58, 3);
    pen.fillStyle = '#06101b38';
    pen.fillRect(0, 30, 58, 6);
    pen.fillStyle = '#0a1622';
    pen.fillRect(0, 0, 15, 36);
    pen.fillStyle = accents[army];
    pen.fillRect(2, 0, 11, 36);
    pen.fillStyle = '#0a1622';
    pen.font = '700 27px Space, sans-serif';
    pen.textAlign = 'center';
    pen.translate(37, 28);
    pen.scale(way, 1);
    pen.fillText(letter, 0, 0);
  });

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
  { x, z, radius, holder, hold }: ConquestPost,
  letter: string,
  { ours, theirs, t }: ConquestState<unknown>,
) {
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
  g.glow(x, y + mast + 0.2, z, max(0.7, off * 0.012), ink, prefs.steady ? 0.8 : 0.7 + 0.2 * sin(t * 2.4 + x));
  if (off > detail) return;
  const stand = () => {
    footing(x, z, 1.15, ground, '#1a232b');
    g.box(x, y + 0.09, z, 2.3, 0.18, 2.3, '#2d383f');
    g.box(x, y + 0.24, z, 1.5, 0.14, 1.5, '#4b5963');
    g.rod([x, y + 0.3, z], [x, y + 1.1, z], 0.17, '#39454d', 8);
    g.rod([x, y + 1.1, z], [x, y + 1.18, z], 0.2, ink, 8);
    for (const [i, j] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const)
      // prettier-ignore
      g.rod([x + i * 0.95, y + 0.16, z + j * 0.95], [x + i * 0.12, y + 1.5, z + j * 0.12], 0.045, '#8896a0', 4);
    groundRing(x, z, radius, ink, holder !== 'ours', 0.05);
  };
  g.cache(`post/${letter}`, stand, [x, y, z, radius, holder].join(), 'visible');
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
function allies({ friends }: NonNullable<typeof run.conquest>) {
  for (const { x, z, hp, t, appearance } of friends) {
    if (hp <= 0 || t < 0 || appearance < 1) continue;
    marked(x, grade(x, z) + 2.02, z);
  }
}
function marked(x: number, y: number, z: number, scale = 1) {
  const size = max(0.2, near(x, z) * 0.0125) * scale;
  g.sprite(chevron(), x, y, z, size * 1.29, size);
}

/** All of it, at the mission's time. */
export function drawConquest() {
  const { conquest, t } = run;
  if (!conquest) return;
  for (const [n, one] of conquest.posts.entries()) post(one, letters[n]!, conquest);
  allies(conquest);
  drawArmour(marked);
  drawFinds(conquest.finds);
  if (conquest.exit.phase !== 'locked') wayOut(conquest.exit, t);
}
