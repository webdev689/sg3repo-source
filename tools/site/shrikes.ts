// A field-guide sheet sampled from the game’s own four-wing rig. Keep the originals in the website pack untouched.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { latticeLook } from '../../client/src/mission/hostiles/appearance.ts';
import { w, h } from '../../client/src/mission/hostiles/shrikeInk.ts';
import { paintShrike, type ShrikeClip } from '../../client/src/mission/hostiles/shrikeRig.ts';

// The three room strains in order. Show each firing at a target ten metres away.
const strains = [
  { name: 'Needle', windup: 0.82, speed: 22 },
  { name: 'Fan', windup: 0.94, speed: 18 },
  { name: 'Thorn', windup: 1.12, speed: 16 },
];
const cols = 13;
const clips = [
  ['idle', 'idle', 8],
  ['walk', 'fly', 8],
  ['windup', 'charge', 24],
  ['attack', 'fire', 12],
] as const satisfies readonly [string, ShrikeClip, number][];
type Sequence = { base: number; count: number; duration: number; loop: boolean };

export async function stageShrikes(site: string) {
  const folder = join(site, 'sprites');
  const list = join(folder, 'anim.json');
  const atlas = JSON.parse(readFileSync(list, 'utf8')) as Record<string, unknown>;
  const anims: Record<string, Sequence> = {};
  const count = clips.reduce((sum, clip) => sum + clip[2], 0) * strains.length;
  const width = cols * w;
  const height = Math.ceil(count / cols) * h;
  const canvas = new Uint32Array(width * height);
  const pixels = new Uint32Array(w * h);
  let cell = 0;
  for (const [morph, strain] of strains.entries()) {
    const look = latticeLook(1847, 'shrike', morph);
    for (const [key, clip, frames] of clips) {
      const loop = clip === 'idle' || clip === 'fly';
      const duration = loop ? 0.22 : clip === 'charge' ? strain.windup : 10 / strain.speed;
      anims[morph + '_' + key + '_0'] = { base: cell, count: frames, duration, loop };
      for (let tick = 0; tick < frames; tick++, cell++) {
        pixels.fill(0);
        const phase = tick / (loop ? frames : frames - 1);
        const locked = clip === 'charge' && tick / frames >= 0.68;
        paintShrike(pixels, look, morph, clip, phase, clip === 'fly' ? 1 : 0, locked);
        const origin = Math.floor(cell / cols) * h * width + (cell % cols) * w;
        for (let y = 0; y < h; y++) canvas.set(pixels.subarray(y * w, (y + 1) * w), origin + y * width);
      }
    }
  }
  await sharp(Buffer.from(canvas.buffer), { raw: { width, height, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(join(folder, 'shrike.png'));
  atlas.shrike = { w, h, cols, n: strains.length, forms: strains.map((strain) => strain.name), anims };
  writeFileSync(list, JSON.stringify(atlas));
}
