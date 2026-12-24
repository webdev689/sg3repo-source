// A Company's pages at the pads of the mission room and on its missions, for the rooms' tests.
import { isPlace, makeGround } from '#ground';
import type { Fit } from '../../shared/crew/muster.ts';
import type { Sortie } from '../../shared/crew/sortie.ts';
import { CompanyPage } from '../../shared/rooms/companyForTests.ts';
import { openCompanyDoor } from '../../shared/rooms/companyDoor.ts';
import { STEP_MS, SavesForTests, hosted, settled } from '../../shared/rooms/hostForTests.ts';
import type { Flight, MakeGround, Say, Soldier } from '../../shared/rooms/rally.ts';
import { ROOM_WASM } from '../../shared/rooms/roomWasmForTests.ts';
import { openMissionDoor } from './mission.ts';

export const HOLD: Flight = { at: 'juniper/sower-fen', kind: 'hold', level: 1, drop: null };
const made = new Map<string, ReturnType<MakeGround>>();
/** Every page and the room make a mission's ground themselves; here each is made once. */
const ground: MakeGround = (planned) => {
  const key = JSON.stringify(planned);
  if (!made.has(key)) made.set(key, makeGround(planned));
  return made.get(key)!;
};

export const soldier = (name: string, change: Partial<Soldier> = {}): Soldier => ({
  ...{ name, call: 'Lark', faction: 'Jovian', seed: 7, points: 3 },
  ...{ gun: { foundry: 'Jovian', variant: 2, sight: 0 }, field: null },
  ...change,
});
export const FILES = {
  ada: {
    ...{ version: 3, alias: 'Harrow', save: 'pad', starter: 'Jovian', pledge: 'Jovian', planet: 'Raum', tags: 6 },
    intro: { seed: 9, ordnance: { beam: 1, barrage: 1 } },
  },
  ben: { version: 3, alias: 'Quill', save: 'pad', starter: 'Dorset' },
  odd: { alias: 'x', starter: 'Jovian', pledge: 5, armory: 'none', haul: [], look: 7, intro: 'no' },
};

/** Ben plays the commander in their second slot, and the others their first. */
const slotIn = (account: string) => Number(account === 'ben');

/** What a page says as it comes, and the crew the accounts have for it: null for none. */
type Arrives = Partial<Say> & { readonly crew?: readonly Soldier[] | null };

/** The pads of a Company Ada leads, or those of `leader`, under the rooms' own host, on missions that end once
 *  `end.how` says how. `crews` is who can go, by account, each named after their commander and their place; `told` what
 *  the accounts are told of each crew. */
export function pads(leader = 'ada') {
  const saves = new SavesForTests();
  for (const [account, file] of Object.entries(FILES))
    void saves.keep({ account, slot: slotIn(account) }, JSON.stringify(file), true);
  let day = 20_000;
  const end: { how: boolean | null } = { how: null };
  const crews = new Map<string, readonly Fit[] | null>();
  const told: { account: string; slot: number; sortie: Sortie }[] = [];
  let asked = 0;
  const door = openMissionDoor({
    open: (...made) => {
      const opened = openCompanyDoor(ROOM_WASM, ...made);
      return opened && { ...opened, ended: () => end.how };
    },
    ...{ ground, isPlace, leader: () => leader, today: () => day, seed: () => 4242, now: () => 1e12 },
    fitFor: (account) => ((asked += 1), Promise.resolve(crews.get(account) ?? null)),
    flown: (account, slot, sortie) => void told.push({ account, slot, sortie }),
  });
  const signIn = (account: string) => Promise.resolve({ account, name: account, slot: slotIn(account) });
  const { host, clock, restarts } = hosted(signIn, door, saves);
  const pages: CompanyPage[] = [];
  const arrives = async (name: string, { crew = [soldier(`${name}'s own`)], ...change }: Arrives = {}) => {
    crews.set(name, crew && crew.map((one, nth) => ({ ...one, id: `${name}-${nth}` })));
    const page = new CompanyPage(host, ground, name);
    pages.push(page);
    for (let turn = 0; turn < 20 && !page.rally; turn++) {
      await settled();
      clock.advance(STEP_MS);
    }
    page.says({ squad: (crews.get(name) ?? []).slice(0, 4).map(({ id }) => id), ...change });
    await settled();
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
  return { ...{ arrives, pass, gone, restarts, end, crews, told }, asked: () => asked, tomorrow: () => (day += 1) };
}

/** Two of a Company on a mission together, both on its ground. */
export async function together() {
  const company = pads();
  const ada = await company.arrives('ada', { flight: HOLD }),
    ben = await company.arrives('ben');
  for (const page of [ada, ben]) page.says({ ready: true });
  company.pass(3.2);
  for (const page of [ada, ben]) page.lands();
  return { ...company, ada, ben };
}
