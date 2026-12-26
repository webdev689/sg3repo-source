// What a mission over open country adds to its ground: the enemy's camps, the machine to start, the cell and where it
// goes, supplies, whoever calls for more and where they break out, and the way out.
import type { SortieJob, SortieState } from '../../rules/operation.ts';
import type { Point } from '../render/g.ts';
import { drawBreach } from './breach.ts';
import { gold, ice, red } from './draw.ts';
import { drawFinds } from './finds.ts';
import { g, near, prefs, run } from './frame.ts';
import { grade } from './level.ts';
import { corners, machine, wayOut, stillRing } from './missionParts.ts';
import { drawCamp } from './nests.ts';
import { dropped, footing, seat } from './settled.ts';
import { lifted, tended } from './sortieTasks.ts';
import { clamp, cos, ease, sin } from './shared.ts';
import { caseBody } from './support.ts';

/** Nothing of a camp is drawn from further than this, metres: the land's own haze has it by then. */
const seen = 420;

/** The cell, upright at a point or as it `lies` where it was put down. */
function cell(x: number, y: number, z: number, lies?: ReturnType<typeof dropped>) {
  const at = (up: number): Point => lies?.at(0, up, 0) ?? [x, y + up, z];
  const block = (up: number, w: number, h: number, tint: string) =>
    g.box(...at(up), w, h, w, tint, 0, lies?.rx, lies?.rz);
  block(0.05, 0.62, 0.1, '#1a232b');
  block(0.13, 0.54, 0.08, '#566570');
  g.rod(at(0.14), at(0.86), 0.2, '#263442', 10);
  for (const up of [0.3, 0.52, 0.74]) g.rod(at(up - 0.035), at(up + 0.035), 0.215, ice, 10);
  for (const up of [0.2, 0.41, 0.63, 0.84]) g.rod(at(up - 0.025), at(up + 0.025), 0.25, '#66757f', 10);
  // Four rails hold its ends apart, and a handle lies over the top.
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const rail = (up: number): Point => lies?.at(i * 0.22, up, j * 0.22) ?? [x + i * 0.22, y + up, z + j * 0.22];
      g.rod(rail(0.1), rail(0.9), 0.032, '#8896a0', 5);
    }
  block(0.9, 0.54, 0.09, '#8896a0');
  block(0.96, 0.3, 0.06, '#ecb451');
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
  const { x, z, yaw } = who.p,
    [u, v] = [x + sin(yaw) * 0.45, z - cos(yaw) * 0.45],
    y = grade(u, v) + 0.6;
  cell(u, y, v);
  alive(u, y + 0.55, v);
}

/** Where the cell goes: four posts round a seat, lit and holding it once it is in, on ground at its highest there. */
function cradle({ x, z }: SortieJob, done: boolean) {
  const ground = seat(x, z, 1),
    y = ground.high,
    arms = corners.map(([i, j]) => [i, j, x + i * 0.62, z + j * 0.62] as const);
  const body = () => {
    footing(x, z, 1, ground, '#2d383f');
    g.box(x, y + 0.1, z, 2, 0.2, 2, '#39454d');
    g.box(x, y + 0.22, z, 1.7, 0.06, 1.7, '#566570');
    g.rod([x, y + 0.2, z], [x, y + 0.31, z], 0.56, '#263442', 8);
    g.rod([x, y + 0.2, z], [x, y + 0.33, z], 0.46, done ? ice : '#8a6a33', 8);
    g.rod([x, y + 0.2, z], [x, y + 0.35, z], 0.4, '#1a232b', 8);
    for (const [i, j, u, v] of arms) {
      // An arm in two lengths that closes over what it holds, on a ram.
      const [foot, elbow, tip]: Point[] = [
        [x + i * 0.78, y + 0.2, z + j * 0.78],
        [x + i * 0.84, y + 1.05, z + j * 0.84],
        [u, y + 1.7, v],
      ] as Point[];
      g.box(x + i * 0.78, y + 0.3, z + j * 0.78, 0.34, 0.2, 0.34, '#263442');
      g.rod(foot!, elbow!, 0.09, '#8896a0', 6);
      g.rod(elbow!, tip!, 0.07, '#8896a0', 6);
      g.rod([x + i * 0.52, y + 0.26, z + j * 0.52], [x + i * 0.8, y + 0.92, z + j * 0.8], 0.04, '#ecb451', 5);
      g.box(...elbow!, 0.22, 0.16, 0.22, '#566570');
      g.box(...tip!, 0.18, 0.12, 0.18, '#1a232b');
    }
    if (done) cell(x, y + 0.3, z);
  };
  g.cache(`cradle/${x}/${z}`, body, [y, done].join(), 'visible');
  for (const [, , u, v] of arms) g.glow(u, y + 1.76, v, 0.42, done ? ice : gold, 0.6);
  if (done) alive(x, y + 0.85, z);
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
      if (done) continue;
      if (job.held) carried();
      else if (lifted(job)) handed(job.by);
      else {
        const { x, z } = job.cell,
          [y, lies] = [grade(x, z), dropped(x, z, 0.31)];
        g.cache(`cell/${job.to.x}/${job.to.z}`, () => cell(x, y, z, lies), [x, y, z].join(), 'visible');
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
