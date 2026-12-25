// What a mission over open country adds to its ground: the enemy's camps, the machine to start, the cell and where it
// goes, supplies, whoever calls for more and where they break out, and the way out. Plain shapes for the machine, the
// cell and its cradle: what each looks like is the owner's to say.
import type { SortieJob, SortieState } from '../../rules/operation.ts';
import type { Point } from '../render/g.ts';
import { gold, ice, red } from './draw.ts';
import { drawFinds } from './finds.ts';
import { g, near, prefs, run } from './frame.ts';
import { grade } from './level.ts';
import { groundRing, machine, wayOut, stillRing } from './missionParts.ts';
import { drawCamp } from './nests.ts';
import { dropped, footing, seat } from './settled.ts';
import { lifted, tended } from './sortieTasks.ts';
import { nearest, type Place } from './wayHud.ts';
import { clamp, cos, ease, pi, sin } from './shared.ts';
import { caseBody } from './support.ts';

/** Nothing of a camp is drawn from further than this, metres: the land's own haze has it by then. */
const seen = 420;

/** The cell, upright at a point or as it `lies` where it was put down. */
function cell(x: number, y: number, z: number, lit: boolean, lies?: ReturnType<typeof dropped>) {
  const at = (up: number): Point => lies?.at(0, up, 0) ?? [x, y + up, z];
  g.box(...at(0.08), 0.62, 0.16, 0.62, '#263442', 0, lies?.rx, lies?.rz);
  g.rod(at(0.14), at(0.86), 0.24, '#566570', 10);
  for (const up of [0.3, 0.52, 0.74]) g.rod(at(up - 0.03), at(up + 0.03), 0.255, ice, 10);
  g.box(...at(0.92), 0.5, 0.12, 0.5, '#8896a0', 0, lies?.rx, lies?.rz);
  if (lit) g.glow(...at(0.55), 0.95, ice, prefs.steady ? 0.5 : 0.45 + 0.15 * sin(run.t * 3));
}

/** The cell as the soldier has it under the left arm, low in view. */
function carried() {
  const { cam } = g,
    [ahead, across, down] = [0.95, -0.52, 0.78];
  const [c, s] = [cos(cam.yaw), sin(cam.yaw)];
  cell(cam.x + s * ahead + c * across, cam.y - down, cam.z - c * ahead + s * across, true);
}

/** The cell as another commander's soldier has it before them. */
function handed(pad?: number) {
  const who = run.squad?.mates.find(({ slot }) => slot === pad);
  if (!who) return;
  const { x, z, yaw } = who.p,
    [u, v] = [x + sin(yaw) * 0.45, z - cos(yaw) * 0.45];
  cell(u, grade(u, v) + 0.6, v, true);
}

/** Where the cell goes: four posts round a seat, lit once it is in, on ground at its highest there. */
function cradle({ x, z }: SortieJob, done: boolean) {
  const ground = seat(x, z, 1),
    y = ground.high;
  footing(x, z, 1, ground, '#2d383f');
  g.box(x, y + 0.1, z, 2, 0.2, 2, '#39454d');
  g.box(x, y + 0.26, z, 0.9, 0.14, 0.9, '#263442');
  for (const [i, j] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const) {
    g.rod([x + i * 0.8, y + 0.2, z + j * 0.8], [x + i * 0.62, y + 1.7, z + j * 0.62], 0.08, '#8896a0', 6);
    g.glow(x + i * 0.62, y + 1.76, z + j * 0.62, 0.42, done ? ice : gold, 0.6);
  }
}

function jobs({ jobs: all, t }: SortieState) {
  for (const job of all) {
    const done = job.state === 'done';
    if (job.task === 'machine') {
      const runs = job.state === 'running',
        beside = tended(run, job);
      machine(job, done ? ice : gold, {
        beats: runs ? (beside ? 4 : 9) : 0,
        full: done ? 1 : 1 - job.left / job.span,
        t,
      });
      // It runs only while someone is inside this.
      if (runs) stillRing(job.x, job.z, job.beside, beside ? ice : red, !beside);
    } else if (job.task === 'carry') {
      cradle({ ...job, ...job.to }, done);
      if (done) cell(job.to.x, seat(job.to.x, job.to.z, 1).high + 0.3, job.to.z, true);
      else if (job.held) carried();
      else if (lifted(job)) handed(job.by);
      else {
        const { x, z } = job.cell;
        cell(x, grade(x, z), z, true, dropped(x, z, 0.31));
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

/** One place those it called come up: the ground cracks for as long as they take, then throws them out. */
function mouth({ x, z }: Place, { left, span }: NonNullable<SortieState['breach']>, t: number) {
  const y = grade(x, z),
    open = left <= 0,
    part = open ? 1 : clamp(1 - left / span),
    reach = 1.2 + 4.4 * ease(part);
  const cracks = () => {
    groundRing(x, z, reach + 0.6, red, !open, 0.05);
    for (let n = 0; n < 11; n++) {
      let [a, r] = [(n * 2 * pi) / 11 + sin(n * 9.1) * 0.2, 0.2];
      let from: Point = [x, y + 0.05, z];
      while (r < reach) {
        r += 0.8;
        a += sin(n * 5 + r * 3) * 0.24;
        const [u, v] = [x + cos(a) * r, z + sin(a) * r],
          to: Point = [u, grade(u, v) + 0.05, v];
        g.rod(from, to, 0.07 * (1.2 - r / 7), r > reach - 1 ? '#ff8b5a' : '#c91e45', 4);
        from = to;
      }
    }
  };
  // Once open it stays as it is for as long as more come out of it.
  if (open) g.cache(`mouth/${x}/${z}`, cracks, String(y), 'visible');
  else cracks();
  const beat = prefs.steady ? 0.6 : 0.5 + 0.4 * sin(t * (4 + 14 * part));
  g.glow(x, y + 0.4, z, 2 + 3 * part, '#ff3d2e', open ? 0.9 : beat * (0.4 + 0.6 * part));
}

/** Every mouth of a breach. A frame has one point light, so the nearest has it. */
function breach({ breach: at }: SortieState, t: number) {
  if (!at) return;
  for (const place of at.mouths) if (near(place.x, place.z) < seen) mouth(place, at, t);
  const { x, z } = nearest(run.p, at.mouths),
    part = clamp(1 - at.left / at.span);
  g.light(x, grade(x, z) + 1, z, red, 0.25 + 0.5 * part, 12);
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
  breach(sortie, t);
  wayOut(sortie.exit, t);
}
