import { pendantName } from './marketPlan.ts';
import type { CourtPulse } from '../platform/courtPulse.ts';
import { artBatch } from './artBatch.ts';
import { districtAssets } from './districts.ts';
import type { ArtName } from '../platform/art.ts';
import { fetchArt } from '../platform/fetchArt.ts';
import { basis, diff, dot, mix, plus, scaled, type V, type View, type Pose } from './raumPath.ts';

type Track = [number, number, number, number];
export type Rect = [number, number, number, number];
export interface Part {
  id: string;
  first: number;
  count: number;
  track: Track[];
  /** Local metres per carrier unit for flights sharing the Keel geometry. */
  keelScale?: number;
  min: V;
  max: V;
}
export interface Person {
  id: string;
  outfit: number;
  seat?: { height: number };
  name: string;
  role: string;
  lines: string[];
  track: [number, number, number, string, number][];
}
export type Lamp = [V, number, V, number, string | null];
export interface City {
  pulse?: CourtPulse;
  parts: Part[];
  tex: Record<string, Rect>;
  lights: Lamp[];
  glows: Lamp[];
  // A hanging row can supply its fixed rail angle in the world XZ plane after the workshop moves.
  flora: [number, number, number, number, number, string, number?][];
  movers: { name: string; lit: boolean; pts: V[]; track: V[]; skyward?: boolean }[];
  blocks: { x: number; z: number; c: number; s: number; w: number; d: number }[];
  people: Person[];
  cutData: {
    clips: Record<string, number[]>[];
    periods: Record<string, number>;
    aliases: Record<string, string>;
    once: string[];
    samples: string;
    poses: string;
  };
}
async function read() {
  const stream = (await fetchArt('raum/scene')).body!;
  const data = await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const len = new DataView(data).getUint32(0, true);
  const city = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, len))) as City;
  const offset = 4 + Math.ceil(len / 4) * 4;
  const vertices = new Float32Array(data, offset);
  if (vertices.length !== city.parts.reduce((n, part) => n + part.count * 12, 0))
    throw new Error('Incomplete Raum geometry');
  city.cutData.samples = atob(city.cutData.samples);
  city.cutData.poses = atob(city.cutData.poses);
  return { city, vertices };
}
export async function cityAssets() {
  const image = async (name: ArtName) =>
    createImageBitmap(await (await fetchArt(name)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const [scene, atlas, actors, materials, sky, copper] = await artBatch([
    read(),
    image('raum/atlas'),
    image('raum/actors'),
    image('raum/materials'),
    image('raum/sky'),
    image('raum/copper'),
  ]);
  try {
    return { city: scene.city, ...districtAssets(scene, atlas, copper), actors, materials, sky };
  } catch (error) {
    actors.close();
    materials.close();
    sky.close();
    throw error;
  } finally {
    atlas.close();
    copper.close();
  }
}
export const courierName = 'Perimeter / Courier ascent';
export const shuttleName = 'Flight / Kestrel 07';
export const shipName = 'Iron Vow';
export function shortest(a: number, b: number, fraction: number) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * fraction;
}
export function pair<T>(path: T[], frame: number): [T, T, number] {
  const index = Math.floor(frame) % path.length;
  return [path[index]!, path[(index + 1) % path.length]!, frame - Math.floor(frame)];
}
export const residentHz = 6;
export function resident(person: Person, t: number) {
  const [a, b, fraction] = pair(person.track, t * residentHz);
  return {
    x: mix(a[0], b[0], fraction),
    z: mix(a[1], b[1], fraction),
    yaw: shortest(a[2], b[2], fraction),
    action: a[3],
    age: a[4] + fraction / residentHz,
  };
}
export interface ResidentFrame {
  /** Arrival/departure amount shown, from soles to head. */
  transfer?: number;
  /** A signed receipt is the only cause of a packing stroke. */
  packing?: { counter: number; age: number; reclaim: boolean };
  /** Ambient, authored speech bound to this particular turn. */
  remark?: string;
  response?: string;
  /** Local animation time for shifts and visits that start away from the city clock. */
  trackTime?: number;
  wounded?: boolean;
  person: Person;
  pose: ReturnType<typeof resident>;
}
export function position(pose: Pose, local: V): V {
  const [x, y, z] = basis(pose[3], pose[4], pose[5]);
  return plus([pose[0], pose[1], pose[2]], plus(plus(scaled(x, local[0]), scaled(y, local[1])), scaled(z, local[2])));
}
export const rest: Pose = [0, 0, 0, 0, 0, 0];
export function motion(part: Part, t: number, cam: View, steady = false): Pose | null {
  if (part.id === shipName) return cam.hull;
  if (part.id === shuttleName) return cam.shuttle;
  if (t < 30.3) return null;
  if (
    t < 52.5 &&
    !part.id.startsWith('Flight') &&
    !part.id.startsWith('Perimeter') &&
    Math.max(...part.max, ...part.min.map(Math.abs)) < 32
  )
    return null;
  if (!part.track.length) return rest;
  const [a, b, fraction] = pair(part.track, steady && part.id === pendantName ? 0 : t * 10);
  const gate = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 80 ? 0 : fraction;
  const pose: Pose = [
    mix(a[0], b[0], gate),
    mix(a[1], b[1], gate),
    mix(a[2], b[2], gate),
    shortest(a[3], b[3], gate),
    0,
    0,
  ];
  // Only the launch track was authored for a +X nose. Follow the rising
  // trajectory, hiding the reset frame when the route wraps off stage.
  if (part.id === courierName) {
    const deltaX = b[0] - a[0],
      deltaZ = b[2] - a[2];
    if (Math.hypot(deltaX, deltaZ) > 80) return null;
    pose[3] = Math.atan2(-deltaX, -deltaZ);
    pose[4] = Math.atan2(b[1] - a[1], Math.hypot(deltaX, deltaZ));
  }
  return pose;
}
export function visible(part: Part, pose: Pose, cam: View, aspect: number, tan: number): boolean {
  const centre = diff(position(pose, scaled(plus(part.min, part.max), 0.5)), cam.eye);
  const radius = Math.hypot(...diff(part.max, part.min)) * 0.5;
  const z = dot(cam.front, centre);
  if (z < -radius) return false;
  return (
    Math.abs(dot(cam.right, centre)) <= z * tan * aspect + radius * Math.hypot(1, tan * aspect) &&
    Math.abs(dot(cam.up, centre)) <= z * tan + radius * Math.hypot(1, tan)
  );
}
export function localPoint(poses: Map<string, Pose>, vector: V, id: string | null) {
  if (!id) return vector;
  const pose = poses.get(id);
  return pose ? position(pose, vector) : null;
}
