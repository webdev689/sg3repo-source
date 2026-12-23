// The markup of the deployment's three screens: the planet, the briefing and the squad. What is on them is a mission's
// or the squad's, and every name comes from the game's own tables.
import type { World } from '../../client/src/game/conquestTypes.ts';
import { firearmArt, symbol } from '../../client/src/page/pauseInventory.ts';
import { lootIcon } from '../../client/src/platform/loot.ts';
import { plainText } from '../../client/src/page/starfarerService.ts';
import { factionGlyph, fragArt } from '../../client/src/page/starfarerArt.ts';
import { guns } from '../../client/src/mission/arms/guns.ts';
import type { Terrain } from '../../client/src/mission/operations/provinces.ts';
import { orders } from './landings.ts';
import { difficulties } from './skirmish.ts';
import type { Squad } from './squad.ts';

/** What the prototype's mission is played with. */
const rifle = guns['Crimson']!;
/** The orbital support there is in the game today, in the order a soldier calls it. */
export const calls = ['Gatling', 'Field supplies', 'Kinetic strike', 'Boost pack'] as const;

const button = (act: string, label: string, more = '', look = '') =>
  `<button type="button" data-do="${act}"${look && ` class="${look}"`}${more && ` ${more}`}>${label}</button>`;
export const key = (name: string) => `<kbd aria-hidden="true">${name}</kbd>`;
const line = (label: string) => `<div class="pLine"><h4>${label}</h4><i></i></div>`;
const two = (n: number) => String(n).padStart(2, '0');

/** A row of tabs as the pause menu has them, stepped through with Q and E. */
export function tabs(names: readonly string[], at: number, act: string, label: string, off = false) {
  const made = names.map((name, i) =>
    button(`${act}:${i}`, name, `role="tab" aria-selected="${i === at}"${off && i !== at ? ' disabled' : ''}`, 'pTab'),
  );
  // Q and E step the planets, so their hints stand with those and not with the systems.
  if (names[1] && act !== 'system') made.splice(0, names.length, key('Q'), ...made, key('E'));
  return `<div role="tablist" aria-label="${label}" style="display:contents">${made.join('')}</div>`;
}

interface PlanetSaid {
  world: World;
  system: string;
  /** The system's planets there is ground on. */
  planets: readonly { world: number; name: string; on: boolean }[];
  terrain: Terrain;
  names: readonly string[];
  region: number;
  held: boolean;
  hard: number;
  /** What to say in place of the land's picture, where it is not up. */
  waiting: string;
}
export function planetView(said: PlanetSaid): string {
  const { world, system, planets, terrain, names, region, held, hard, waiting } = said;
  const { zone, objective, dungeon } = orders[terrain],
    [grade, wait] = difficulties[hard]!;
  const row = (act: string, on: boolean, mark: string, title: string, note = '', size = '') =>
    button(
      act,
      `${mark && `<i>${mark}</i>`}<span><strong>${title}</strong>${note && `<small>${note}</small>`}</span>${size && `<i>${size}</i>`}`,
      `aria-pressed="${on}"`,
      'dpRow',
    );
  const step = (by: -1 | 1, label: string) =>
    button(`hard:${by}`, `<span class="dpLoud">${label}</span>`, difficulties[hard + by] ? '' : 'disabled', 'dpArrow');
  return `<article class="pPane pCard dpWorld">
 <div class="pHead"><div><h4>${system} system</h4><h2>${world.name}</h2></div></div>
 <div class="dpPlanets" role="group" aria-label="Planet">${key('Q')}${planets.map((made) => button(`world:${made.world}`, made.name, `aria-pressed="${made.on}"`, 'pSmall')).join('')}${key('E')}</div>
 <div class="dpLand"><slot name="land"></slot>${waiting && `<span class="dpWait">${waiting}</span>`}<small>${two(region + 1)} / ${names[region]!}</small></div>
 <p>${plainText(world.brief)}</p></article>
 <div class="dpSky"><div class="dpHard" role="group" aria-label="Difficulty">${step(-1, 'Easier')}
 <div aria-live="polite"><h4>Difficulty</h4><h3>${grade}</h3><div class="dpPips" aria-hidden="true">${difficulties.map((_grade, i) => `<i${i > hard ? '' : ' class="on"'}></i>`).join('')}</div></div>
 ${step(1, 'Harder')}<p>The way out arrives in ${wait} s</p></div></div>
 <article class="pPane pCard dpArea">${line('Region')}
 <div class="dpRows" role="group" aria-label="Region">${names.map((name, i) => row(`region:${i}`, i === region, two(i + 1), name)).join('')}</div>
 ${line('Activity')}
 <div class="dpRows" role="group" aria-label="Activity">${row('held:0', !held, '', zone[0], 'Open zone', '800 m')}${row('held:1', held, '', objective[0], 'Objective', '200 m')}
 <div class="dpRow"><span><strong>${dungeon}</strong><small>Dungeon</small></span><i>Not made yet</i></div></div></article>`;
}

export interface BriefSaid {
  terrain: Terrain;
  held: boolean;
  hard: number;
  storm: string;
  /** What there is to do, and whether each is done. */
  todo: readonly { words: string; done: boolean }[];
  seed: number;
  /** A mission is on, and this is its map. */
  going: boolean;
  /** What to say in place of the map, where there is none. */
  waiting: string;
}
export function briefView({ terrain, held, hard, storm, todo, seed, going, waiting }: BriefSaid): string {
  const [name, words] = orders[terrain][held ? 'objective' : 'zone'],
    [grade, wait] = difficulties[hard]!;
  const marks = held
    ? [
        ['M', 'Machine, where you arrive'],
        ['G', 'Gate'],
        ['+', 'Medpatches'],
        ['X', 'Way out'],
      ]
    : [
        ['L', 'Where you arrive'],
        ['1 2 3', 'Jobs'],
        ['+', 'Medpatches'],
        ['X', 'Way out'],
        ['Red', 'Nest'],
        ['Hatched', 'Too steep to walk'],
      ];
  const facts = [
    ['Size', held ? 'A walled place, 200 m' : 'Open ground, 800 m'],
    ['Difficulty', grade],
    ['Way out', `${wait} s to arrive`],
    ['Storm', storm],
  ];
  return `<div class="dpHolo"><canvas id="holo" width="1440" height="1440"${held || going ? ' data-fixed role="img" aria-label="Map of the mission"' : ' tabindex="0" role="application" aria-label="Map of the mission. The arrow keys move where you arrive."'}></canvas>${waiting && `<p role="status">${waiting}</p>`}</div>
 <article class="pPane dpOrders"><h4>${held ? 'Objective' : 'Open zone'}</h4><h2>${name}</h2><p>${words}.</p>
 <div class="pLine"><h4>What you do in this prototype</h4><i></i>${going ? '' : button('another', `Another / ${seed}`, 'aria-label="Another mission on this land"', 'pSmall')}</div>
 <ol>${todo.map((job, i) => `<li${job.done ? ' class="done"' : ''}><i>${i + 1}</i><span>${job.words}</span></li>`).join('')}</ol>
 <dl class="dpFacts">${facts.map(([term, fact]) => `<dt>${term}</dt><dd>${fact}</dd>`).join('')}</dl>
 <div class="dpKey">${marks.map(([mark, what]) => `<span><b>${mark}</b> ${what}</span>`).join('')}</div></article>`;
}

/** The four pads, and the commander's own orbital support, which is no soldier's. The canvases are drawn once they are
 * on the page: a soldier's by `data-star`, a call's by `data-call`. */
export function squadView({ pads, people, clock }: Squad, can: boolean): string {
  const set = clock !== undefined,
    kit = `<div class="dpKit"><span class="wide"><strong>${rifle.name}</strong>${firearmArt(rifle)}</span>
 <span>${fragArt} Frag grenade</span><span><i class="pLoot" aria-hidden="true">${lootIcon({ kind: 'medkit', tier: 0 })}</i> Medpatch</span></div>`,
    support = `<div class="pPane dpCalls" role="group" aria-label="Your orbital support"><h4>Your orbital support</h4>
 ${calls.map((name, i) => `<span>${i ? `<canvas data-call="${i + 1}" width="16" height="16" aria-hidden="true"></canvas>` : firearmArt(guns['Gatling']!)} ${name}</span>`).join('')}</div>`;
  const pad = (held: number | undefined, i: number) => {
    const label = `Pad ${two(i + 1)}`;
    if (held === undefined)
      return button(
        `fill:${i}`,
        `${symbol(10)}Add soldier<small>${label} / empty</small>`,
        set ? 'disabled' : '',
        'pEmpty dpEmpty',
      );
    const { call, rank, faction, name } = people[held]!,
      turn = (by: -1 | 1, side: string) =>
        set
          ? ''
          : button(
              `turn:${i}:${by}`,
              `<span class="dpLoud">${by < 0 ? 'Previous' : 'Next'} soldier</span>`,
              `data-turn="${side}"`,
            );
    const state = i
      ? '<div class="dpReady">Ready</div>'
      : button('ready', set ? 'Ready' : 'Ready up', `aria-pressed="${set}"${can ? '' : ' disabled'}`, 'dpReady');
    return `<article class="pPane pCard sfProfile dpPad"${i ? ' data-ready' : ` data-you${set ? ' data-ready' : ''}`} aria-label="${label}">
 <div class="sfHero"><div class="pHead"><div><h4>${label} / ${i ? 'AI' : 'You'}</h4><h2 title="${plainText(name)}">${plainText(call)}</h2><small>${rank}, ${faction}</small></div>${i && !set ? button(`fill:${i}`, 'Remove', '', 'pSmall') : ''}</div></div>
 <div class="pDock"><span class="sfPennant" aria-hidden="true">${factionGlyph(faction)}</span><i class="dpBeam"></i><canvas class="sfBody" data-star="${held}" aria-label="${plainText(name)}"></canvas>${turn(-1, 'left')}${turn(1, 'right')}</div>
 ${kit}${state}</article>`;
  };
  return pads.map(pad).join('') + support;
}
