// The pads of a Company under the rooms' own host, for the tests of its room: its files, its crews and the war are the
// tests' own, and its pages play the mission through the real rules.

import { setTimeout as delay } from 'node:timers/promises';
import { makeGround } from '#ground';
import type { crewOf } from '../../shared/crew/crewForTests.ts';
import { now } from '../../shared/crew/crewForTests.ts';
import { CompanyPage } from '../../shared/rooms/companyForTests.ts';
import { openCompanyDoor } from '../../shared/rooms/companyDoor.ts';
import { STEP_MS, SavesForTests, hosted, settled } from '../../shared/rooms/hostForTests.ts';
import type { SignIn } from '../../shared/rooms/roomHost.ts';
import type { Flight, MakeGround, Say } from '../../shared/rooms/rally.ts';
import { ROOM_WASM } from '../../shared/rooms/roomWasmForTests.ts';
import { HOUR_NOW, warWith } from '../../shared/war/warForTests.ts';
import type { War } from '../../shared/war/war.ts';
import type { Fought } from '../accounts/ballots.ts';
import { type MissionRoom, openMissionDoor } from './mission.ts';
import type { Paid, Result } from './missionPay.ts';
import type { Arrived } from './missionWords.ts';

export const HOLD: Flight = { at: 'juniper/sower-fen', kind: 'hold', level: 1, drop: null };
/** Where no ground can be made. */
export const BARREN = 'tern/cold-harbor';
const made = new Map<string, ReturnType<MakeGround>>();
/** Every page and the room make a mission's ground themselves; here each is made once. */
const ground: MakeGround = (planned) => {
  if (planned.at === BARREN) return null;
  const key = JSON.stringify(planned);
  if (!made.has(key)) made.set(key, makeGround(planned));
  return made.get(key)!;
};

export const FILES = {
  ada: { version: 3, alias: 'Harrow', save: 'pad', starter: 'Jovian', pledge: 'Jovian', planet: 'Raum' },
  ben: { version: 3, alias: 'Quill', save: 'pad', starter: 'Dorset' },
  odd: { alias: 'x', starter: 'Jovian', pledge: 5, armory: 'none', haul: [], look: 7, intro: 'no' },
};

/** The Lattice comes for where every mission here is, which anyone may meet. */
export const WAR = warWith({ region: HOLD.at, attacker: 'Lattice', defender: 'Jovian' });
export const CAUSE = { front: HOUR_NOW, sides: null, field: { region: 'contested', ours: 'Jovian' } } as const;

/** The pads of a Company Ada leads, under the rooms' own host, or of Ada alone: a mission comes out as `over` says once
 *  that is set, with its work done or not. */
export function pads(
  crews: Partial<Record<keyof typeof FILES, ReturnType<typeof crewOf>>> = {},
  files: object = {},
  count?: MissionRoom['count'],
  orders?: MissionRoom['orders'],
  relief?: Arrived['relief'],
  reinforce?: MissionRoom['reinforce'],
  reservations: Pick<MissionRoom, 'reserve' | 'release' | 'seated'> = {},
  bindings?: Pick<MissionRoom, 'load' | 'pay'> & { signIn: SignIn },
) {
  const saves = new SavesForTests();
  if (bindings) saves.load = bindings.load;
  /** The accounts have every crew as it is now. */
  const kept = () => {
    for (const [account, file] of Object.entries({ ...FILES, ...files })) {
      const [crew = null] = crews[account as keyof typeof FILES]?.kept.values() ?? [];
      const slot = Number(account.split('#')[1] ?? 0);
      const arrived = { slot, file: JSON.stringify(file), crew, ...(relief && { relief }) } satisfies Arrived;
      saves.files.set(account, JSON.stringify(arrived));
    }
  };
  kept();
  let day = 20_000,
    war: War | null = WAR,
    leader: string | null = 'ada';
  const time = { now };
  const over: {
    how: boolean | null;
    done: boolean;
    heldPosts?: number;
    status?: Result['team'][number]['status'][];
    /** What became of the mind that went down on each pad, where the rules are not asked. */
    minds?: readonly (string | undefined)[];
  } = { how: null, done: false };
  const paid: (Paid & { readonly account: string })[] = [],
    counted: Fought[] = [];
  /** Whether they answer, and how many more times they do not where a mission is to be counted for the war. */
  const accounts = { down: false, deaf: 0 };
  const door = openMissionDoor({
    ...reservations,
    ...(reinforce && { reinforce }),
    open: (...made) => {
      const real = openCompanyDoor(ROOM_WASM, ...made);
      const result = () => {
        const all = JSON.parse(real!.result()) as Result;
        const team = all.team.map((person, i) => {
          const mind = over.minds ? over.minds[i] : person.mind;
          return { ...person, status: over.status?.[i] ?? person.status, ...(mind !== undefined && { mind }) };
        });
        return JSON.stringify(
          over.done ? { ...all, team, primary: true, won: over.how, heldPosts: over.heldPosts ?? all.heldPosts } : all,
        );
      };
      return real && { ...real, ended: () => over.how, result };
    },
    ...{ ground, leader: () => leader, today: () => day, seed: () => 4242, now: () => time.now },
    orders: orders ?? {
      get war() {
        return war;
      },
      check: () => 'ready',
      cancel: () => undefined,
    },
    pay: (whose, owed) => {
      paid.push({ account: whose.account, ...owed });
      return bindings ? bindings.pay(whose, owed) : Promise.resolve(true);
    },
    count: (fought) => {
      if (accounts.deaf-- > 0) return Promise.reject(new Error('the accounts are starting over'));
      counted.push(fought);
      return count?.(fought) ?? Promise.resolve({ moved: -0.12, bar: 0.38 });
    },
    load: (whose) => (accounts.down ? Promise.reject(new Error('no answer')) : saves.load(whose)),
    after: (millis, fire) => clock.after(millis, fire),
  });
  /** A page's name is its account, and past the account's first commander its slot after a `#`. */
  const signIn = (ticket: string) => {
    const [account = '', slot = '0'] = ticket.split('#');
    return Promise.resolve({ account, name: account, slot: Number(slot) });
  };
  const { host, clock, restarts } = hosted(bindings?.signIn ?? signIn, door, saves);
  const pages: CompanyPage[] = [];
  const arrives = async (name: string, change: Partial<Say> = {}) => {
    const page = new CompanyPage(host, ground, name);
    pages.push(page);
    // Ticket redemption hashes off the event loop. Do not run the simulated
    // connection timeout while a real session waits for the crypto worker.
    const until = performance.now() + 2000;
    for (
      let turn = 0;
      !page.rally && page.closed === null && (bindings ? performance.now() < until : turn < 20);
      turn++
    ) {
      if (bindings) await delay(STEP_MS);
      else await settled();
      clock.advance(STEP_MS);
    }
    // Nothing a page says of its soldier is heeded where the accounts keep no crew: it is the file's own.
    page.says({ squad: ['s1-1'], ...change });
    return page;
  };
  let ticks = 0;
  /** Lets `seconds` pass, in which every page plays and says once a second that it is there. */
  const pass = (seconds: number, input: (page: CompanyPage) => object = () => ({})) => {
    for (let tick = 0; tick < seconds * 60; tick++) {
      if (++ticks % 60 === 0) for (const page of pages) page.says();
      for (const page of pages) page.tick(input(page));
      clock.advance(STEP_MS);
    }
  };
  const gone = (page: CompanyPage) => {
    page.leaves();
    pages.splice(pages.indexOf(page), 1);
  };
  /** What `account`'s missions ever paid, as their file has it when they next come. */
  const pays = (account: keyof typeof FILES, credits: number) =>
    saves.files.set(
      account,
      JSON.stringify({ slot: 0, crew: null, file: JSON.stringify({ ...FILES[account], haul: { bank: { credits } } }) }),
    );
  return {
    ...{ arrives, pass, gone, restarts, over, paid, pays, counted, kept, accounts, door, clock, time },
    tomorrow: () => (day += 1),
    wages: (next: War | null) => (war = next),
    leads: (next: string | null) => (leader = next),
  };
}

/** Two of a Company on a mission together, both on its ground, by their own files or `files`. */
export async function together(files: object = {}) {
  const company = pads({}, files);
  const ada = await company.arrives('ada', { flight: HOLD }),
    ben = await company.arrives('ben');
  for (const page of [ada, ben]) page.says({ ready: true });
  company.pass(3.2);
  for (const page of [ada, ben]) page.lands();
  return { ...company, ada, ben };
}

/** The ids of a crew, in the order they came aboard. */
export const idsOf = ({ crew }: ReturnType<typeof crewOf>) => crew().soldiers.map(({ id }) => id);

/** The number of the mission a page is told of. */
export const started = (page: CompanyPage) => page.rally!.start?.number ?? null;

/** On the way to a mission or back to it, before the page has its ground. */
export const bound = (mission: number) => ({ down: { mission, ground: '', from: 0 } });

/** Deliberately hold back an accounts answer until a test releases it. */
export function answerLater<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((accept, fail) => {
    [resolve, reject] = [accept, fail];
  });
  return { promise, resolve, reject };
}
