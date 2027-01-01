// Two of the game's own pages (`client/src/net/squadLink.ts`) on the room of a Company's mission
// (`server/rooms/mission.ts`), for the tests: both are real, joined by nothing but the bytes that cross between them.
import { type Dial, Unreached } from '../../client/src/net/channels.ts';
import type { Play } from '../../client/src/game/deployment.ts';
import { groundFor, makeGround, survey } from '../../client/src/mission/operations/missionAt.ts';
import { SquadLink } from '../../client/src/net/squadLink.ts';
import { companyFrom, type SharedMission } from '../../client/src/rules/company.ts';
import type { MissionInput } from '../../client/src/rules/input.ts';
import { type MissionRoom, openMissionDoor } from '../../server/rooms/mission.ts';
import { MissionOrders } from '../../server/rooms/missionOrders.ts';
import { openCompanyDoor } from '../../shared/rooms/companyDoor.ts';
import { STEP_MS, SavesForTests, hosted, settled } from '../../shared/rooms/hostForTests.ts';
import { helloBytes } from '../../shared/rooms/pageForTests.ts';
import type { Flight, FlownGround } from '../../shared/rooms/rally.ts';
import type { Socket } from '../../shared/rooms/roomHost.ts';
import { warWith } from '../../shared/war/warForTests.ts';
import { MISSION_WASM, ROOM_WASM } from '../../shared/rooms/roomWasmForTests.ts';

/** What one who sets nothing for the mission says. */
export const none = { flight: null, locked: false, squad: [], mark: null } as const;
export const flight: Flight = { at: 'juniper/sower-fen', kind: 'hold', level: 1, drop: null };
/** The mission's ground as a page makes it for itself; `makeGround`, which a room calls, gives only the bytes of it. */
export const land = groundFor(survey({ ...flight, day: 20_000, won: 0, cause: null }), flight.drop);

export interface Page {
  readonly link: SquadLink;
  readonly rules: SharedMission;
  /** The network between the page and the room: cut, nothing crosses it. */
  readonly net: { cut: boolean; joins: number; drop(): void };
  input: MissionInput;
  /** What takes the page's input, once it is the game's own play and not the link by itself. */
  play?: Pick<Play, 'tick'>;
}

/** The Lattice comes for where they go, which anyone may meet. */
const WAR = warWith({ region: flight.at, attacker: 'Lattice', defender: 'Jovian' });

/** Ada, who leads, and Ben at their Company's pads, or Ada at her own. */
export async function pads(
  alone = false,
  order: Flight = flight,
  campaign?: { day: number; tags: Readonly<Record<string, string>>; pay: MissionRoom['pay'] },
) {
  const saves = new SavesForTests(),
    paid: string[] = [];
  for (const [account, alias] of Object.entries({ ada: 'Harrow', ben: 'Quill', cy: 'Dunn', di: 'Oakes' }))
    saves.files.set(
      account,
      JSON.stringify({
        ...{ slot: 0, crew: null },
        tag: campaign?.tags[account],
        file: JSON.stringify({ version: 3, alias, save: 'pad', starter: 'Jovian' }),
      }),
    );
  const front = campaign ? warWith({ region: order.at, attacker: 'Lattice', defender: 'Jovian' }) : WAR;
  const orders = new MissionOrders(() => Promise.resolve(front));
  await orders.refresh();
  const door = openMissionDoor({
    orders,
    count: () => Promise.resolve({ moved: 0, bar: 0 }),
    open: openCompanyDoor.bind(null, ROOM_WASM),
    ...{
      ground: order === flight ? () => land : makeGround,
      leader: () => 'ada',
      today: () => campaign?.day ?? 20_000,
      seed: () => 4242,
    },
    pay: campaign?.pay ?? (({ account }) => Promise.resolve(paid.push(account) > 0)),
    ...{ load: (whose) => saves.load(whose), after: (millis, fire) => clock.after(millis, fire) },
  });
  const { host, clock } = hosted((account) => Promise.resolve({ account, name: account, slot: 0 }), door, saves);
  const pages: Page[] = [];
  const page = (name: string): Page => {
    const net = { cut: false, joins: 0, drop: () => undefined as void };
    const dial: Dial = (heard) => {
      if (net.cut) return Promise.reject(new Unreached('rejoining'));
      net.joins += 1;
      const socket: Socket = {
        send: (bytes) => {
          if (!net.cut) heard.message(bytes.slice());
        },
        close: (code, reason) => heard.closed(code, reason),
      };
      net.drop = () => {
        host.closed(socket);
        heard.closed(1006, '');
      };
      host.open(socket, `address of ${name}`);
      host.message(socket, helloBytes(name));
      return Promise.resolve({
        send: (bytes: Uint8Array) => {
          if (!net.cut) host.message(socket, bytes);
        },
        close: () => host.closed(socket),
      });
    };
    const one = {
      link: new SquadLink(dial, clock, () => ({ assist: false, story: false, steady: false })),
      rules: companyFrom(MISSION_WASM),
      net,
      input: {},
    };
    pages.push(one);
    return one;
  };
  /** Lets `seconds` pass with every page drawn. */
  const pass = async (seconds: number) => {
    for (let tick = 0; tick < seconds * 60; tick++) {
      for (const { link, input, play } of pages) {
        link.frame();
        (play ?? link).tick(input);
      }
      clock.advance(STEP_MS);
      if (tick % 10 === 0) await settled();
    }
  };
  const [ada, ben] = [page('ada'), page('ben')];
  if (alone) pages.pop();
  const musters = ({ link }: Page, ready: boolean) => {
    const leads = link === ada.link;
    link.musters('pads', { ready, squad: ['s1-1'], flight: leads ? order : null, locked: leads, mark: null });
  };
  for (const each of pages) musters(each, false);
  await pass(0.5);
  return { ada, ben, pass, musters, paid, page };
}

/** Both on their way down to the mission, which begins as the last of them lands. */
export async function bound() {
  const both = await pads(),
    { ada, ben, pass, musters } = both;
  for (const each of [ada, ben]) musters(each, true);
  await pass(3.3);
  for (const { link } of [ada, ben]) link.bound(link.rally!.start!);
  await pass(0.5);
  return both;
}

/** Both on the mission, a second in. */
export async function together(theirs: FlownGround = land) {
  const both = await bound(),
    { ada, ben, pass } = both;
  ada.link.lands(ada.rules, land);
  ben.link.lands(ben.rules, theirs);
  await pass(1);
  return both;
}

/** How far Ben is from where each of the two has him, in meters. */
export function apart(ada: Page, ben: Page) {
  const [seen, own] = [ada.rules.state()!.squad!.mates.find(({ slot }) => slot === 1)!.p, ben.rules.state()!.p];
  return Math.hypot(seen.x - own.x, seen.z - own.z);
}
