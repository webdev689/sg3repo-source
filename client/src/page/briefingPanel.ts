// What the briefing at a transmat pad says: the mission, its jobs and how hard it is, how near the enemy the squad
// lands, and who is on the pads. The map beside it is `briefingMap.ts`'s.
import type { BriefDrop, BriefingMenu, BriefJob, BriefMap, CampSize, MissionKind } from '../platform/briefing.ts';
import { difficulties } from '../platform/difficulty.ts';
import { artAt } from '../platform/art.ts';
import { lootIcon } from '../platform/loot.ts';
import { weaponClass } from '../platform/armory.ts';
import { hears, sees, shifted } from './briefingMap.ts';
import { type Catalog, picture } from './fieldArmory.ts';
import { factionGlyph, fragArt } from './starfarerArt.ts';
import { plainText as text } from './starfarerService.ts';

export const kinds: Readonly<Record<MissionKind, readonly [name: string, size: string, words: string]>> = {
  open: ['Open country', '800 m', 'Do every job, in any order. Then call the transmat and get out.'],
  hold: ['Walled place', '200 m', 'Keep the machine standing until it finishes. Then get out.'],
};
/** The orbital support a mission has, in the order it is called. */
const support = ['Gatling', 'Field supplies', 'Kinetic strike', 'Boost pack'];
const held: Readonly<Record<CampSize, string>> = {
  post: 'Guard post',
  light: 'Small camp',
  medium: 'Camp',
  heavy: 'Large camp',
};
const many = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;
const key = (name: string) => `<kbd aria-hidden="true">${name}</kbd>`;
const button = (act: string, label: string, more = '') =>
  `<button type="button" data-do="${act}"${more && ` ${more}`}>${label}</button>`;
const heading = (label: string) => `<div class="brLine"><h3>${label}</h3><i></i></div>`;

export const steps = ['Briefing', 'Squad'] as const;

/** The whole screen, whose parts are filled as the player goes on. */
export const briefStage = ({ world, site }: Pick<BriefingMenu, 'world' | 'site'>) =>
  `<div class="brFrame"><header><img src="${artAt('pause/logo')}" alt="Stargrim">
 <h1 id="brTitle">${text(world)}</h1><span class="brWhere">${text(site)}</span>${button('back', '')}</header>
 <nav role="tablist" aria-label="Transmat">${key('Q')}${steps
   .map((name, i) => button(`step:${i}`, name, `role="tab" id="brTab${i}" aria-controls="brStep${i}"`))
   .join('')}${key('E')}</nav>
 <div class="brStep brBrief" id="brStep0" role="tabpanel" aria-labelledby="brTab0">
 <div class="brGround"><div class="brMap"><canvas id="brMap" tabindex="0" role="application" aria-label="Mission map. The arrow keys move the landing." aria-describedby="brHeard"></canvas><p id="brWait"></p></div>
 <div id="brRead"></div></div>
 <article id="brOrders"></article></div>
 <div class="brStep brSquad" id="brStep1" role="tabpanel" aria-labelledby="brTab1"></div>
 <footer><p id="brSaid"></p><p id="brHeard" role="status"></p>${button('next', '')}</footer></div>`;

/** What a job asks, and where. */
export function jobWords(job: BriefJob): [asks: string, where: string] {
  if (job.task === 'nest') return [`Break ${many(job.nests, 'nest')}`, `${held[job.size]}, ${job.name}`];
  if (job.task === 'carry') return ['Carry the cell to its cradle', `${job.name} to ${job.to.name}`];
  if (job.task === 'hold') return ['Protect the machine', 'Shut the gates, and shut them again'];
  return ['Start the machine and stay by it', job.name];
}

/** How many of each place the enemy holds, and the wait for the way out: what a harder mission has more of. */
function facts({ camps, gates, arrival, kind }: BriefMap): string {
  const posts = camps.filter(({ size }) => size === 'post').length;
  const rows =
    kind === 'open'
      ? [
          ['Camps', camps.length - posts],
          ['Guard posts', posts],
        ]
      : [
          ['Outer gates', gates.filter(({ inner }) => !inner).length],
          ['Inner gates', gates.filter(({ inner }) => inner).length],
        ];
  return [...rows, ['Transmat in', `${arrival} s`]]
    .map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`)
    .join('');
}

const marks: Readonly<Record<MissionKind, readonly (readonly [mark: string, what: string])[]>> = {
  open: [
    ['land', 'You land'],
    ['job', 'Job'],
    ['exit', 'Way out'],
    ['heavy', 'Camp, more nests'],
    ['light', 'Camp, one nest'],
    ['post', 'Guard post'],
  ],
  hold: [
    ['land', 'You land'],
    ['job', 'Machine'],
    ['exit', 'Way out'],
    ['outer', 'Outer gate'],
    ['inner', 'Inner gate'],
  ],
};

/** The orders beside the map. With no `map` yet, only what is picked. */
export function ordersPanel(kind: MissionKind, level: number, map: BriefMap | undefined): string {
  const [, , words] = kinds[kind];
  const missions = (Object.keys(kinds) as MissionKind[]).map((each) =>
    button(
      `kind:${each}`,
      `<b>${kinds[each][0]}</b><small>${kinds[each][1]}</small>`,
      `aria-pressed="${each === kind}"`,
    ),
  );
  const levels = difficulties.map((each, i) =>
    button(
      `level:${i}`,
      `<i aria-hidden="true">${'<u></u>'.repeat(i + 1)}</i><b>${each}</b>`,
      `aria-pressed="${i === level}"`,
    ),
  );
  const jobs = map?.jobs.map((job, i) => {
    const [asks, where] = jobWords(job),
      open = map.kind === 'open';
    const said = `<i class="brNumber" aria-hidden="true"><b>${i + 1}</b></i><span><b>${asks}</b><small>${text(where)}</small></span>`;
    return `<li>${open ? button(`job:${i}`, said, `title="Land near this job"`) : `<div>${said}</div>`}</li>`;
  });
  return `<div class="brKinds" role="group" aria-label="Mission">${missions.join('')}</div>
 <p>${words}</p>
 ${heading('Difficulty')}<div class="brLevels" role="group" aria-label="Difficulty">${levels.join('')}</div>
 <dl${map ? '' : ' data-wait'}>${map ? facts(map) : ''}</dl>
 ${heading('Jobs')}<ol>${jobs?.join('') ?? ''}</ol>
 ${heading('Map key')}<div class="brKey">${marks[kind]
   .map(([mark, what]) => `<span><canvas data-mark="${mark}" aria-hidden="true"></canvas>${what}</span>`)
   .join('')}</div><p class="brNote">${
   kind === 'open'
     ? 'Every camp and guard post is marked. Patrols are not.'
     : 'They come at the outer gates, from every side.'
 }</p>`;
}

export type Tone = 'clear' | 'heard' | 'seen';
export interface Reading {
  readonly tone: Tone;
  /** What the landing means, in a few words, and why it is not where it was asked for. */
  readonly title: string;
  readonly moved: string;
  /** How far it is to what matters. */
  readonly rows: readonly (readonly [string, string])[];
}
const between = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const metres = (far: number) => `${Math.round(far)} m`;

/** What landing at a point means: whether guards see it, hear a shot from it, or neither, by the rules' own ranges. */
export function landingRead(map: BriefMap, drop: BriefDrop): Reading {
  const exit = ['Way out', metres(between(drop, map.exit))] as const;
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

export const readPanel = ({ tone, title, moved, rows }: Reading) =>
  `<div class="brTone" data-tone="${tone}"><i aria-hidden="true"></i><span><b>${title}</b>${moved && `<small>${moved}</small>`}</span></div>
 <dl>${rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
/** The same for a screen reader, in one breath. */
export const readAloud = ({ title, moved, rows }: Reading) =>
  `${moved} ${title}. ${rows.map(([name, value]) => `${name} ${value}`).join(', ')}.`.trim();

/** The weapon a soldier carries down: the one fitted in their file, or the faction's plain one. */
function weapon({ gun: { name, icon, fit } }: BriefingMenu, book: Catalog | undefined): [string, string, string] {
  if (!fit) return [name, '', `<i class="brGun" style="--row:${(icon * 100) / 16}%"></i>`];
  const made = book?.founders[fit.foundry].arms[fit.variant >> 1] ?? '';
  return [
    made,
    { rifle: 'Rifle', lmg: 'LMG', sniper: 'Sniper', shotgun: 'Shotgun', handgun: 'Handgun' }[weaponClass(fit.variant)]!,
    `<i class="brGun brFitted" style="background-image:${book ? picture(book, made, fit.sight) : 'none'}"></i>`,
  ];
}

/** The four pads: the player's own soldier on the first, and those nobody stands on. */
export function squadPanel(menu: BriefingMenu, ready: boolean, book?: Catalog): string {
  const { soldier, frags, patches } = menu,
    { record, call, name } = soldier,
    [gun, type, shown] = weapon(menu, book);
  const you = `<article class="brPad brYou"${ready ? ' data-ready' : ''} aria-label="Pad 1">
 <div class="brWho">${record ? `<span aria-hidden="true">${factionGlyph(record.faction)}</span>` : ''}<div><h4>Pad 1 / You</h4><h2>${text(call)}</h2><small>${text(record ? `${record.rank}, ${name}` : name)}</small></div></div>
 <div class="brDock"><i class="brBeam"></i><canvas id="brBody" role="img" aria-label="${text(name)}"></canvas><b class="brState">${ready ? 'Ready' : 'Not ready'}</b></div>
 <div class="brKit"><div class="brArm"><span><b>${text(gun)}</b><small>${type}</small></span>${shown}</div>
 <div>${fragArt}<b>${frags}</b><small>Frags</small></div><div><i class="brLoot" aria-hidden="true">${lootIcon({ kind: 'medkit', tier: 0 })}</i><b>${patches}</b><small>Medpatches</small></div></div></article>`;
  const others = [2, 3, 4].map(
    (n) =>
      `<article class="brPad brEmpty" aria-label="Pad ${n}"><h4>Pad ${n}</h4><i aria-hidden="true"></i><b>Empty</b></article>`,
  );
  return `<div class="brPads">${you}${others.join('')}</div>
 <aside><section>${heading('Orbital support')}<ul>${support.map((each) => `<li>${each}</li>`).join('')}</ul></section><section id="brPlan"></section></aside>`;
}

/** The mission as the squad's step sums it up. */
export function planPanel(kind: MissionKind, level: number, read: Reading | undefined): string {
  return `${heading('Mission')}<ul><li>${kinds[kind][0]}</li><li>${difficulties[level]!}</li>${
    read ? `<li data-tone="${read.tone}">${read.title}</li>` : ''
  }</ul>`;
}

/** What the last button does, and the line beside it. */
export function footWords(
  step: number,
  clock: number | undefined,
  ready: boolean,
  fixed = false,
): [act: string, said: string] {
  if (clock !== undefined) return ['Cancel', `Transmat in ${clock}`];
  if (!ready) return [step ? 'Ready up' : 'Squad', ''];
  return step
    ? ['Ready up', 'Only you go down for now.']
    : ['Squad', fixed ? '' : 'Pick a point on the map to land there.'];
}
export const nextButton = (label: string) => `<span>${label}</span>${key('Enter')}`;
export const backButton = (step: number) => `<span>${step ? 'Back' : 'Leave'}</span>${key('Esc')}`;
