// The landing map on a briefing's canvas: the mission's own ground from above, everything the enemy holds on it, the
// jobs, the way out, where the squad lands and where the others would. Each mark has a shape of its own as well as a
// color.
import { RELAY_POST } from '../../../shared/rooms/rally.ts';
import { MARKS } from '../../../shared/war/fleet.ts';
import { campMark } from '../platform/campMark.ts';
import type { BriefDrop, BriefMap, CampSize } from '../platform/briefing.ts';
import { kit } from '../platform/kitSurface.ts';
import { postMark } from '../platform/postMark.ts';
import type { Mark } from './briefingCompany.ts';

type Pen = CanvasRenderingContext2D;
interface Point {
  readonly x: number;
  readonly z: number;
}
const night = '#06121e',
  amber = '#ffd082',
  way = '#8fb8ff',
  warn = '#ff766a',
  { ice, text: paper } = kit;
/** How far past a place's guards they see a soldier in the open, metres (`bands.rs`), and how far shots carry. */
export const sees = 30,
  hears = 48;

/** Whether the squad lands far enough from the point asked for to say so: the ground is known every 4 m. */
export const shifted = ({ why, moved }: BriefDrop) => !!why && moved >= 8;

/** Where a point of the ground is on a map `size` pixels across, and back. */
export function onMap({ middle, reach }: Pick<BriefMap, 'middle' | 'reach'>, size: number) {
  const scale = size / (2 * reach);
  return {
    scale,
    across: (x: number) => (x - middle.x + reach) * scale,
    down: (z: number) => (z - middle.z + reach) * scale,
    ground: (left: number, top: number): Point => ({
      x: middle.x - reach + left / scale,
      z: middle.z - reach + top / scale,
    }),
  };
}

function ring(pen: Pen, x: number, y: number, radius: number, ink: string, width: number, dash: number[] = []) {
  pen.beginPath();
  pen.setLineDash(dash);
  pen.arc(x, y, radius, 0, Math.PI * 2);
  pen.strokeStyle = ink;
  pen.lineWidth = width;
  pen.stroke();
  pen.setLineDash([]);
}
function line(
  pen: Pen,
  points: readonly (readonly [number, number])[],
  ink: string,
  width: number,
  dash: number[] = [],
) {
  pen.beginPath();
  pen.setLineDash(dash);
  for (const [n, [x, y]] of points.entries()) pen[n ? 'lineTo' : 'moveTo'](x, y);
  pen.strokeStyle = ink;
  pen.lineWidth = width;
  pen.stroke();
  pen.setLineDash([]);
}

/** Where the squad lands: a pad with a chevron coming down on it. */
function landMark(pen: Pen, x: number, y: number, k: number, ink: string = ice) {
  pen.beginPath();
  pen.arc(x, y, 8.5 * k, 0, Math.PI * 2);
  pen.fillStyle = `${night}d8`;
  pen.fill();
  ring(pen, x, y, 8.5 * k, night, 4 * k);
  ring(pen, x, y, 8.5 * k, ink, 2 * k);
  for (const rise of [3.6, -0.6])
    line(
      pen,
      [
        [x - 3.6 * k, y - rise * k],
        [x, y + (3.4 - rise) * k],
        [x + 3.6 * k, y - rise * k],
      ],
      ink,
      1.8 * k,
    );
}
/** Where one of the Company would land: a pin with their initial, and their name beside it, toward the map's middle. */
export function mateMark(pen: Pen, x: number, y: number, { name, yours }: Pick<Mark, 'name' | 'yours'>, k: number) {
  const ink = yours ? kit.gold : paper,
    top = y - 15 * k;
  pen.beginPath();
  pen.moveTo(x, y);
  pen.lineTo(x - 5 * k, top + 5 * k);
  pen.arc(x, top, 7.5 * k, Math.PI * 0.75, Math.PI * 0.25);
  pen.closePath();
  pen.fillStyle = night;
  pen.fill();
  pen.strokeStyle = ink;
  pen.lineWidth = 1.7 * k;
  pen.stroke();
  pen.fillStyle = ink;
  pen.font = `600 ${10 * k}px Space, sans-serif`;
  pen.textAlign = 'center';
  pen.fillText([...name][0]?.toUpperCase() ?? '', x, top + 3.6 * k);
  if (yours) return;
  pen.font = `500 ${10 * k}px DM, monospace`;
  const right = x > pen.canvas.width / 2,
    beside = x + (right ? -11 : 11) * k,
    room = right ? beside : pen.canvas.width - beside;
  // Leave the initial alone when the name would run into the compass, the scale or the canvas edge.
  if (pen.measureText(name).width + 24 * k > room) return;
  pen.textAlign = right ? 'right' : 'left';
  pen.lineWidth = 3 * k;
  pen.strokeStyle = night;
  pen.strokeText(name, beside, top + 3.6 * k);
  pen.fillText(name, beside, top + 3.6 * k);
}
/** A job by its number, as the compass and the wrist mark it. */
function jobMark(pen: Pen, x: number, y: number, number: string, k: number, lit = false) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(Math.PI / 4);
  const half = 7.5 * k;
  pen.fillStyle = lit ? amber : night;
  pen.fillRect(-half, -half, half * 2, half * 2);
  pen.strokeStyle = lit ? paper : amber;
  pen.lineWidth = 1.5 * k;
  pen.strokeRect(-half, -half, half * 2, half * 2);
  pen.rotate(-Math.PI / 4);
  pen.fillStyle = lit ? night : amber;
  pen.font = `600 ${11.5 * k}px Space, sans-serif`;
  pen.textAlign = 'center';
  pen.fillText(number, 0, 4 * k);
  pen.restore();
}
/** The way out: a pad with a chevron going up from it. */
function exitMark(pen: Pen, x: number, y: number, k: number) {
  pen.beginPath();
  pen.arc(x, y, 7 * k, 0, Math.PI * 2);
  pen.fillStyle = way;
  pen.fill();
  ring(pen, x, y, 7 * k, night, 1.4 * k);
  line(
    pen,
    [
      [x - 3.4 * k, y + 1.8 * k],
      [x, y - 2.4 * k],
      [x + 3.4 * k, y + 1.8 * k],
    ],
    night,
    2 * k,
  );
}
/** A gate's bars from above, and outside an outer one the way they come in by. */
function gateMark(pen: Pen, x: number, y: number, turn: number, inner: boolean, half: number, k: number) {
  const [outX, outY] = [Math.sin(turn), -Math.cos(turn)];
  line(
    pen,
    [
      [x - outY * half, y + outX * half],
      [x + outY * half, y - outX * half],
    ],
    inner ? ice : paper,
    3 * k,
  );
  if (inner) return;
  const [tipX, tipY] = [x + outX * 7 * k, y + outY * 7 * k];
  pen.beginPath();
  pen.moveTo(tipX, tipY);
  for (const side of [1, -1])
    pen.lineTo(tipX + outX * 9 * k - outY * 5 * k * side, tipY + outY * 9 * k + outX * 5 * k * side);
  pen.closePath();
  pen.fillStyle = warn;
  pen.fill();
}

export interface Shown {
  readonly map: BriefMap;
  readonly drop: BriefDrop;
  /** Where the pointer is over the map. */
  readonly aim?: BriefDrop | undefined;
  /** The job looked at, by its place in the map's. */
  readonly job?: number | undefined;
  readonly marks?: readonly Mark[];
}

/** How near a mark a press takes it, metres of a map that shows `reach` from its middle. */
export const nearMark = (marks: readonly Mark[], { x, z }: Point, reach: number) =>
  marks.find((mark) => Math.hypot(mark.x - x, mark.z - z) < reach * 0.045);

/** Paints the map `size` pixels across, `dense` of them to one of the page's. */
export function paintMap(pen: Pen, { map, drop, aim, job: lit, marks = [] }: Shown, size: number, dense: number) {
  const { reach, camps, jobs, gates, posts, exit, picture, west, north, metres, kind } = map,
    { scale, across, down } = onMap(map, size),
    // The marks keep to a size that can be read, and shrink a little on a small map.
    k = dense * Math.max(0.78, Math.min(1.5, size / dense / 560)),
    mid = size / 2;
  pen.clearRect(0, 0, size, size);
  pen.save();
  if (kind !== 'hold' && kind !== 'expedition') {
    pen.beginPath();
    pen.arc(mid, mid, mid - dense, 0, Math.PI * 2);
    pen.clip();
  }
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(picture, across(west), down(north), metres * scale, metres * scale);
  const step = kind === 'hold' || kind === 'expedition' ? 50 : 100;
  for (let n = -Math.floor(reach / step); n <= reach / step; n++) {
    const place = mid + n * step * scale;
    line(
      pen,
      [
        [place, 0],
        [place, size],
      ],
      kit.grid,
      dense,
    );
    line(
      pen,
      [
        [0, place],
        [size, place],
      ],
      kit.grid,
      dense,
    );
  }
  pen.restore();
  if (kind !== 'hold' && kind !== 'expedition') {
    ring(pen, mid, mid, mid - dense, `${ice}a0`, 1.5 * dense);
    // Compass bearings at 5° intervals, with the cardinal points and every 30° picked out.
    for (let i = 0; i < 72; i++) {
      const angle = (i * Math.PI) / 36,
        long = i % 6 === 0;
      const tick = (inset: number): [number, number] => [
        mid + Math.sin(angle) * (mid - inset * k),
        mid - Math.cos(angle) * (mid - inset * k),
      ];
      line(
        pen,
        [tick(2), tick(i % 18 === 0 ? 13 : long ? 8 : 4)],
        long ? ice : '#b8d2d677',
        long ? 1.5 * dense : dense,
      );
    }
  }

  for (const spot of aim ? [drop, aim] : [drop]) {
    const camp = spot.camp === undefined ? undefined : camps[spot.camp];
    if (camp && spot.near! < 170)
      ring(pen, across(camp.x), down(camp.z), (camp.reach + sees) * scale, `${warn}b0`, 1.2 * dense, [4 * k, 4 * k]);
  }
  for (const camp of camps) campMark(pen, across(camp.x), down(camp.z), camp, k);
  for (const { x, z, turn, inner } of gates) gateMark(pen, across(x), down(z), turn, inner, 6 * scale, k);
  exitMark(pen, across(exit.x), down(exit.z), k);
  if (map.flank) {
    const { x, z } = map.flank;
    pen.save();
    pen.translate(across(x), down(z));
    pen.rotate(Math.PI / 4);
    pen.fillStyle = night;
    pen.fillRect(-8 * k, -8 * k, 16 * k, 16 * k);
    pen.strokeStyle = amber;
    pen.lineWidth = 2 * k;
    pen.strokeRect(-6 * k, -6 * k, 12 * k, 12 * k);
    pen.fillStyle = amber;
    pen.fillRect(-2 * k, -2 * k, 4 * k, 4 * k);
    pen.restore();
  }
  for (const [index, { x, z, letter, holder }] of posts.entries()) {
    if (map.fleet && map.fleet.ours < MARKS && index === RELAY_POST)
      ring(pen, across(x), down(z), 14 * k, amber, 2 * k, [4 * k, 3 * k]);
    if (index === lit) ring(pen, across(x), down(z), 16 * k, amber, 1.8 * k);
    postMark(pen, across(x), down(z), { letter, holder }, k * (index === lit ? 1.4 : 1.15));
  }
  for (const job of jobs) {
    if (job.task !== 'carry') continue;
    const [x, y] = [across(job.to.x), down(job.to.z)];
    line(pen, [[across(job.x), down(job.z)], [x, y]], `${amber}b0`, 1.3 * dense, [3 * k, 4 * k]); // prettier-ignore
    pen.fillStyle = night;
    pen.fillRect(x - 4.5 * k, y - 4.5 * k, 9 * k, 9 * k);
    pen.strokeStyle = amber;
    pen.lineWidth = 1.5 * k;
    pen.strokeRect(x - 4.5 * k, y - 4.5 * k, 9 * k, 9 * k);
  }
  for (const [n, job] of jobs.entries()) {
    const x = across(job.x),
      y = down(job.z);
    if (job.task === 'contract' && job.mode === 'choice') ring(pen, x, y, 14 * k, amber, 1.6 * k, [4 * k, 3 * k]);
    jobMark(pen, x, y, String(n + 1), n === lit ? k * 1.25 : k, n === lit);
  }

  let [landX, landY] = [across(drop.x), down(drop.z)];
  // Keep the job number or command post letter readable beside the landing.
  for (const { x, z } of posts.length ? posts : jobs) {
    const [aside, below] = [landX - across(x), landY - down(z)],
      far = Math.hypot(aside, below);
    if (!far) {
      landY += 22 * k;
      continue;
    }
    if (far >= 22 * k) continue;
    const out = (22 * k) / far - 1;
    [landX, landY] = [landX + aside * out, landY + below * out];
  }
  if (shifted(drop)) moved(pen, across(drop.asked.x), down(drop.asked.z), landX, landY, k);
  landMark(pen, landX, landY, k * 1.2);
  for (const mark of marks) mateMark(pen, across(mark.x), down(mark.z), mark, k * 1.1);
  if (aim) {
    const [x, y] = [across(aim.x), down(aim.z)];
    if (shifted(aim)) moved(pen, across(aim.asked.x), down(aim.asked.z), x, y, k);
    pen.save();
    pen.globalAlpha = 0.8;
    ring(pen, x, y, 9 * k, paper, 1.5 * k, [3 * k, 2.6 * k]);
    pen.restore();
  }

  // North, and how far a hundred metres is, in the corners a round map leaves.
  pen.fillStyle = paper;
  pen.font = `500 ${11 * k}px DM, monospace`;
  pen.textAlign = 'center';
  pen.fillText('N', size - 14 * k, 13 * k);
  pen.beginPath();
  pen.moveTo(size - 14 * k, 17 * k);
  pen.lineTo(size - 9 * k, 28 * k);
  pen.lineTo(size - 14 * k, 25 * k);
  pen.lineTo(size - 19 * k, 28 * k);
  pen.closePath();
  pen.fillStyle = ice;
  pen.fill();
  const long = step * scale,
    base = size - 6 * k;
  const foot = base - 5 * k,
    end = 2 * k + long;
  // On night, for a place whose own walls reach this corner.
  pen.fillStyle = night;
  pen.fillRect(0, base - 19 * k, end + 2 * k, 23 * k);
  line(pen, [[2 * k, foot], [2 * k, base], [end, base], [end, foot]], paper, 1.4 * dense); // prettier-ignore
  pen.fillStyle = paper;
  pen.textAlign = 'left';
  pen.fillText(`${step} m`, 2 * k, base - 9 * k);
}

/** A cross on the point asked for, and a line of dots to where the squad comes down in place of it. */
function moved(pen: Pen, fromX: number, fromY: number, x: number, y: number, k: number) {
  line(pen, [[fromX, fromY], [x, y]], amber, 1.6 * k, [1.6 * k, 3.4 * k]); // prettier-ignore
  const half = 4 * k;
  for (const [ink, width] of [
    [night, 4],
    [amber, 2],
  ] as const)
    // prettier-ignore
    for (const side of [1, -1])
      line(pen, [[fromX - half, fromY - half * side], [fromX + half, fromY + half * side]], ink, width * k);
}

/** One mark of the map's key on a canvas 48 dots square, drawn as the map draws it. */
export function keyMark(pen: Pen, mark: string) {
  const middle = [pen, 24, 24] as const;
  if (mark === 'land') landMark(...middle, 2);
  else if (mark === 'job') jobMark(...middle, '1', 1.9);
  else if (mark === 'exit') exitMark(...middle, 2.2);
  else if (mark === 'ours' || mark === 'theirs' || mark === 'neither')
    postMark(...middle, { letter: '', holder: mark === 'neither' ? null : mark }, 2);
  else if (mark === 'outer' || mark === 'inner')
    gateMark(pen, 24, mark === 'outer' ? 36 : 24, 0, mark === 'inner', 15, 1.7);
  else campMark(...middle, { size: mark as CampSize }, 1.7);
}

/** Paints on `canvas` what is `shown` now, once a frame at most whatever moved, and again as its size changes. */
export function mapView(canvas: HTMLCanvasElement, shown: () => Parameters<typeof paintMap>[1] | undefined) {
  let due = 0;
  function paint() {
    due ||= requestAnimationFrame(() => {
      due = 0;
      const pen = canvas.getContext('2d'),
        dense = Math.min(2, window.devicePixelRatio || 1),
        size = Math.round(canvas.clientWidth * dense),
        scene = shown();
      if (!pen || !scene || !size) return;
      if (canvas.width !== size) canvas.width = canvas.height = size;
      paintMap(pen, scene, size, dense);
    });
  }
  const resized = new ResizeObserver(paint);
  resized.observe(canvas);
  return {
    paint,
    stop: () => {
      resized.disconnect();
      cancelAnimationFrame(due);
    },
  };
}
