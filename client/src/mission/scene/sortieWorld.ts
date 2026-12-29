// What a mission over open country adds to its ground: the enemy's camps, the machine to start, the cell and where it
// goes, supplies, whoever calls for more and where they break out, and the way out.
import { fieldStation } from '../operations/shiftContractArt.ts';
import type { SortieJob, SortieState } from '../../rules/operation.ts';
import { coal, frame, shining, trim, yellow } from '../operations/siteKit.ts';
import type { Point } from '../render/g.ts';
import { drawBreach } from './breach.ts';
import { gold, ice, red } from './draw.ts';
import { drawFinds } from './finds.ts';
import { g, near, prefs, run } from './frame.ts';
import { boots, grade, relief } from './level.ts';
import { corners, machine, wayOut, stillRing } from './missionParts.ts';
import { drawCamp } from './nests.ts';
import { dropped, footing, seat } from './settled.ts';
import { lifted, tended } from './sortieTasks.ts';
import { clamp, cos, ease, sin } from './shared.ts';
import { caseBody } from './support.ts';

/** Nothing of a camp is drawn from further than this, metres: the land's own haze has it by then. */
const seen = 420;

const charge = shining(parseInt(ice.slice(1), 16));
const incoming = shining(parseInt(gold.slice(1), 16));

/** One cell for the ground, either carrier and the socket. Keep the grab rail and its lugs on the same slope. */
function cell(x: number, y: number, z: number, lies?: ReturnType<typeof dropped>) {
  const at = (up: number, u = 0, v = 0): Point => lies?.at(u, up, v) ?? [x + u, y + up, z + v];
  const block = (up: number, w: number, h: number, tint: string, depth = w, u = 0) =>
    g.box(...at(up, u), w, h, depth, tint, 0, lies?.rx, lies?.rz);
  block(0.05, 0.62, 0.1, '#1a232b');
  block(0.13, 0.54, 0.08, '#566570');
  g.rod(at(0.14), at(0.86), 0.2, '#263442', 10);
  for (const up of [0.3, 0.52, 0.74]) g.rod(at(up - 0.035), at(up + 0.035), 0.215, charge, 10);
  for (const up of [0.2, 0.41, 0.63, 0.84]) g.rod(at(up - 0.025), at(up + 0.025), 0.25, '#66757f', 10);
  for (const [i, j] of corners) {
    const rail = (up: number) => at(up, i * 0.22, j * 0.22);
    g.rod(rail(0.1), rail(0.9), 0.032, '#8896a0', 5);
    g.rod(rail(0.1), rail(0.26), 0.048, frame, 5);
    g.rod(rail(0.75), rail(0.88), 0.048, yellow, 5);
  }
  block(0.9, 0.54, 0.09, '#8896a0');
  block(0.95, 0.34, 0.02, coal);
  for (const side of [-1, 1]) block(0.99, 0.06, 0.12, frame, 0.12, side * 0.18);
  block(1.05, 0.42, 0.047, yellow, 0.087);
}
/** Its light, which faces the eye and beats, so that it is drawn afresh where the cell itself is kept. */
const alive = (x: number, y: number, z: number) =>
  g.glow(x, y, z, 0.95, ice, prefs.steady ? 0.5 : 0.45 + 0.15 * sin(run.t * 3));

/** The cell as the soldier has it under the left arm, low in view. */
function carried() {
  const { cam } = g,
    [ahead, across, down] = [0.95, -0.52, 0.78];
  const [c, s] = [cos(cam.yaw), sin(cam.yaw)];
  const [x, y, z] = [cam.x + s * ahead + c * across, cam.y - down, cam.z - c * ahead + s * across];
  cell(x, y, z);
  alive(x, y + 0.55, z);
}

/** The cell as another commander's soldier has it before them. */
function handed(pad?: number) {
  const who = run.squad?.mates.find(({ slot }) => slot === pad);
  if (!who) return;
  const { x, z, yaw, motion } = who.p,
    [u, v] = [x + sin(yaw) * 0.45, z - cos(yaw) * 0.45],
    y = boots({ x, z, lift: motion?.height ?? -Infinity }) + 0.6;
  cell(u, y, v);
  alive(u, y + 0.55, v);
}

/** The four jaws wait over the empty socket, spread for an incoming cell and lock onto its top plate. */
function cradle(job: Extract<SortieJob, { task: 'carry' }>) {
  const { x, z } = job.to,
    done = job.state === 'done',
    ready = !done && lifted(job),
    ground = seat(x, z, 1),
    y = ground.high,
    angle = done ? -1.22 : ready ? 0.2 : -0.76,
    lamp = done ? charge : ready ? incoming : '#815c31';
  // A fixed-length link turns about each pin. Only its hydraulic ram changes length.
  const reach = 0.725 * sin(angle) * Math.SQRT1_2,
    rise = 0.725 * cos(angle),
    pivot = 0.78;
  const body = () => {
    footing(x, z, 1, ground, '#2d383f');
    g.box(x, y + 0.1, z, 2, 0.2, 2, '#39454d');
    g.box(x, y + 0.22, z, 1.7, 0.06, 1.7, '#566570');
    g.rod([x, y + 0.2, z], [x, y + 0.31, z], 0.56, '#263442', 8);
    g.rod([x, y + 0.2, z], [x, y + 0.33, z], 0.49, lamp, 8);
    g.rod([x, y + 0.2, z], [x, y + 0.35, z], 0.42, coal, 8);
    for (const [i, j] of corners) {
      const at = (r: number, up: number, across = 0): Point => [x + i * (r + across), y + up, z + j * (r - across)];
      const link = (t: number) => at(pivot + reach * t, 1 + rise * t);
      const ram = (t: number) => at(0.49 + (pivot + reach * 0.51 - 0.49) * t, 0.28 + (0.72 + rise * 0.51) * t);
      g.box(...at(pivot, 0.3), 0.34, 0.2, 0.34, '#263442');
      g.rod(at(pivot, 0.35), link(0), 0.105, trim, 6);
      g.rod(at(pivot, 0.38), at(pivot, 0.62), 0.132, frame, 6);
      g.rod(at(pivot, 0.61), at(pivot, 0.68), 0.116, yellow, 6);
      g.rod(at(pivot, 1, -0.13), at(pivot, 1, 0.13), 0.15, coal, 8);
      g.rod(at(pivot, 1, -0.145), at(pivot, 1, 0.145), 0.081, trim, 6);
      g.rod(link(0), link(1), 0.116, '#566570', 4);
      g.rod(link(0.48), link(0.77), 0.125, frame, 4);
      g.rod(link(0.78), link(0.9), 0.122, lamp, 4);
      g.box(...at(0.49, 0.28), 0.16, 0.1, 0.16, frame);
      g.rod(ram(0), ram(0.61), 0.067, '#8a5a33', 6);
      g.rod(ram(0.6), ram(1), 0.038, trim, 6);
      g.box(...link(1), 0.2, 0.16, 0.2, coal);
      g.box(...at(pivot + reach, 1.09 + rise), 0.16, 0.034, 0.16, lamp);
      // Two inward chevrons on each edge of the deck.
      for (const r of [0.67, 0.79]) {
        const point = (u: number, v: number): Point =>
          i === j ? [x + u, y + 0.256, z + j * v] : [x + i * v, y + 0.256, z + u];
        for (const s of [-1, 1])
          g.quad(point(0, r - 0.07), point(s * 0.19, r), point(s * 0.19, r + 0.05), point(0, r - 0.02), lamp);
      }
    }
    if (done) cell(x, y + 0.35, z);
  };
  g.cache(`cradle/${x}/${z}`, body, [ground.low, y, angle].join(), 'visible');
  if (ready || done) {
    const power = ready && !prefs.steady ? 0.58 + 0.18 * sin(run.t * 3) : 0.58;
    for (const [i, j] of corners)
      g.glow(x + i * (pivot + reach), y + 1.12 + rise, z + j * (pivot + reach), 0.42, done ? ice : gold, power);
  }
  if (done) alive(x, y + 0.9, z);
}

function jobs({ jobs: all, t, order }: SortieState) {
  for (const [id, job] of all.entries()) {
    const done = job.state === 'done';
    if (job.task === 'station') {
      if (id === 0 && (order === 2 || order === 6) && !job.fallback) continue;
      const { x, z } = job;
      if (job.mark && !done && order === 7 && near(job.mark.x, job.mark.z) < 100) {
        const h = relief(job.mark.x, job.mark.z) + 3.4;
        g.glow(job.mark.x, h, job.mark.z, 1.1, red, 0.8);
      }
      if (near(x, z) > 130) continue;
      const gear = job.fallback || (order === 4 && id < 2) ? 'kit' : order === 5 ? 'wheel' : 'aerial';
      const ground = seat(x, z, 0.58);
      footing(x, z, 0.58, ground, coal);
      fieldStation(g, x, ground.high, z, prefs.steady ? 0 : t, done, gear);
      if (!job.locked) {
        const lamp = done ? ice : job.state === 'running' ? red : gold;
        g.glow(x, ground.high + (gear === 'kit' ? 0.72 : 1.48), z, 0.74, lamp, 0.57);
        if (!done) stillRing(x, z, 3.6, lamp, true);
      }
    } else if (job.task === 'machine') {
      const runs = job.state === 'running',
        beside = !job.contested && tended(run, job);
      machine(job, job.locked ? undefined : done || (runs && beside) ? ice : runs ? red : gold, {
        mode: done ? 'done' : !runs ? 'idle' : beside ? 'running' : 'paused',
        beats: runs ? (beside ? 4 : 9) : 0,
        full: done ? 1 : (job.span - job.left) / job.span,
        t,
      });
      // It runs only while someone is inside this.
      if (runs) {
        stillRing(job.x, job.z, job.beside, beside ? ice : red, !beside);
        if (order === 1 || order === 6) stillRing(job.x, job.z, 9, job.contested ? red : gold, true);
      }
    } else if (job.task === 'carry') {
      cradle(job);
      if (done) continue;
      if (job.held) carried();
      else if (lifted(job)) handed(job.by);
      else {
        const { x, z } = job.cell,
          y = relief(x, z),
          lies = dropped(x, z, 0.31, y);
        g.cache(
          `cell/${job.to.x}/${job.to.z}`,
          () => cell(x, y, z, lies),
          [x, y, z, lies.rx, lies.rz].join(),
          'visible',
        );
        alive(...lies.at(0, 0.55, 0));
      }
    }
  }
}

/** Whoever calls for more stands under a shaft of red that reaches higher the longer they are let. */
function caller({ call }: SortieState, t: number) {
  const foe = call && run.host.find(({ id, hp }) => id === call.id && hp > 0);
  if (!foe || !call) return;
  const part = clamp(1 - call.left / call.span),
    y = (foe.lift ?? grade(foe.x, foe.z)) + (foe.kind === 'skitter' ? 0.9 : 1.9),
    high = 3 + 34 * ease(part);
  g.rod([foe.x, y, foe.z], [foe.x, y + high, foe.z], 0.05 + 0.05 * part, red, 5);
  g.glow(foe.x, y, foe.z, 1.5, red, prefs.steady ? 0.8 : 0.65 + 0.3 * sin(t * 26));
  g.glow(foe.x, y + high, foe.z, 2.4, '#ffb06b', 0.55 + 0.4 * part);
  g.light(foe.x, y, foe.z, red, 0.5, 7);
}

/** All of it, at the mission's time. */
export function drawSortie() {
  const { sortie, t } = run;
  if (!sortie) return;
  for (const [id, camp] of sortie.camps.entries()) if (near(camp.x, camp.z) < seen) drawCamp(camp, id, sortie.t);
  jobs(sortie);
  for (const { x, z, opened } of sortie.caches) {
    if (near(x, z) > seen) continue;
    const [y, open] = [grade(x, z), opened === null ? 0 : 1];
    g.cache(`case/${x}/${z}`, () => caseBody(x, y, z, 0, open, dropped(x, z, 0.89)), [y, open].join(), 'visible');
    if (!open) g.glow(x, y + 1.3, z, 0.9, '#69f6ed', 0.5);
  }
  drawFinds(sortie.finds);
  caller(sortie, t);
  drawBreach(sortie);
  wayOut(sortie.exit, t);
}
