// What the planning of a mission says: which it is, its jobs and how hard it is, and how near the enemy the squad
// lands. The map beside it is `briefingMap.ts`'s, and the pads are `briefingSquad.ts`'s.
import { inherited } from '../platform/afterWords.ts';
import { RELAY_POST } from '../../../shared/rooms/rally.ts';
import { conditions } from '../../../shared/war/battlefield.ts';
import { CONTROL, MARKS, RUN_LIMIT } from '../../../shared/war/fleet.ts';
import { difficultyLevels, hardestAt } from '../../../shared/crew/commanderCareer.ts';
import type {
  BriefDrop,
  BriefFront,
  BriefingMenu,
  BriefJob,
  BriefMap,
  BriefWar,
  CampSize,
  MissionKind,
} from '../platform/briefing.ts';
import { nextFlight, relayRecord } from '../platform/relayWords.ts';
import { operations } from '../platform/operationOrders.ts';
import { battles, fieldOrder } from '../platform/battle.ts';
import { difficulties } from '../platform/difficulty.ts';
import { frontPercent } from '../platform/outcome.ts';
import type { Mark } from './briefingCompany.ts';
import { doctrine, missionNames } from '../platform/warWords.ts';
import { hears, sees, shifted } from './briefingMap.ts';
import { plainText as text } from './starfarerService.ts';

export const kinds: Readonly<Record<MissionKind, readonly [name: string, size: string, words: string]>> = {
  expedition: [
    missionNames.expedition,
    'Interior',
    'Start the relay. Keep one soldier in its ring until power returns. Copy the crew roll, then call the transmat at the entry pad.',
  ],
  open: [missionNames.open, '800 m', 'Do the jobs in any order. Then call the transmat and extract.'],
  hold: [missionNames.hold, '200 m', 'Protect the machine until it finishes. Then extract.'],
  conquest: [
    missionNames.conquest,
    '800 m',
    'Drain enemy reinforcements or hold every post for 20 seconds. Then extract.',
  ],
};
const dispatch: Readonly<Record<NonNullable<BriefMap['field']>['region'], string>> = {
  held: 'The line holds. Secure outposts for cover at extraction.',
  contested: 'Patrols contest the flanks. Hold an outpost for help at extraction.',
  lost: 'The line has broken. Look for stranded vehicles.',
  overrun: 'The Lattice has overrun the area. Recover armor before moving out.',
  axis: 'The Axis is overhead. Expect heavy resistance and check for a stranded Mastiff.',
};
const held: Readonly<Record<CampSize, string>> = {
  job: 'Job guards',
  post: 'Guard post',
  light: 'Small camp',
  medium: 'Camp',
  heavy: 'Large camp',
};
const many = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;
const key = (name: string, pad: string) => `<kbd aria-hidden="true"><span>${name}</span><span>${pad}</span></kbd>`;
export const button = (act: string, label: string, more = '') =>
  `<button type="button" data-do="${act}"${more && ` ${more}`}>${label}</button>`;
export const heading = (label: string) => `<div class="brLine"><h3>${label}</h3><i></i></div>`;

export const steps = ['Mission', 'Squad'] as const;

/** The whole screen, whose parts are filled as the player goes on. */
export const briefStage = ({ world, site }: Pick<BriefingMenu, 'world' | 'site'>) =>
  `<div class="brFrame"><header>
 <h1 id="brTitle">${text(world)}</h1><span class="brWhere">${text(site)}</span>${button('back', '')}</header>
 <nav role="tablist" aria-label="Plan mission">${key('Q', 'LB')}${steps
   .map((name, i) =>
     button(
       `step:${i}`,
       `<i aria-hidden="true">${i + 1}</i>${name}`,
       `role="tab" id="brTab${i}" aria-controls="brStep${i}"`,
     ),
   )
   .join('')}${key('E', 'RB')}</nav>
 <div class="brStep brBrief" id="brStep0" role="tabpanel" aria-labelledby="brTab0">
 <div class="brGround"><div class="brMap"><canvas id="brMap" tabindex="0" role="application" aria-label="Mission map. The arrow keys move the landing." aria-describedby="brHeard"></canvas><p id="brWait"></p></div>
 <div id="brRead"></div><section id="brKeys"></section></div>
 <article id="brOrders" aria-label="Mission orders"></article></div>
 <div class="brStep brSquad" id="brStep1" role="tabpanel" aria-labelledby="brTab1"></div>
 <footer><ul id="brMates" aria-label="Your Company"></ul><p id="brSaid"></p><p id="brHeard" role="status"></p>${button('next', '')}</footer></div>`;

const between = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const metres = (far: number) => `${Math.round(far)} m`;
const quarters = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
/** Which way one place is from another. */
const quarter = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  quarters[(Math.round((Math.atan2(b.x - a.x, a.z - b.z) / Math.PI) * 4) + 8) % 8]!;

/** What a job asks, and where. */
export function jobWords(job: BriefJob): [asks: string, where: string] {
  if (job.task === 'nest') return [`Break ${many(job.nests, 'nest')}`, held[job.size]];
  if (job.task === 'carry') {
    // Two places can have one name.
    const { name, to } = job;
    return [
      'Carry the power cell to its cradle',
      name === to.name ? `${name}, ${metres(between(job, to))} ${quarter(job, to)}` : `${name} to ${to.name}`,
    ];
  }
  if (job.task === 'contract')
    return [job.action, (job.mode === 'choice' ? 'Choice · ' : job.mode === 'extra' ? 'Optional · ' : '') + job.name];
  if (job.task === 'feed') return ['Power freight', job.name];
  if (job.task === 'circuit') return ['Close the breaker', job.name];
  if (job.task === 'transmit') return ['Send the names', job.name];
  if (job.task === 'relay') return ['Restore power', job.name];
  if (job.task === 'roll') return ['Copy the crew roll', job.name];
  if (job.task === 'recorder') return ['Optional recorder', job.name];
  if (job.task === 'hold') return ['Protect the machine', 'Keep the gates shut'];
  return ['Start the machine and stay by it', job.name];
}

/** How many of each place the enemy holds, and the wait for the transmat: what a harder mission has more of. */
function facts({ camps, gates, posts, arrival, kind, interior }: BriefMap, war?: BriefWar): string {
  // The Transmitter applies the Desert bonus to every kind (worlds.rs).
  // Work in tenths so the engineers' shorter wait stays readable with the 80% multiplier.
  const wait = war?.perks.includes('desert') ? (arrival * 8) / 10 : arrival;
  const guards = camps.filter(({ size }) => size === 'post').length,
    nested = camps.filter(({ size }) => size !== 'post' && size !== 'job').length;
  const has = (whose: 'ours' | 'theirs' | null) => posts.filter(({ holder }) => holder === whose).length;
  const rows = interior
    ? [
        [interior.site, interior.rooms + ' rooms'],
        ...(interior.district ? [[interior.district, interior.floors + ' floors']] : []),
        ['Orbital support', 'Blocked'],
      ]
    : kind === 'conquest'
      ? [
          ['Your posts', has('ours')],
          ['Open posts', has(null)],
          ['Enemy posts', has('theirs')],
        ]
      : kind === 'open'
        ? [
            ['Camps', nested],
            ['Guard posts', guards],
          ]
        : [
            ['Outer gates', gates.filter(({ inner }) => !inner).length],
            ['Inner gates', gates.filter(({ inner }) => inner).length],
          ];
  return [...rows, ['Transmat wait', `${wait} s`]]
    .map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`)
    .join('');
}

const marks: Readonly<Record<MissionKind, readonly (readonly [mark: string, what: string])[]>> = {
  expedition: [
    ['land', 'Entry pad'],
    ['job', 'Objective'],
    ['exit', 'Extraction'],
  ],
  open: [
    ['land', 'You land'],
    ['job', 'Job'],
    ['exit', 'Extraction'],
    ['heavy', 'Camp, several nests'],
    ['light', 'Camp, one nest'],
    ['post', 'Guard post'],
  ],
  hold: [
    ['land', 'You land'],
    ['job', 'Machine'],
    ['exit', 'Extraction'],
    ['outer', 'Outer gate'],
    ['inner', 'Inner gate'],
  ],
  conquest: [
    ['land', 'You land'],
    ['ours', 'Your post'],
    ['neither', 'Open post'],
    ['theirs', 'Enemy post'],
    ['exit', 'Extraction'],
  ],
};
const notes: Readonly<Record<MissionKind, string>> = {
  expedition: 'Stay in the entry pad ring until the transmat leaves.',
  open: 'Enemies guard every job. The map marks camps and guard posts, but not patrols.',
  hold: 'Route backup power to the machine or gates. Work at a gate end to repair it.',
  conquest: 'Each side has limited reinforcements. Losing soldiers or holding fewer posts uses them up.',
};

/** The front the mission is flown on: whose attack it is, how far it has got, and how long is left. */
export function frontPanel({ title, sides: [attack, defense], bar, left }: BriefFront): string {
  const got = frontPercent(bar),
    leftOver = frontPercent(1 - bar);
  const side = ({ name, color, own }: typeof attack, how: string, share: string) =>
    `<span style="--side:${color}"${own ? ' data-own' : ''}><b>${text(name)} <strong>${share}</strong></b><small>${how}${own ? ', your side' : ''}</small></span>`;
  return `<section class="brFront"><div class="brBattle"><b>${text(title)}</b>${left === null ? '' : `<small>${text(left)} left</small>`}</div>
 <div class="brBar" role="img" aria-label="${text(attack.name)} ${got}, ${text(defense.name)} ${leftOver}" style="--got:${bar * 100}%;--on:${attack.color};--off:${defense.color}"><i></i></div>
 <div class="brSides">${side(attack, 'Attacking', got)}${side(defense, 'Defending', leftOver)}</div></section>`;
}

/** A room's launch order is fixed even if the regional works change before a late arrival. */
function fieldPanel(map: BriefMap) {
  const battle = battles[map.variant ?? 0] ?? battles[0];
  const { closed, wrecks, craters, supply, orbital } = conditions(map.scars);
  const side = (mask: number) => (mask === 3 ? 'both sides' : mask === 1 ? 'your side' : 'the enemy');
  const lines = [];
  if (closed) lines.push('Bridge out');
  if (wrecks) lines.push(many(wrecks, 'wreck'));
  if (craters) lines.push(many(craters, 'crater'));
  if (supply) lines.push('Reinforcements take longer for ' + side(supply));
  if (orbital) lines.push('Fire support takes longer for ' + side(orbital));
  // The surveyed starting flags are fixed even if the campaign moves on before launch.
  const attacks = map.posts[1]?.holder !== 'ours';
  const directive =
    battle.key === 'classic' ? kinds.conquest[2] : fieldOrder(battle, map.level, attacks) + ' Then extract.';
  return (
    `<p><strong>${text(battle.name)}</strong> · ${text(directive)}</p>` +
    (lines.length ? `<p class="brNote">${lines.join(' · ')}</p>` : '')
  );
}

/** A secondary order. Neither a hostile post nor an orbital contest changes who can choose a drop. */
function fleetPanel({ fleet, posts, sides, blockade }: BriefMap): string {
  if (blockade)
    return `<section class="brFront brFleet"><div class="brBattle"><b>${text(blockade)} orbital blockade</b></div>
    <p>Enemy ships block flank landings. Choose a friendly post.</p></section>`;
  const relay = posts[RELAY_POST];
  if (!fleet || !relay || !sides) return '';
  const { ours, theirs, job, ends } = fleet;
  const letter = text(relay.letter),
    full = ours >= MARKS;
  const task = job === 'raid' ? 'Raid the relay' : 'Guard the relay';
  const local = relayRecord(ours, fleet.ourRuns),
    rival = relayRecord(theirs, fleet.theirRuns);
  const score = (name: string, line: typeof local) => {
    const count = line.runs ? ' in ' + line.count : '';
    return `<b>${text(name)} <strong>${line.marks}/${MARKS}</strong>${count}
      <span class="brRate"><i style="--got:${line.ratio * 100}%"></i>${line.rate}</span></b>`;
  };
  const closes = new Date(ends * 3600000).toISOString().slice(11, 16);
  const how = full
    ? 'Your fleet has all its marks. The ground battle still counts.'
    : 'Hold post ' + letter + ' when you win, then extract for one mark.';
  return `<section class="brFront brFleet">
  <div class="brBattle"><b>${full ? 'Fleet order filled' : task + ' at ' + letter}</b><small>Ends ${closes} UTC</small></div>
  <div class="brSides">${score(sides.ours, local)}${score(sides.theirs, rival)}</div>
  <p>${how}</p>${full ? '' : '<p class="brForecast">' + nextFlight(local, rival, letter) + '</p>'}
  <small>Both sides must extract. The higher relay rate wins a ${CONTROL}h blockade. Stop at ${MARKS} marks. Up to ${RUN_LIMIT} runs count.</small>
  </section>`;
}

/** The field's two armies in the order of the tally, independent of who attacked. */
function doctrinePanel({ ours, theirs }: NonNullable<BriefMap['sides']>): string {
  const ally = doctrine[ours],
    enemy = doctrine[theirs];
  if (!ally || !enemy || ours === theirs) return '';
  return `${heading('Field doctrine')}<div class="brDoctrine">
 <div><b>Allies · ${text(ours)}</b><p>${ally.move} ${ally.ally}</p></div>
 <div><b>Enemy · ${text(theirs)}</b><p>${enemy.move} ${enemy.enemy}</p></div></div>`;
}

/** Where each of the Company would land, which whoever `leads` can take, and the player's own they can take back. */
function marksPanel(marks: readonly Mark[], { jobs, posts }: BriefMap, leads: boolean): string {
  if (!marks.length) return '';
  const places = posts.length ? posts : jobs;
  const rows = marks.map((mark) => {
    const far = places.map((place) => between(place, mark)),
      nearest = Math.min(...far),
      which = far.indexOf(nearest),
      place = posts.length ? `post ${posts[which]!.letter}` : `job ${which + 1}`;
    const said = `<i class="brPin"${mark.yours ? ' data-yours' : ''} aria-hidden="true">${text([...mark.name][0] ?? '')}</i><span><b>${mark.yours ? 'Your mark' : text(mark.name)}</b><small>${metres(nearest)} from ${place}</small></span>`;
    const act = mark.yours ? button('unmark', said, 'title="Remove your mark"') : `<div>${said}</div>`;
    return `<li>${leads ? button(`mark:${mark.mate}`, said, 'title="Land at this mark"') : act}</li>`;
  });
  return `${heading('Landings marked')}<ul class="brMarks">${rows.join('')}</ul>`;
}

/** The same alternative as the amber marker. Only the leader can change the Company landing. */
function flankRow(map: BriefMap, leads: boolean, drop?: BriefDrop): string {
  if (!map.supply) return '';
  const { flank } = map;
  if (!flank) return `<p class="brNote">${text(map.supply)} found no clear flank. Use a friendly post.</p>`;
  const title = `Flank by ${map.posts[flank.post]!.letter}`;
  const route = 'Via ' + text(map.supply);
  const label = leads ? 'Land on the flank' : 'Mark the flank for your leader';
  const mark = '<i class="brFlankPin" aria-hidden="true"></i>';
  const words = `<span><b>${title}</b><small>${route}</small></span>`;
  const hint = drop?.flank ? 'Selected' : leads ? 'Land here' : 'Mark';
  const more = `title="${label}" aria-label="${label}. ${title}. ${route}"`;
  const row = button('flank', mark + words + `<small class="brRange">${hint}</small>`, more);
  return `<ol class="brFlank"><li>${row}</li></ol>`;
}

/** The orders beside the map. With no `map` yet, only what is picked, which is whoever leads to change: `own` is their
 *  level, which opens the harder difficulties, and null for the rest, who go by the one chosen. */
export function ordersPanel(
  kind: MissionKind,
  level: number,
  map: BriefMap | undefined,
  own: number | null,
  war?: BriefWar,
  landings: readonly Mark[] = [],
  drop?: BriefDrop,
): string {
  const leads = own !== null,
    hardest = leads ? hardestAt(own) : difficulties.length - 1,
    next = difficulties[hardest + 1];
  const choice = (made: boolean) => `aria-pressed="${made}"${leads ? '' : ' disabled'}`;
  const sequence = kind === 'expedition' ? map?.interior?.sequence : undefined;
  const contract = kind === 'expedition' ? map?.interior?.contract : undefined;
  const assignment = kind === 'open' && map?.operation ? operations[map.operation] : undefined;
  const words = assignment
    ? text(assignment.brief)
    : contract
      ? text(contract.summary)
      : kind === 'expedition' && !map
        ? 'Surveying the route from the entry pad.'
        : sequence === 1
          ? 'Power the freight door at the circuit box. Copy the crew roll, then start the relay on the way back.'
          : sequence === 2
            ? 'Close the breaker and start the relay in either order. Copy the crew roll and return to the entry pad.'
            : sequence === 3
              ? 'Start the relay and copy the crew roll. Send the names from freight or the relay before calling the transmat.'
              : kinds[kind][2];
  const freight = contract
    ? text(contract.note)
    : sequence === 1
      ? 'The freight door leads straight from entry to the inner decks.'
      : sequence === 2
        ? 'Open the freight door from inside for supplies.'
        : sequence === undefined
          ? 'Open the freight door from inside for a shortcut and supplies.'
          : 'Isolate the line at the first junction to keep the intake open. If the shutter falls, leave through freight.';
  // With no war to go by, or no front there any more, whatever is flown there is for nothing.
  const had = war ? (war.front?.kinds ?? [kind]) : (Object.keys(kinds) as MissionKind[]);
  const missions = had.map((each) =>
    button(`kind:${each}`, `<b>${kinds[each][0]}</b><small>${kinds[each][1]}</small>`, choice(each === kind)),
  );
  const levels = difficulties.map((each, i) => {
    const opens = difficultyLevels[i]!;
    if (i > hardest)
      return `<button type="button" disabled data-locked aria-label="${each}. Opens at commander level ${opens}"><small><span>Level </span>${opens}</small><b>${each}</b></button>`;
    const bars = `<i aria-hidden="true">${'<u></u>'.repeat(i + 1)}</i>`;
    return button(`level:${i}`, `${bars}<b>${each}</b>`, choice(i === level));
  });
  const range = (place: { x: number; z: number }) =>
    drop ? `<small class="brRange">${metres(between(drop, place))}</small>` : '';
  const field = conditions(map?.scars);
  const posts = map?.posts.map((post, i) => {
    const { letter, name, holder } = post;
    const order = map.fleet && map.fleet.ours < MARKS && i === RELAY_POST;
    const whose = order
      ? 'Fleet relay'
      : holder === 'ours'
        ? 'Your post'
        : holder === 'theirs'
          ? 'Enemy post'
          : 'Open post';
    const bit = 1 << i;
    const works =
      field.ruined & bit
        ? 'Damaged'
        : field.ours & bit
          ? 'Allied defenses'
          : field.theirs & bit
            ? 'Enemy defenses'
            : '';
    const said = `<i class="brPost" data-holder="${holder ?? 'none'}" aria-hidden="true"><b>${letter}</b></i><span><b>${text(name)}</b><small>${whose}</small>${works ? `<small>${works}</small>` : ''}</span>${range(post)}`;
    return `<li>${holder === 'ours' && leads ? button(`post:${i}`, said, `title="Land by post ${letter}"`) : `<div>${said}</div>`}</li>`;
  });
  const headingText =
    kind === 'conquest'
      ? 'Command posts'
      : kind === 'expedition'
        ? contract
          ? text(contract.title)
          : map
            ? 'The Last Shift'
            : 'Site orders'
        : assignment
          ? text(assignment.title)
          : 'Jobs';
  const jobs = map?.jobs.map((job, i) => {
    const [asks, where] = jobWords(job),
      open = map.kind === 'open' && leads;
    const said = `<i class="brNumber" aria-hidden="true"><b>${i + 1}</b></i><span><b>${text(asks)}</b><small>${text(where)}</small></span>${range(job)}`;
    return `<li>${open ? button(`job:${i}`, said, `title="Land near this job"`) : `<div>${said}</div>`}</li>`;
  });
  return `${war?.front ? frontPanel(war.front) : ''}<div class="brKinds" role="group" aria-label="Mission">${missions.join('')}</div>
 ${kind === 'conquest' && map?.kind === 'conquest' ? fieldPanel(map) : `<p>${words}</p>`}
 ${map && inherited(map) ? `<p class="brNote"><strong>Regional conditions</strong> · ${text(inherited(map))}</p>` : ''}
 ${map?.field ? `<p class="brNote"><strong>${text(map.field.ours)} garrison</strong> · ${dispatch[map.field.region]}</p>` : ''}
 ${heading('Difficulty')}<div class="brLevels" role="group" aria-label="Difficulty">${levels.join('')}</div>
 ${next ? `<p class="brNote">${next} opens at commander level ${difficultyLevels[hardest + 1]!}. You are level ${own!}.</p>` : ''}
 <dl${map?.interior ? ' class="brInterior"' : map ? '' : ' data-wait'}>${map ? facts(map, war) : ''}</dl>
 ${kind === 'conquest' && map?.kind === 'conquest' ? fleetPanel(map) : ''}
 ${kind === 'conquest' && map?.kind === 'conquest' && map.sides ? doctrinePanel(map.sides) : ''}
 ${map ? flankRow(map, leads, drop) : ''}
 <div class="brLine"${kind === 'expedition' ? ' data-expedition' : ''}><h3>${headingText}</h3><i></i>${drop ? '<small>From landing</small>' : ''}</div><ol${kind === 'conquest' ? ' class="brPosts"' : ''}>${(kind === 'conquest' ? posts : jobs)?.join('') ?? ''}</ol>
 ${kind === 'expedition' && map ? `<p class="brNote">Play the recording to unlock the weapon case. Watch for a guardian.</p><p class="brNote">${freight}</p>` : ''}
 ${map ? marksPanel(landings, map, leads) : ''}`;
}

/** What each mark on the map is, beside it. */
export const keysPanel = (kind: MissionKind) =>
  `${heading('Map key')}<div class="brKey">${marks[kind]
    .map(([mark, what]) => `<span><canvas data-mark="${mark}" aria-hidden="true"></canvas>${what}</span>`)
    .join('')}</div><p class="brNote">${notes[kind]}</p>`;

export type Tone = 'clear' | 'heard' | 'seen';
export interface Reading {
  readonly tone: Tone;
  /** What the landing means, in a few words, and why it is not where it was asked for. */
  readonly title: string;
  readonly moved: string;
  /** How far it is to what matters. */
  readonly rows: readonly (readonly [string, string])[];
}

/** What landing at a point means: whether guards see it, hear a shot from it, or neither, by the rules' own ranges. */
export function landingRead(map: BriefMap, drop: BriefDrop): Reading {
  const exit = ['Extraction', metres(between(drop, map.exit))] as const;
  if (map.interior)
    return {
      tone: 'clear',
      title: map.interior.name,
      moved: '',
      rows: [
        ['Landing', 'Fixed'],
        ['Extraction', 'Same pad'],
      ],
    };
  if (map.kind === 'hold')
    return {
      ...{ tone: 'clear', title: 'You land by the machine', moved: '' },
      rows: [
        [
          'Outer gates',
          metres(Math.min(...map.gates.filter(({ inner }) => !inner).map((gate) => between(gate, drop)))),
        ],
        exit,
      ],
    };
  if (map.kind === 'conquest') {
    const letter = map.posts[drop.post!]!.letter;
    const enemy = map.posts.filter(({ holder }) => holder === 'theirs').map((post) => between(post, drop));
    return {
      ...{ tone: 'clear', title: drop.flank ? `Flank landing by post ${letter}` : `You land by post ${letter}` },
      moved: shifted(drop) ? `${drop.why}. Moved ${metres(drop.moved)}.` : '',
      rows: [['Enemy post', metres(Math.min(...enemy))], exit],
    };
  }
  const camp = drop.camp === undefined ? undefined : map.camps[drop.camp],
    gap = camp ? drop.near! - camp.reach : Infinity,
    far = map.jobs.map((job) => between(job, drop)),
    first = far.indexOf(Math.min(...far));
  const tone = gap <= sees ? 'seen' : gap <= hears ? 'heard' : 'clear';
  return {
    tone,
    title: { seen: 'Guards see you land', heard: 'Guards hear your shots', clear: 'No guards near' }[tone],
    moved: shifted(drop) ? `${drop.why}. Moved ${metres(drop.moved)}.` : '',
    rows: [
      ...(camp ? [[held[camp.size], metres(drop.near!)] as const] : []),
      [`Job ${first + 1}`, metres(far[first]!)],
      exit,
    ],
  };
}

export const readPanel = ({ tone, title, moved, rows }: Reading, preview = false) =>
  `<div class="brTone" data-tone="${tone}"><i aria-hidden="true"></i><span><small class="brMode">${preview ? 'Preview' : 'Landing'}</small><b>${title}</b>${moved && `<small class="brMoved">${moved}</small>`}</span></div>
 <dl>${rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
/** The same for a screen reader, in one breath. */
export const readAloud = ({ title, moved, rows }: Reading) =>
  `${moved} ${title}. ${rows.map(([name, value]) => `${name} ${value}`).join(', ')}.`.trim();

export const nextButton = (label: string) => `<span>${label}</span>${key('Enter', 'A')}`;
export const backButton = (step: number) => `<span>${step ? 'Back' : 'Galaxy map'}</span>${key('Esc', 'B')}`;
