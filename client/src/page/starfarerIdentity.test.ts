import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ART, artAt } from '../platform/art.ts';
import { factions, starfarerHead, starfarerLook } from '../../../shared/crew/portrait.ts';
import { style } from '../../../shared/crew/look.ts';
import { validateRig, type Rig } from '../platform/portrait/rig.ts';
import { height, nativeHead, wardrobe, width } from '../platform/portrait/fieldHead.ts';
import { factionGlyph, headAt, starfarerStrips, toned } from './starfarerArt.ts';

// Use the same decoder as the page, including when revisiting an extracted, hash-named build.
function headStrips(stage: string) {
  const [path, hash] = ART['pause/starfarers'];
  const file = existsSync(join(stage, path)) ? join(stage, path) : join(stage, hash + '.bin');
  const pixels = new Uint8ClampedArray(readFileSync(file));
  const result = new Map<number, Uint32Array>();
  for (const { style, x, y, w, h, rgba } of starfarerStrips(pixels)) {
    if (y !== 4) continue;
    const bytes = new DataView(rgba.buffer, rgba.byteOffset, rgba.length);
    const texels = new Uint32Array(96 * 80);
    // Convert Sol Court's 52 x 67 head crop back into the 96 x 80 actor cell.
    for (let row = 0; row < h; row++)
      for (let col = 0; col < w; col++)
        texels[(y + 8 + row) * 96 + x + 22 + col] = bytes.getUint32(4 * (row * w + col), true);
    result.set(style, texels);
  }
  return result;
}

test('faction marks use the matching art URL and never substitute another faction', () => {
  const names = ['pause/faction-0', 'pause/faction-1', 'pause/faction-2', 'pause/faction-3'] as const;
  factions.forEach((faction, index) =>
    assert.ok(factionGlyph(faction).includes('href="' + artAt(names[index]!) + '"')),
  );
  assert.equal(factionGlyph(''), '');
});

test('the Sol Court sheet cannot draw a truncated strip or spill into the next cell', () => {
  const strip = [4, 51, 66, 1, 1, 32, 80, 96, 255];
  const decode = (values: number[]) => [...starfarerStrips(new Uint8ClampedArray(values))];
  assert.equal(decode(strip)[0]!.rgba[3], 255);
  assert.throws(() => decode(strip.slice(0, -1)), /sprite crop/);
  assert.throws(() => decode([4, 52, ...strip.slice(2)]), /sprite crop/);
});

test("a uniform's bare skin takes the recruit's own tone, and its cloth stays as it is", () => {
  const drawn = ['#130901', '#412612', '#83542f', '#865731', '#ac7043', '#c98c5a', '#f1a46c'] as const,
    worn = ['#080504', '#1f130f', '#3a241b', '#3c261c', '#52372a', '#694739', '#856352'] as const;
  const skin = [172, 112, 67, 255, 65, 38, 18, 255],
    cloth = [106, 85, 66, 255, 139, 37, 34, 255, 198, 135, 6, 255, 215, 168, 92, 255, 26, 26, 30, 255, 172, 112, 67, 0];
  const own = new Uint8ClampedArray([...skin, ...cloth]);
  toned(own, drawn, worn);
  assert.deepEqual([...own], [82, 55, 42, 255, 31, 19, 15, 255, ...cloth]);
  const same = new Uint8ClampedArray([...skin, ...cloth]);
  toned(same, drawn, drawn);
  assert.deepEqual([...same], [...skin, ...cloth]);
});

const samples = new Map<number, { seed: number; faction: string }>();
for (const faction of factions) {
  for (let seed = 0; seed < 4096; seed++) {
    const index = starfarerHead(seed, faction);
    if (!samples.has(index)) samples.set(index, { seed, faction });
  }
}

test('Sol Court body and service ID share every roster head and keep all 22 uncovered looks distinct', () => {
  assert.equal(samples.size, 38);
  const looks = new Set<string>();
  for (const { seed, faction } of samples.values()) {
    const look = style(starfarerLook(seed, faction));
    assert.equal(look.officer, false);
    if (seed % 5 !== 0) looks.add(JSON.stringify(look));
  }
  assert.equal(looks.size, 22);
});

// With staged art compare the service record directly to the original sprite.
// City eye paint changes certain texels but leaves a unique match among the 36 face patches.
const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  test("each recruit's head from the field meets the collar of the full figure, in the middle", () => {
    const [path] = ART['mission/crew/rig'];
    const rig = validateRig(JSON.parse(readFileSync(join(stage, path), 'utf8')) as Rig);
    for (const { seed, faction } of samples.values()) {
      const texels = nativeHead(rig, wardrobe(style(starfarerLook(seed, faction))), 0);
      // The uniform's rows start at 15, and its collar is about column 26.
      const chin = [...texels.subarray((14 - headAt[1]) * width, (15 - headAt[1]) * width).keys()].filter(
        (col) => texels[(14 - headAt[1]) * width + col] !== 0,
      );
      assert.ok(chin.length > 0, `${faction} ${seed} has a neck`);
      assert.ok(Math.abs((chin[0]! + chin.at(-1)!) / 2 + headAt[0] - 26) <= 0.5, `${faction} ${seed} is centered`);
      const top = texels.findIndex((texel) => texel !== 0) / width;
      assert.ok(top < height && Math.floor(top) + headAt[1] >= 0, 'no hat is cut off');
    }
  });
  test('Starfarer tones and facial hair match the field sprite in the staged rig', () => {
    const [path, hash] = ART['mission/crew/rig'];
    const file = existsSync(join(stage, path)) ? join(stage, path) : join(stage, hash + '.json');
    const { crew } = validateRig(JSON.parse(readFileSync(file, 'utf8')) as Rig);
    let exposed = 0;
    const heads = headStrips(stage);
    assert.deepEqual(new Set(samples.keys()), new Set(heads.keys()));
    for (const [id, pixels] of heads) {
      const { seed, faction } = samples.get(id)!;
      const look = style(starfarerLook(seed, faction));
      const scores = crew.styles.map((angles) => {
        let score = 0;
        for (const [y, row] of angles[0]!.slice(0, 4).entries()) {
          const start = (crew.firstRow + y) * 96 + row[0]! - 1;
          for (let x = 1; x < row.length; x++) if (row[x] === pixels[start + x]) score++;
        }
        return score;
      });
      const best = Math.max(...scores);
      if (best === 0) {
        assert.equal(look.skin, (seed >>> 4) % 6);
        continue;
      }
      exposed++;
      assert.equal(scores.filter((value) => value === best).length, 1);
      assert.equal(scores.indexOf(best), 6 * look.skin + look.beard, 'Raum head ' + id);
    }
    assert.equal(exposed, 30);
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
