import { updateUnionTags } from '../platform/unionTags.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { City } from '../gpu/raumData.ts';
import { lens, type View } from '../gpu/raumPath.ts';
import { basis, project } from '../mission/render/geometry.ts';
import { drawMates } from '../mission/scene/squadHud.ts';
import { setFrame, type Frame } from '../mission/scene/frame.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import { kit } from '../platform/kitSurface.ts';
import type { CompanyMembers } from '../platform/social.ts';
import type { Run } from '../mission/run.ts';
import { CommanderPlates, commanderName, type CommanderPresence } from './commanderPlates.ts';

const rey: CommanderPresence = { id: 'rey', name: 'Rey', level: 0, x: 0, z: -8 };
const tor: CommanderPresence = { id: 'tor', name: 'Tor', level: 100, x: 0, z: -8.1, title: 'Sun Keeper' };
const view = lens([0, 1.65, 0], 0, 0, 0, Math.PI / 2);

function capture() {
  const measurements = new Map<string, string>();
  const text: { word: string; font: string; x: number; y: number; alpha: number; ink: string }[] = [];
  const boxes: { x: number; y: number; w: number; h: number; ink: string }[] = [];
  const strips: { left: number; right: number; top: number; bottom: number }[] = [];
  const noop = () => undefined;
  const vertices: { x: number; y: number }[] = [];
  const vertex = (x: number, y: number) => vertices.push({ x, y });
  const ink = {
    font: '',
    fillStyle: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    strokeText: noop,
    beginPath: () => (vertices.length = 0),
    moveTo: vertex,
    lineTo: vertex,
    closePath: noop,
    fill() {
      const horizontal = vertices.map((point) => point.x);
      const vertical = vertices.map((point) => point.y);
      strips.push({
        left: Math.min(...horizontal),
        right: Math.max(...horizontal),
        top: Math.min(...vertical),
        bottom: Math.max(...vertical),
      });
    },
    fillRect(x: number, y: number, w: number, h: number) {
      boxes.push({ x, y, w, h, ink: this.fillStyle });
    },
    fillText(word: string, x: number, y: number) {
      text.push({ word, font: this.font, x, y, alpha: this.globalAlpha, ink: this.fillStyle });
    },
    measureText(word: string) {
      measurements.set(word, this.font);
      return { width: Array.from(word).length * 7 };
    },
  };
  const ctx = ink as unknown as OffscreenCanvasRenderingContext2D;
  const result = () => ({ text, boxes, strips, measurements, words: text.map((line) => line.word) });
  return { ctx, result };
}

function render(
  people: CommanderPresence[],
  opts: {
    plates?: CommanderPlates;
    width?: number;
    height?: number;
    time?: number;
    walls?: City['blocks'];
    camera?: View;
    hud?: Parameters<CommanderPlates['draw']>[8];
  } = {},
) {
  const { ctx, result } = capture();
  const plates = opts.plates ?? new CommanderPlates();
  plates.draw(
    ctx,
    opts.width ?? 768,
    opts.height ?? 432,
    opts.camera ?? view,
    opts.walls ?? [],
    people,
    'self',
    opts.time ?? 1,
    opts.hud,
  );
  return result();
}

test('Only visible remote identities get a single plate', () => {
  const ids = [
    rey,
    rey,
    { ...tor, id: 'self' },
    { ...tor, id: '' },
    { ...tor, name: ' ' },
    { ...tor, z: 1 },
    { ...tor, x: 50 },
    { ...tor, z: NaN },
  ];
  assert.deepEqual(render(ids).words, ['Rey', '1']);
});

test('only the watch visitor has an upper-right glyph, even on a reused plate with a matching banner and name', () => {
  const plates = new CommanderPlates();
  const person = { ...tor, glyph: 8, name: 'An exceptionally long callsign', tag: 'IRON' };
  const options = { width: 640, height: 360, plates };
  const human = render([person], options);
  const marked = render([{ ...person, ai: true }], options);
  const name = marked.text[1]!;
  const bounds = marked.strips[0]!;
  assert.match(name.word, /… \[IRON\]$/u);
  const glyph = marked.boxes.filter(({ x }) => x > name.x);
  assert.ok(glyph.length > 1);
  assert.ok(glyph.every(({ x, y, w }) => x > name.x + 7 * name.word.length && x + w < bounds.right && y >= bounds.top));
  assert.ok(Math.min(...glyph.map(({ y }) => y)) < name.y);
  assert.deepEqual(
    marked.words.filter((_word, i) => i !== 1),
    ['Sun Keeper', '100'],
  );
  assert.equal(human.boxes.length, 1);
  assert.deepEqual(render([person], options).strips, human.strips);
  assert.deepEqual(render([person], options).boxes, human.boxes);
});

test('a narrow plate keeps the pilot, union tag and glyph together inside the screen', () => {
  const pilot = { ...rey, name: 'Commander of the Twilight Watch', ai: true, tag: 'DUSK' };
  const compact = render([pilot], { width: 400, height: 268 });
  assert.match(compact.words[0]!, /^C.+ \[DUSK\]$/u);
  const strip = compact.strips[0]!;
  assert.ok(strip.left >= 0 && strip.right <= 400);
  const aerial = compact.boxes.find(({ ink }) => ink === '#ffca79')!;
  assert.ok(aerial.x > compact.text[0]!.x && aerial.x + aerial.w < strip.right);
});

test('The selected title sits above the name, beside a level square. Unequipping and renaming refresh the label', () => {
  const plates = new CommanderPlates();
  const { boxes, text, words } = render([tor], { plates });
  assert.deepEqual(words, ['Sun Keeper', 'Tor', '100']);
  const [title, name, level] = text;
  assert.equal(title!.x, name!.x);
  assert.ok(title!.y < name!.y && level!.x < name!.x);
  assert.equal(boxes[0]!.w, boxes[0]!.h);
  const renamed = render([{ ...tor, name: 'Tora', title: ' ', squad: true }], { plates, time: 1.01 });
  assert.deepEqual(renamed.words, ['Tora', '100']);
  assert.notEqual(boxes[0]!.ink, renamed.boxes[0]!.ink);
});

test('a ship named for a title keeps its name without wearing the earned ribbon', () => {
  const plates = new CommanderPlates();
  const earned = render([{ ...rey, level: 15, title: 'Signal Keeper' }], { plates });
  const vessel = render([{ ...rey, level: 15, vessel: 'Signal Keeper' }], { plates });
  assert.deepEqual(earned.words, ['Signal Keeper', 'Rey', '15']);
  assert.deepEqual(vessel.words, ['SIGNAL KEEPER', 'Rey', '15']);
  assert.match(earned.text[0]!.font, /px Barlow,/);
  assert.match(vessel.text[0]!.font, /px DM,/);
  assert.equal(earned.measurements.get('Signal Keeper'), earned.text[0]!.font);
  assert.equal(vessel.measurements.get('SIGNAL KEEPER'), vessel.text[0]!.font);
  assert.equal(earned.text[1]!.font, vessel.text[1]!.font);
  assert.match(earned.text[2]!.font, /px DM,/);
  assert.ok(earned.boxes.some(({ ink }) => ink === '#84e2d2'));
  assert.ok(!vessel.boxes.some(({ ink }) => ink === '#84e2d2'));
  assert.equal(render([{ ...rey, vessel: 'Rook' }], { plates }).words[0], 'ROOK');
});

test('Pause replaces only the level with three square dots and restores the current number on resume', () => {
  const plates = new CommanderPlates();
  const active = render([tor], { plates });
  const busy = render([{ ...tor, busy: true }], { plates, time: 1.01 });
  assert.deepEqual(busy.words, ['Sun Keeper', 'Tor']);
  assert.deepEqual(busy.strips, active.strips);
  assert.deepEqual(busy.boxes.slice(0, active.boxes.length), active.boxes);
  const dots = busy.boxes.slice(active.boxes.length);
  assert.equal(dots.length, 3);
  const [left, mid, right] = dots;
  assert.ok(left!.x < mid!.x && mid!.x < right!.x && left!.y === mid!.y && mid!.y === right!.y);
  assert.deepEqual(render([{ ...tor, level: 90 }], { plates, time: 1.02 }).words, ['Sun Keeper', 'Tor', '90']);
});

test('Legacy level zero and invalid readings respect the level 1 to 100 display range', () => {
  for (const [level, expected] of [
    [0, 1],
    [1, 1],
    [-3, 1],
    [4.8, 4],
    [100, 100],
    [101, 100],
    [NaN, 1],
  ] as const) {
    assert.deepEqual(render([{ ...rey, level }]).words, ['Rey', String(expected)]);
  }
});

test('The plate follows the 1.85 m head through horizontal and vertical field of view limits', () => {
  for (const [width, height] of [
    [768, 432],
    [800, 350],
    [1024, 768],
    [360, 720],
  ] as const) {
    const box = render([{ ...rey, x: 2 }], { width, height }).boxes[0]!;
    const focal = Math.min(height, (width * 9) / 16) / 2;
    const center = box.x - 1 + (box.w + 2 + 17 + 7 * rey.name.length) / 2;
    const bottom = box.y + box.h + 1;
    assert.ok(Math.abs(center - (width / 2 + (focal * 2) / 8)) <= 0.5);
    assert.ok(Math.abs(bottom - (height / 2 - (focal * 0.2) / 8 - 5)) <= 0.5);
  }
  const camera = lens([0, 1.65, 0], Math.PI / 2, 0, 0, Math.PI / 2);
  assert.deepEqual(render([{ ...rey, x: 8, z: 0 }], { camera }).boxes, render([rey]).boxes);
});

test('Occlusion respects rotated walls, open corners and both ends of the sight line', () => {
  const wall = { x: 0, z: -3, c: 1, s: 0, w: 4, d: 0.2 };
  const sight = (walls: City['blocks']) => render([rey], { walls }).boxes.length;
  assert.equal(sight([wall]), 0);
  assert.equal(sight([{ ...wall, x: 1, s: Math.SQRT1_2, c: Math.SQRT1_2 }]), 0);
  assert.equal(sight([{ ...wall, x: 1, s: 1, c: 0 }]), 1);
  assert.equal(
    sight([
      { ...wall, z: 2 },
      { ...wall, z: -12 },
    ]),
    1,
  );
});

test('Tags fade near the lens and at long range before being culled', () => {
  const alpha = (distance: number) => render([{ ...rey, z: -distance }]).text[0]?.alpha;
  assert.equal(alpha(0.5), undefined);
  assert.ok(alpha(0.85)! > 0 && alpha(0.85)! < 1);
  assert.equal(alpha(8), 1);
  assert.ok(alpha(50)! > 0 && alpha(50)! < 1);
  assert.equal(alpha(60), undefined);
});

test('Depth hysteresis protects crowded labels through updates, then yields to an overtaking player', () => {
  const plates = new CommanderPlates();
  const first = render([rey, tor], { plates });
  const second = render([{ ...tor, z: -7.9 }, rey], { plates, time: 1.01 });
  assert.deepEqual(second.words, first.words);
  assert.ok(second.boxes[0]!.y > second.boxes[1]!.y + second.boxes[1]!.h);
  const third = render([rey, { ...tor, z: -6 }], { plates, time: 1.02 });
  assert.deepEqual(third.words, ['Sun Keeper', 'Tor', '100', 'Rey', '1']);
  assert.ok(third.boxes[0]!.y > third.boxes[1]!.y + third.boxes[1]!.h);
  const released = render([rey], { plates, time: 1.04 });
  assert.ok(released.boxes[0]!.y > third.boxes[1]!.y && released.boxes[0]!.y < first.boxes[0]!.y);
  assert.deepEqual(render([rey], { plates, time: 1.55 }).boxes, render([rey]).boxes);
});

test('A narrow viewport keeps the full level, shortens both strings and omits overflow above the screen', () => {
  const crowded = Array.from({ length: 12 }, (_value, i) => ({
    ...tor,
    id: String(i),
    x: 14,
    name: 'Commander of the fleet',
    title: 'Master of every solar system',
  }));
  const { text, boxes } = render(crowded, { width: 260, height: 240 });
  assert.ok(boxes.length > 1 && boxes.length < crowded.length);
  for (const line of text) {
    assert.ok(line.y > 0);
    assert.ok(line.x >= 0 && line.x + line.word.length * 7 <= 260);
    assert.ok(line.word === '100' || line.word.endsWith('…'));
  }
});

test('Controls cannot reorder the badge, spoof a title line or leave an invisible plate', () => {
  assert.equal(commanderName('  A\u0301ri\u202e\n\tRose\u2066\u0000'), 'Ári Rose');
  assert.equal(commanderName('مريم'), 'مريم');
  for (const value of [undefined, null, 42, {}, '\u200d\u2066\u200f\ufe0f', 'x'.repeat(513)])
    assert.equal(commanderName(value), '');
  const hostile = [
    { ...tor, id: '\u202eself' },
    { ...rey, name: '\u200b' },
    { ...tor, id: '  ' },
    { ...tor, id: 'self ' },
    { ...tor, id: 'visitor', title: '\u200b' },
  ];
  assert.deepEqual(render(hostile).words, ['Tor', '100']);
});

test('Ellipses preserve whole graphemes and changing the HUD type scale refreshes cached measurements', () => {
  const plates = new CommanderPlates();
  const name = 'Alphaβ👩‍🚀👩‍🚀 Pilot';
  const small = render([{ ...rey, name }], { plates, width: 260, height: 240 });
  assert.equal(small.words[0], 'Alphaβ…');
  const large = render([{ ...rey, name }], { plates, width: 260, height: 240, time: 1.01, hud: { textScale: 1.5 } });
  assert.ok(large.boxes[0]!.w > small.boxes[0]!.w);
  assert.equal(large.words[0], 'Alphaβ👩‍🚀👩‍🚀 Pi…');
});

test('Repeated IDs use the nearest valid record, then disappear immediately at a wall', () => {
  const plates = new CommanderPlates();
  const stale = { ...rey, name: 'Stale', z: -20 };
  for (const people of [
    [stale, rey],
    [rey, stale],
  ])
    assert.deepEqual(render(people, { plates }).words, ['Rey', '1']);
  assert.deepEqual(render([rey], { plates, walls: [{ x: 0, z: -4, c: 1, s: 0, w: 3, d: 0.2 }] }).words, []);
});

test('Moving groups of 24 keep titles and levels inside the safe area, apart from other tags and HUD controls', () => {
  for (const [width, height] of [
    [800, 350],
    [320, 640],
    [1440, 900],
  ] as const) {
    const plates = new CommanderPlates();
    const avoid = { x: width * 0.3, y: height * 0.41, w: width * 0.18, h: 20 };
    const hud = { touch: true, safe: [18, 32, 16, 18], avoid: [avoid] };
    for (let frame = 0; frame < 35; frame++) {
      const people = Array.from({ length: 24 }, (_value, i) => {
        const depth = 4 + 0.35 * i;
        return {
          ...tor,
          id: String(i),
          name: 'Pilot ' + i,
          title: 'Vanguard ' + i,
          level: i,
          z: -depth,
          x: depth * (((i % 8) - 3.5) * 0.21 + 0.085 * Math.sin(frame / 6 + i)),
        };
      });
      const { strips, boxes } = render(frame % 2 ? people.reverse() : people, {
        width,
        height,
        plates,
        time: frame / 60,
        hud,
      });
      assert.ok(boxes.length >= 2);
      assert.equal(strips.length, boxes.length * 2);
      const occupied = [{ left: avoid.x, right: avoid.x + avoid.w, top: avoid.y, bottom: avoid.y + avoid.h }];
      for (const [i, strip] of strips.entries()) {
        assert.ok(strip.left >= 18 && strip.top >= 18 && strip.right <= width - 32 && strip.bottom <= height - 16);
        if (i % 2) continue;
        const full = { ...strip, top: strips[i + 1]!.top };
        assert.ok(full.top < strip.top);
        for (const other of occupied)
          assert.ok(
            full.left >= other.right ||
              full.right <= other.left ||
              full.top >= other.bottom ||
              full.bottom <= other.top,
          );
        occupied.push(full);
      }
    }
  }
});

test('new tags settle at their projected anchor, fade at the edge and never linger behind cover', () => {
  const plates = new CommanderPlates();
  const sample = (time: number, x = 0, steady = false) =>
    render([{ ...rey, x }], { time, plates, hud: { steady } }).text[0]!;
  const first = sample(0);
  const middle = sample(0.06);
  const full = sample(0.2);
  assert.ok(first.alpha > 0 && first.alpha < middle.alpha && middle.alpha < full.alpha);
  assert.deepEqual([first.x, first.y], [full.x, full.y]);
  assert.equal(full.alpha, 1);
  const edge = sample(0.22, 14);
  assert.ok(edge.alpha > 0 && edge.alpha < 1);
  const walls = [{ x: 0, z: -3, c: 1, s: 0, w: 4, d: 0.2 }];
  assert.deepEqual(render([rey], { plates, walls, time: 0.23, hud: { steady: false } }).words, []);
  assert.equal(sample(0.24, 0, true).alpha, 1);
});

test('the top of a name or title fades before hitting the safe area, without changing the anchor', () => {
  for (const person of [rey, tor]) {
    const plates = new CommanderPlates();
    const sample = (time: number, lift: number, steady = false) =>
      render([{ ...person, y: 1.85 + (lift * -person.z) / 216 }], {
        plates,
        time,
        hud: { steady, safe: [17, 0, 0, 0] },
      });
    const start = sample(0, 0);
    const room = Math.min(...start.strips.map(({ top }) => top)) - 17 - 20;
    assert.equal(sample(0.2, 0).text[0]!.alpha, 1);
    const near = sample(0.21, room - 6);
    assert.ok(near.text[0]!.alpha > 0 && near.text[0]!.alpha < 1);
    const still = sample(0.22, room - 6, true);
    assert.equal(still.text[0]!.alpha, 1);
    assert.deepEqual(still.strips, near.strips);
    assert.deepEqual(sample(0.23, room + 2).words, []);
  }
});

test('the live tag follows the name, refreshes a cached plate and survives narrow layouts', () => {
  const plates = new CommanderPlates();
  try {
    updateUnionTags([
      ['Rey', 'WAVE'],
      ['Voss', 'DAJO'],
    ]);
    assert.deepEqual(render([rey], { plates }).words, ['Rey [WAVE]', '1']);
    assert.deepEqual(render([{ ...rey, tag: 'NOVA' }], { plates }).words, ['Rey [NOVA]', '1']);
    assert.deepEqual(render([{ ...rey, tag: '' }], { plates }).words, ['Rey', '1']);
    updateUnionTags([['Rey', 'DAWN']]);
    assert.deepEqual(render([rey], { plates }).words, ['Rey [DAWN]', '1']);
    const name = 'Commander of the Twilight Watch';
    updateUnionTags([
      [name, 'DUSK'],
      ['Voss', 'DAJO'],
    ]);
    const compact = render([{ ...rey, name }], { width: 400, height: 268, plates });
    assert.match(compact.words[0]!, /… \[DUSK\]$/u);
    assert.ok(
      render([{ ...rey, name: '[AI] Voss' }], { width: 1280, height: 720, plates }).words.includes('[AI] Voss [DAJO]'),
    );
  } finally {
    updateUnionTags([]);
  }
  assert.deepEqual(render([rey], { plates }).words, ['Rey', '1']);
});

function fieldTags(
  mates: object[],
  options: { wall?: boolean; riding?: boolean; reserve?: boolean; companyMembers?: CompanyMembers } = {},
) {
  const { wall, riding, reserve } = options;
  const { ctx, result } = capture();
  const marked: number[] = [];
  const run = {
    t: 4,
    p: { x: 0, z: 0 },
    craters: [],
    squad: { me: 0, mates: mates.map((mate, i) => ({ slot: i + 1, p: { x: 0, z: -8 }, ...mate })) },
    company: {
      seat: 0,
      level: 4,
      owners: [0, reserve ? 3 : 0, 1, 0],
      names: ['Self', 'Rey', 'Tor', reserve ? 'Ash' : 'Ada'],
      badges: [
        { level: 3 },
        { level: 100, title: 'Signal Keeper', account: 'Birch' },
        { level: 18, account: 'Rey' },
        reserve ? { level: 17 } : { level: 29, title: 'Pathfinder' },
      ],
      airRoster: [
        null,
        reserve ? { id: 'p43', name: 'Ash', reserve: true, level: 17 } : null,
        { id: 'p42', name: 'Ash', reserve: false, style: undefined, level: 17 },
        null,
      ],
    },
    vehicles: [{ id: 7, x: 0, y: 0, z: -8, frame: 'panther' }],
    ride: riding ? { id: 7 } : null,
  } as unknown as Run;
  const cam = { x: 0, y: 1.65, z: 0, yaw: 0, pitch: 0, fov: view.fov };
  const solid = { building: 'house', x: 0, z: -4, y: 2, w: 4, d: 0.2, h: 4, yaw: 0 };
  setFrame({
    run,
    ctx,
    companyMembers: options.companyMembers,
    screen: REF_SCREEN,
    prefs: { steady: true },
    g: { cam, project: (x: number, y: number, z: number) => project(cam, basis(cam), x, y, z) },
    field: { height: () => 0, solids: [solid], stands: () => wall },
  } as unknown as Frame);
  drawMates(run, (x) => marked.push(x));
  return { ...result(), marked };
}

test('the field paints the same title, callsign and level as Sol Court for the current seat, even on another pad', () => {
  const hud = { companyMembers: [{ name: 'Birch' }] };
  const court = render([{ ...rey, y: 2.06, account: 'Birch', level: 100, title: 'Signal Keeper' }], { hud });
  const field = fieldTags([{ seat: 1 }], hud);
  assert.deepEqual(field.text, court.text);
  assert.deepEqual(field.boxes, court.boxes);
  assert.deepEqual(field.strips, court.strips);
  assert.equal(field.text[1]!.ink, kit.company);
  assert.equal(field.boxes[1]!.ink, kit.company);
  assert.equal(field.text[0]!.ink, '#84e2d2', 'earned title keeps its own ribbon');
  assert.deepEqual(fieldTags([{ seat: 2 }]).words, ['Tor', '18']);
  assert.deepEqual(fieldTags([{}]).words, ['Pad 2'], 'a recruit has only a callsign');
  assert.deepEqual(fieldTags([{ seat: 0 }, { seat: 1, out: true }]).words, []);
});

test('Sol Court follows membership on the same cached plate, including paused players and duplicate callsigns', () => {
  const plates = new CommanderPlates();
  const person = { ...rey, account: 'Birch' };
  const hud = { companyMembers: [{ name: 'Birch' }] };
  const before = render([person], { plates });
  const joined = render([{ ...person, busy: true }], { plates, hud, time: 1.01 });
  assert.equal(joined.text[0]!.ink, kit.company);
  assert.equal(joined.boxes[0]!.ink, kit.company);
  assert.deepEqual(joined.words, ['Rey']);
  const left = render([person], { plates, hud: { companyMembers: [] }, time: 1.02 });
  assert.deepEqual(left.text, before.text);
  assert.deepEqual(left.boxes, before.boxes);
  for (const account of ['Other', null]) {
    const stranger = render([{ ...person, name: 'Birch', account }], { plates, hud, time: 1.03 });
    assert.equal(stranger.text[0]!.ink, '#fff5df');
    assert.equal(stranger.boxes[0]!.ink, '#efbd80');
  }
});

test('a player leaving the Company stays on the mission without green, even in a shared vehicle', () => {
  const riders = [
    { seat: 1, aboard: 7 },
    { seat: 2, aboard: 7 },
  ];
  const sample = (companyMembers: CompanyMembers) => {
    const { text } = fieldTags(riders, { companyMembers });
    return ['Rey', 'Tor'].map((name) => text.find(({ word }) => word === name)?.ink);
  };
  assert.deepEqual(sample([{ name: 'Birch' }]), [kit.company, '#fff5df']);
  assert.deepEqual(sample([{ name: 'Rey' }]), ['#fff5df', kit.company]);
  assert.deepEqual(sample(undefined), ['#fff5df', '#fff5df']);
});

test('an AI commander wears a player’s plate, in a reserve seat or without one, never a namesake’s green', () => {
  const player = fieldTags([{ seat: 2 }]);
  const hud = { reserve: true, companyMembers: [{ name: 'Ash' }] };
  const reserve = fieldTags([{ seat: 3, away: true, automated: true }], hud);
  assert.deepEqual(reserve.words, ['Ash', '17']);
  // The second of the two stands on the third pad, which the room filled with an assigned commander.
  const assigned = fieldTags([{ out: true }, {}], hud);
  assert.deepEqual(assigned.words, ['Ash', '17']);
  for (const { text, boxes } of [reserve, assigned]) {
    assert.deepEqual(
      text.map(({ font, ink }) => [font, ink]),
      player.text.map(({ font, ink }) => [font, ink]),
    );
    const level = boxes.find(({ x }) => x < text[0]!.x)!;
    assert.deepEqual([level.w, level.h, level.ink], [player.boxes[0]!.w, player.boxes[0]!.h, player.boxes[0]!.ink]);
    assert.ok(boxes.filter(({ x }) => x > text[0]!.x).length > 1);
  }
  const borrowed = fieldTags([{ seat: 3 }], hud);
  assert.deepEqual(borrowed.words, reserve.words);
  assert.equal(borrowed.boxes.length, 1, 'a player taking the same seat loses the glyph even with the same name');
  const plain = fieldTags([{ seat: 2, away: true, automated: true }]);
  assert.equal(plain.boxes.length, 1, 'a missing human is not a watch pilot');
});

test('a recruit’s callsign is measured once, not again on every frame', () => {
  assert.deepEqual(fieldTags([{}]).words, ['Pad 2']);
  assert.equal(fieldTags([{}]).measurements.size, 0);
});

test('a wall removes the plate immediately but keeps rescue signals, and vehicle occupants stack outside our ride', () => {
  const down = [{ seat: 1, fall: { state: 'down', by: null } }];
  assert.deepEqual(fieldTags(down).words, ['Signal Keeper', 'Rey', '100']);
  const hidden = fieldTags(down, { wall: true });
  assert.deepEqual(hidden.marked, [0]);
  assert.deepEqual(hidden.words, []);
  const riders = [
    { seat: 1, aboard: 7 },
    { seat: 2, aboard: 7 },
  ];
  const visible = fieldTags(riders);
  assert.deepEqual(visible.words, ['Signal Keeper', 'Rey', '100', 'Tor', '18']);
  assert.ok(visible.strips[2]!.bottom < visible.strips[1]!.top);
  assert.deepEqual(fieldTags(riders, { riding: true }).words, []);
  const full = fieldTags([...riders, { seat: 3, aboard: 7 }]);
  assert.deepEqual(full.words.slice(5), ['Pathfinder', 'Ada', '29']);
  const [first, , , third] = full.strips;
  assert.ok(third!.right < first!.left || third!.left > first!.right);
  assert.ok(full.strips.every(({ top }) => top > 80));
});

test('Company green belongs to the human account and each Union suffix stays with its commander in the field', () => {
  const hud = { companyMembers: [{ name: 'Birch' }, { name: 'Ash' }] };
  try {
    updateUnionTags([
      ['Rey', 'MINT'],
      ['Ash', 'DAWN'],
    ]);
    const human = fieldTags([{ seat: 1 }], hud);
    assert.equal(human.text.find(({ word }) => word === 'Rey [MINT]')?.ink, kit.company);
    const assigned = fieldTags([{ out: true }, {}], hud);
    assert.deepEqual(assigned.words, ['Ash [DAWN]', '17']);
    assert.notEqual(assigned.text[0]!.ink, kit.company);
    const relief = fieldTags([{ seat: 3 }], { ...hud, reserve: true });
    assert.deepEqual(relief.words, assigned.words);
  } finally {
    updateUnionTags([]);
  }
});
