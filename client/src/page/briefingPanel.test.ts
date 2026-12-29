import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { After } from '../../../shared/war/aftermath.ts';
import type { BriefDrop, BriefFront, BriefMap } from '../platform/briefing.ts';
import { surfaceInk } from './starfarerSurface.ts';
import { briefingStyle } from './briefingStyle.ts';
import { outcomeStyle } from './outcomeStyle.ts';
import { hears, mateMark, onMap, sees, shifted } from './briefingMap.ts';
import { briefStage, jobWords, keysPanel, landingRead, ordersPanel, readAloud, readPanel } from './briefingPanel.ts';

const map: BriefMap = {
  ...{ kind: 'open', level: 2, picture: {} as ImageBitmap, west: -400, north: -400, metres: 800 },
  ...{ middle: { x: 0, z: 0 }, reach: 394, gates: [], posts: [], exit: { x: 0, z: 200 }, arrival: 60 },
  camps: [
    { x: 100, z: 0, size: 'heavy', reach: 22 },
    { x: -100, z: 0, size: 'post', reach: 8 },
    { x: 0, z: -300, size: 'job', reach: 8 },
  ],
  jobs: [
    { task: 'machine', name: 'Old <mill>', x: 0, z: -300 },
    { task: 'nest', x: 100, z: 0, nests: 3, size: 'heavy' },
    { task: 'carry', name: 'Convoy', x: 50, z: 90, to: { name: 'City plaza', x: 0, z: 90 } },
  ],
};
const dropAt = (x: number, z = 0, more: Partial<BriefDrop> = {}): BriefDrop => {
  const far = map.camps.map((camp) => Math.hypot(camp.x - x, camp.z - z)),
    near = Math.min(...far);
  return { x, z, asked: { x, z }, moved: 0, camp: far.indexOf(near), near, ...more };
};

test('the landing is read by the very ranges the rules give a guard', () => {
  const rules = readFileSync(new URL('../../../crates/mission/src/sortie/bands.rs', import.meta.url), 'utf8');
  const rule = (name: string) => Number(new RegExp(`const ${name}: f64 = (\\d+)\\.;`).exec(rules)![1]);
  assert.deepEqual([sees, hears], [rule('SEES'), rule('SHOT')]);
  // From the edge of the camp, not from its middle.
  const tone = (x: number) => landingRead(map, dropAt(x)).tone;
  assert.deepEqual([100 + 22 + sees, 100 + 22 + sees + 1].map(tone), ['seen', 'heard']);
  assert.deepEqual([100 + 22 + hears, 100 + 22 + hears + 1].map(tone), ['heard', 'clear']);
});

test('a landing that was moved says why and how far, and one put a step aside does not', () => {
  const moved = dropAt(0, 0, { why: 'Mountainside', moved: 31.6 });
  assert.equal(landingRead(map, moved).moved, 'Mountainside. Moved 32 m.');
  assert.equal(shifted({ ...moved, moved: 4 }), false);
  assert.equal(landingRead(map, { ...moved, moved: 4 }).moved, '');
  assert.equal(
    readAloud(landingRead(map, moved)),
    'Mountainside. Moved 32 m. No guards near. Large camp 100 m, Job 2 100 m, Extraction 200 m.',
  );
  // The danger is written, and not told by its color alone.
  assert.match(readPanel(landingRead(map, dropAt(80))), /data-tone="seen".*Guards see you land/s);
});

test('the orders number the jobs as the map does, count every place held, and take no markup from a name', () => {
  const orders = ordersPanel('open', 2, map, 12);
  assert.deepEqual(
    [...orders.matchAll(/data-do="job:(\d)"/g)].map(([, n]) => n),
    ['0', '1', '2'],
  );
  assert.match(orders, /Old &lt;mill&gt;/);
  assert.match(orders, /Camps<\/dt><dd>1<.*Guard posts<\/dt><dd>1<.*Transmat wait<\/dt><dd>60 s</s);
  assert.match(orders, /data-do="level:2" aria-pressed="true"/);
  assert.match(keysPanel('open'), /Enemies guard every job.*but not patrols/, 'with what the map’s marks are');
  assert.deepEqual(landingRead(map, dropAt(0, -290)).rows[0], ['Job guards', '10 m']);
  assert.deepEqual(
    map.jobs.map((job) => jobWords(job)[0]),
    ['Start the machine and stay by it', 'Break 3 nests', 'Carry the power cell to its cradle'],
  );
  assert.doesNotMatch(ordersPanel('open', 2, undefined, 12), /data-do="job/, 'none until the map is there');
  const hold: BriefMap = { ...map, kind: 'hold', camps: [], jobs: [{ task: 'hold', name: '', x: 0, z: 0 }] };
  assert.doesNotMatch(ordersPanel('hold', 0, hold, 1), /data-do="job/, 'the landing by the machine is not picked');
  assert.match(briefStage({ world: '<b>', site: 'Fen' }), /&lt;b&gt;/);
});

test('a mission is of the kinds its front has, whose bar and clock are above them', () => {
  const front: BriefFront = {
    ...{ kinds: ['hold', 'open'], title: 'The Lattice is taking it', bar: 0.625, left: '3h 10m' },
    sides: [
      { name: 'Lattice', color: '#ff5f9a', own: false },
      { name: 'Jovian', color: '#69baff', own: true },
    ],
  };
  const orders = ordersPanel('hold', 1, undefined, 1, { front, perks: [] });
  assert.deepEqual(
    [...orders.matchAll(/data-do="kind:(\w+)"/g)].map(([, kind]) => kind),
    ['hold', 'open'],
  );
  assert.match(orders, /aria-label="Lattice 62\.5%, Jovian 37\.5%"/);
  assert.match(orders, /3h 10m left.*Attacking<.*data-own.*Defending, your side</s);
  assert.match(orders, />62\.5%<.*>37\.5%</s);
  const narrow = ordersPanel('hold', 1, undefined, 1, { front: { ...front, bar: 0.9999 }, perks: [] });
  assert.match(narrow, /aria-label="Lattice over 99.9%, Jovian under 0.1%"/);
  assert.match(narrow, /--got:99.99%/);
  const quiet = ordersPanel('open', 1, undefined, 1, { front: null, perks: [] });
  assert.equal(quiet.match(/data-do="kind:/g)!.length, 1);
  assert.equal(ordersPanel('open', 1, undefined, 1).match(/data-do="kind:/g)!.length, 4, 'alone, every kind');
});

test('a fight for posts lists them by letter, and only a post of their own side is one to land by', () => {
  const post = (letter: string, x: number, holder: 'ours' | 'theirs' | null) => ({
    ...{ letter, name: `Yard <${letter}>`, x, z: 0, holder },
  });
  const field: BriefMap = {
    ...{ ...map, kind: 'conquest', camps: [], jobs: [] },
    posts: [post('A', -200, 'ours'), post('B', -100, 'ours'), post('C', 0, null), post('D', 150, 'theirs')],
  };
  const orders = ordersPanel('conquest', 2, field, 30);
  const rules = readFileSync(new URL('../../../crates/mission/src/conquest.rs', import.meta.url), 'utf8');
  const sweep = Number(/const SWEEP: f64 = ([0-9.]+);/.exec(rules)![1]);
  assert.ok(orders.includes(`hold every post for ${sweep} seconds`));
  assert.deepEqual(
    [...orders.matchAll(/data-do="post:(\d)"/g)].map(([, n]) => n),
    ['0', '1'],
  );
  assert.match(orders, /Your posts<\/dt><dd>2<.*Open posts<\/dt><dd>1<.*Enemy posts<\/dt><dd>1</s);
  assert.match(orders, /Yard &lt;C&gt;<\/b><small>Open post</);
  assert.doesNotMatch(ordersPanel('conquest', 2, field, null), /data-do="post/, 'their leader picks it');
  const mark = { mate: 1, name: 'Rook', yours: false, x: -110, z: 0 };
  assert.match(ordersPanel('conquest', 2, field, 30, undefined, [mark]), /data-do="mark:1".*Rook.*10 m from post B/s);
  const drop: BriefDrop = {
    ...{ x: -110, z: 0, post: 1, asked: { x: 40, z: 0 }, moved: 150 },
    why: 'You land by a post your side holds',
  };
  const { title, moved, rows } = landingRead(field, drop);
  assert.deepEqual(
    [title, moved, rows[0]],
    ['You land by post B', 'You land by a post your side holds. Moved 150 m.', ['Enemy post', '260 m']],
  );
});

test('a difficulty their level does not open yet says what does, and the rest of a Company go by the one chosen', () => {
  const pressable = (own: number | null) =>
    [...ordersPanel('open', 1, map, own).matchAll(/data-do="level:(\d)"[^>]*>/g)].filter(
      ([tag]) => !tag.includes('disabled'),
    );
  assert.deepEqual(
    [4, 5, 9, 12, null].map((own) => pressable(own).length),
    [2, 3, 4, 5, 0],
  );
  const early = ordersPanel('open', 1, map, 4);
  assert.match(early, /disabled data-locked aria-label="Hard. Opens at commander level 5"/);
  assert.match(early, /Hard opens at commander level 5. You are level 4\./);
  assert.doesNotMatch(ordersPanel('open', 4, map, 30), /opens at|locked/);
  assert.match(ordersPanel('open', 4, map, null), /data-do="level:4" aria-pressed="true" disabled/);
  assert.doesNotMatch(ordersPanel('open', 4, map, null), /opens at|locked/);
});

test('a point of the map is the same point of the ground both ways', () => {
  const { across, down, ground } = onMap({ middle: { x: 40, z: -10 }, reach: 394 }, 500);
  const back = ground(across(123), down(-77));
  assert.ok(Math.hypot(back.x - 123, back.z + 77) < 1e-9);
  assert.deepEqual([across(40), down(-10)], [250, 250]);
});

test('mission screens share the Starfarer surfaces and label the front split and the committed distances', () => {
  assert.ok([briefingStyle, outcomeStyle].every((css) => css.includes(surfaceInk)));
  const orders = ordersPanel('open', 2, map, 10, undefined, [], dropAt(0));
  assert.deepEqual(
    [...orders.matchAll(/class="brRange">(\d+) m/g)].map((one) => one[1]),
    ['300', '100', '103'],
  );
  assert.match(readPanel(landingRead(map, dropAt(0)), true), />Preview</);
  assert.match(readPanel(landingRead(map, dropAt(0))), />Landing</);
});
test('the transmat wait accounts for the planet bonus once, without altering the mission', () => {
  const rules = readFileSync(new URL('../../../crates/mission/src/worlds.rs', import.meta.url), 'utf8');
  const share = Number(/const NEARER: f64 = ([0-9.]+);/.exec(rules)![1]);
  for (const arrival of [30, 45, 60, 90, 120]) {
    const original = { ...map, arrival };
    const display = ordersPanel('open', 1, original, 1, { front: null, perks: ['ocean', 'desert'] });
    assert.ok(display.includes(`Transmat wait</dt><dd>${arrival * share} s`));
    assert.equal(original.arrival, arrival);
  }
});

test('rescued engineers and desert support share one readable Expedition arrival time', () => {
  for (const [arrival, wait] of [
    [24, 19.2],
    [39, 31.2],
    [54, 43.2],
    [84, 67.2],
    [114, 91.2],
  ] as const) {
    const planned = { ...map, kind: 'expedition' as const, after: After.engineers, arrival };
    const display = ordersPanel('expedition', 1, planned, 1, { front: null, perks: ['desert'] });
    assert.ok(display.includes('Engineers cut the base wait by 6s'));
    assert.ok(display.includes(`Transmat wait</dt><dd>${wait} s`));
    assert.equal(planned.arrival, arrival);
  }
});

test('a Company pin keeps its initial when the name would cover north on a small map', () => {
  const label: string[] = [];
  const skip = () => undefined;
  const pen = {
    canvas: { width: 120 },
    beginPath: skip,
    moveTo: skip,
    lineTo: skip,
    arc: skip,
    closePath: skip,
    fill: skip,
    stroke: skip,
    strokeText: skip,
    measureText: () => ({ width: 80 }),
    fillText: (name: string) => label.push(name),
  };
  const mate = { name: 'CommanderCallisto', yours: false };
  for (const width of [120, 350]) {
    pen.canvas.width = width;
    mateMark(pen as unknown as CanvasRenderingContext2D, width / 3, 26, mate, 1);
  }
  assert.deepEqual(label, ['C', 'C', mate.name]);
});

test('a supplied route offers a surveyed flank, the same choice to suggest or select. No room means no button', () => {
  const field: BriefMap = {
    ...map,
    kind: 'conquest',
    jobs: [],
    camps: [],
    supply: 'East Pier',
    flank: { x: 39, z: 27, post: 0 },
    posts: [
      { letter: 'A', name: 'City', holder: 'ours', x: 10, z: 0 },
      { letter: 'B', name: 'Yard', holder: 'theirs', x: 300, z: 0 },
    ],
  };
  const spot = dropAt(39, 27, { post: 0, flank: true });
  const panel = (own: number | null, test: BriefMap) => ordersPanel('conquest', 2, test, own, undefined, [], spot);
  assert.match(panel(30, field), /Land on the flank/);
  assert.match(panel(30, field), /Via East Pier/);
  assert.match(panel(30, field), /Selected/);
  assert.match(panel(null, field), /Mark the flank for your leader/);
  assert.equal(landingRead(field, spot).title, 'Flank landing by post A');
  const { flank, ...noRoom } = field;
  assert.ok(flank);
  assert.match(panel(30, noRoom), /no clear flank/);
  assert.doesNotMatch(panel(30, noRoom), /data-do="flank"/);
});

test('the briefing identifies a fleet relay, a full watch or a blockade without turning C into a landing', () => {
  const field: BriefMap = {
    ...map,
    kind: 'conquest',
    jobs: [],
    camps: [],
    sides: { ours: 'Crimson', theirs: 'Jovian' },
    posts: [
      { letter: 'A', name: 'Town', holder: 'ours', x: 10, z: 0 },
      { letter: 'B', name: 'Yard', holder: 'ours', x: 20, z: 0 },
      { letter: 'C', name: 'Tower', holder: null, x: 30, z: 0 },
    ],
  };
  const task = {
    job: 'guard',
    faction: 'Crimson',
    region: 'nacre/east-pier',
    front: 3,
    hour: 20,
    ends: 26,
    ours: 1,
    theirs: 0,
  } as const;
  const panel = (changes: Partial<BriefMap>) => ordersPanel('conquest', 2, { ...field, ...changes }, 30);
  const first = panel({ fleet: task });
  assert.match(first, /Guard the relay at C/);
  assert.match(first, /Ends 02:00 UTC/);
  assert.match(first, /Crimson <strong>1\/2.*Jovian <strong>0\/2/s);
  assert.match(first, /Hold post C when you win, then extract/);
  assert.match(first, /Fleet relay/);
  assert.match(first, /Both sides must extract/);
  assert.match(first, /Unopposed marks damage escorts only/);
  const swing = panel({ fleet: { ...task, theirs: 2, theirRuns: 3 } });
  assert.match(swing, /67%/);
  assert.match(swing, /Next run with C · lead +Without C · trail/);
  assert.match(panel({ fleet: { ...task, ourRuns: 6 } }), /in 6[+] runs/);
  assert.doesNotMatch(first, /post:2/);
  assert.match(panel({ fleet: { ...task, job: 'raid' } }), /Raid the relay at C/);
  assert.match(panel({ fleet: { ...task, ours: 2 } }), /Fleet order filled/);
  assert.doesNotMatch(panel({ fleet: { ...task, ours: 2 } }), /Hold post C|Fleet relay/);
  assert.match(panel({ blockade: 'Jovian' }), /Jovian orbital blockade/);
  assert.doesNotMatch(panel({}), /brFleet|relay/);
});

test('the fleet score has a bar of one color for what is left, and its forecast keeps its two halves apart', () => {
  // `--edge` is the four colors of a border, which a gradient cannot take.
  assert.doesNotMatch(briefingStyle, /gradient\([^;}]*var\(--edge\)/);
  assert.match(briefingStyle, /\.brForecast\{[^}]*white-space:pre-wrap/);
});

test('a full crew of eight stands in its row, a tile giving way before one is cut off', () => {
  assert.match(briefingStyle, /\.brMate\{flex:1 1 4\.55em;min-width:4em;/);
});

test('orders name the local force and give advice for its position on the front', () => {
  const read = (region: NonNullable<BriefMap['field']>['region']) =>
    ordersPanel('open', 2, { ...map, field: { ours: 'Dorset', region } }, 12);
  assert.match(read('held'), /Dorset garrison.*line holds/);
  assert.match(read('contested'), /contest the flanks/);
  assert.match(read('lost'), /stranded vehicles/);
  assert.match(read('overrun'), /Recover armor/);
  assert.match(read('axis'), /Axis.*Mastiff/);
  assert.doesNotMatch(ordersPanel('open', 2, undefined, 12), /garrison/);
});

test('an Expedition briefing identifies the site, fixed pad, indoor limits and the optional job', () => {
  const inside: BriefMap = {
    ...map,
    kind: 'expedition',
    interior: { name: 'The Ice House', site: 'Space derelict', rooms: 16, district: 'Red giant', floors: 3 },
    camps: [],
    jobs: [
      { task: 'relay', name: 'Shore power · Floor 1', x: 5, z: 1 },
      { task: 'roll', name: 'Purser · Floor 2', x: 55, z: 1 },
      { task: 'recorder', name: 'Archive · Floor 3', x: 90, z: 1 },
    ],
  };
  const route = /Start the relay.*ring until power returns.*Copy the crew roll.*transmat at the entry pad/;
  const surveying = ordersPanel('expedition', 2, undefined, 12);
  assert.match(surveying, /Surveying the route/);
  assert.doesNotMatch(surveying, /relay|freight|crew roll|Last Shift/i, 'the assignment is unknown during the survey');
  for (const own of [12, null]) {
    const order = ordersPanel('expedition', 2, inside, own, undefined, [], { ...dropAt(0), fixed: true });
    assert.match(order, route);
    assert.match(order, /<dl class="brInterior">/);
    assert.match(order, /16 rooms.*Red giant.*3 floors.*Orbital support.*Blocked/s);
    assert.match(order, /The Last Shift.*Restore power.*Shore power · Floor 1.*Copy the crew roll.*Purser · Floor 2/s);
    assert.match(order, /Optional recorder.*Archive · Floor 3.*Play the recording.*weapon case.*guardian/s);
    assert.match(order, /freight door from inside.*shortcut.*supplies/);
    assert.doesNotMatch(order, /data-do="job|freight return/i);
  }
  assert.match(briefingStyle, /\.brInterior\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(briefingStyle, /\[data-expedition\] h3\{text-transform:none/);
  assert.match(keysPanel('expedition'), /entry pad.*ring.*transmat leaves/);
  const read = landingRead(inside, dropAt(0));
  assert.equal(read.title, 'The Ice House');
  assert.deepEqual(read.rows, [
    ['Landing', 'Fixed'],
    ['Extraction', 'Same pad'],
  ]);
});

test('indoor orders show the assigned contract at a fixed landing without legacy directions', () => {
  const inside: BriefMap = {
    ...map,
    kind: 'expedition',
    interior: {
      name: 'The Ice House',
      site: 'Space derelict',
      rooms: 16,
      sequence: 0,
      contract: {
        title: 'Silent Orbit',
        summary: 'Choose where to send power.',
        note: 'Powering the pad speeds up extraction.',
      },
    },
    jobs: [{ x: 5, z: 1, task: 'contract', action: 'Power the pad', mode: 'choice', name: 'Circuit box' }],
  };
  const html = ordersPanel('expedition', 1, inside, 12);
  assert.match(html, /Silent Orbit.*Power the pad.*Choice · Circuit box/s);
  assert.match(html, /Powering the pad speeds up extraction/);
  assert.doesNotMatch(html, /the crew roll|The Last Shift|data-do="job|Start the relay|Isolate the line/);
});

test('the selected variant replaces classic orders and inherited conditions never grant a landing', () => {
  const scenario: BriefMap = {
    ...map,
    kind: 'conquest',
    variant: 1,
    camps: [],
    jobs: [],
    scars: 1 | (4 << 5) | (2 << 10) | (1 << 15) | (2 << 17) | (1 << 19) | (1 << 20) | (1 << 23),
    posts: [
      { name: 'Headland', letter: 'A', x: 10, z: 0, holder: 'ours' },
      { name: 'Rubble', letter: 'B', x: 20, z: 0, holder: null },
      { name: 'Hill', letter: 'C', x: 30, z: 0, holder: 'theirs' },
    ],
  };
  const orders = ordersPanel('conquest', 1, scenario, 30);
  assert.match(orders, /Breakthrough.*Secure B, C, then D in order/);
  assert.doesNotMatch(orders, /hold every post for 20 seconds/);
  assert.match(orders, /Bridge out · 1 wreck · 2 craters/);
  assert.match(orders, /Reinforcements take longer for your side · Fire support takes longer for the enemy/);
  assert.match(orders, /Headland.*Allied defenses.*Rubble.*Damaged.*Hill.*Enemy defenses/);
  assert.match(orders, /data-do="post:0"/);
  assert.doesNotMatch(orders, /data-do="post:[12]"/);
});

test('mission planning takes over the console without a second floating frame', () => {
  assert.match(briefingStyle, /#briefing \.brFrame\{width:100%;height:100%;[^}]*background:none/);
  assert.match(briefingStyle, /#briefing \.brFrame:before\{display:none/);
  assert.match(briefingStyle, /#briefing\[data-steady\]/);
});

test('Conquest briefs both stages, the right beachhead and the legacy practice order', () => {
  const brief = (variant: number, attacks = true, level = 1) =>
    ordersPanel(
      'conquest',
      level,
      {
        ...map,
        kind: 'conquest',
        level,
        variant,
        jobs: [],
        camps: [],
        posts: [...'ABCDE'].map((letter, n) => ({
          name: 'Camp',
          letter,
          x: n * 100,
          z: 0,
          holder: n === 0 || (n === 1 && !attacks) ? 'ours' : null,
        })),
      },
      30,
    );
  assert.match(brief(1), /8s.*Defend C and D for 20s/);
  assert.match(brief(2), /B and D for 10s.*open E.*Defend D and E/);
  assert.match(brief(3), /Take B within 90s.*12s from any of them.*from D or E/);
  assert.match(brief(3, false), /Take C within 90s.*from D or E/);
  assert.match(brief(4), /A, B and C for 15s.*from B or D/);
  assert.match(brief(4, false, 0), /either B or D for 15s/);
});
