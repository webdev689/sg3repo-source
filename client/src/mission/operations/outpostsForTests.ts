import { fortify, type Outpost } from './conquestWorks.ts';
import { random } from './land.ts';
import type { Region } from './regions.ts';
import { OpenGround } from './sortiePlan.ts';

// A clear patch for the full kit. The tests in conquestPlan deploy on real terrain through the mission door.
export const flat = {
  height: () => 2,
  bed: () => 2,
  roads: [],
  trails: [],
  roadDistance: () => 70,
  radius: 768,
} as unknown as Region;
export const ground = new OpenGround(flat, { x: 0, z: 0 }, []);
ground.flood(ground.near({ x: 0, z: 0 }), 1, 2);
export const flags = [-222, -111, 0, 111, 222].map((x) => ({ x, z: 0 }));
export const sides = { ours: 'Crimson', theirs: 'Jovian', attacks: true, garrison: null } as const;
export const { parts, outposts } = fortify(ground, flags, sides, () => true, 4096, random(42))!;
export const one = (kind: Outpost['kind']) => outposts.find((p) => p.kind === kind)!;
