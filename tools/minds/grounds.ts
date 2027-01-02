// Saves practice missions for the school of minds, each as a room opens it: its ground, its orders and who goes down.
// Beside one player go three of the game's own commanders, with the guns, the packs and the drills they have after two
// days of a war that is fought on this machine alone.
//   node tools/minds/grounds.ts <folder> <levels, such as 0,1,2> <region…>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeGround } from '../../client/src/mission/operations/missionAt.ts';
import { issue } from '../../server/accounts/commandLaunch.ts';
import { orders } from '../../server/accounts/commandOrders.ts';
import { pilot, population } from '../../server/accounts/commandPopulation.ts';
import { HOUR } from '../../server/accounts/limits.ts';
import { sqliteForTests } from '../../server/accounts/sqliteForTests.ts';
import { rosterOf } from '../../server/rooms/missionSeats.ts';
import { arrivedOf, goersOf } from '../../server/rooms/missionWords.ts';
import type { Foundry } from '../../shared/armory.ts';
import { type MissionKind, SILENT } from '../../shared/rooms/rally.ts';
import { causeOf } from '../../shared/war/cause.ts';
import { FIRST_HOLDERS, PLACES } from '../../shared/war/galaxy.ts';
import { HOUR_NOW, warWith } from '../../shared/war/warForTests.ts';

const KINDS: readonly MissionKind[] = ['hold', 'open', 'expedition', 'conquest'];
const DAY = 20_000;

const [folder, said, ...regions] = process.argv.slice(2);
const levels = said?.split(',').map(Number) ?? [];
if (!folder || !regions.length || levels.some((level) => !Number.isInteger(level) || level < 0 || level > 4)) {
  console.error('node tools/minds/grounds.ts <folder> <levels, such as 0,1,2> <region…>');
  process.exit(1);
}
mkdirSync(folder, { recursive: true });

const database = sqliteForTests();
let now = HOUR_NOW * HOUR;
for (let hour = 0; hour < 48; hour++) await population(database, (now += HOUR));
const all = (await population(database, now)).map((record, index) => pilot(index, record, now));

/** Three who are on duty and fit to go, and on the player's side where the sides matter. */
async function crew(turn: number, side: Foundry | undefined) {
  const free = all.filter(({ online, pledge }) => online && (!side || pledge === side));
  const names = Array.from({ length: 9 }, (_unused, n) => free[(turn * 37 + n * 101) % free.length]!.id);
  const issued = [];
  for (const id of new Set(names)) if (issued.length < 3) issued.push(...(await issue(database, [id], now)));
  return issued.map(({ index, record, issued, supplies }) => {
    const person = pilot(index, record, now);
    return { ...person, issued, supplies, tactics: orders(person) };
  });
}

for (const region of regions) {
  const first = FIRST_HOLDERS.get(region) ?? 'Jovian';
  const holder = first === 'Lattice' ? 'Jovian' : first;
  for (const [nth, kind] of KINDS.entries()) {
    const attacker = kind !== 'conquest' ? 'Lattice' : holder === 'Dorset' ? 'Crimson' : 'Dorset';
    const war = warWith({ region, attacker, defender: holder });
    const cause = causeOf(war, region, kind, [holder]);
    // Only where factions fight does it matter whose side somebody is on.
    const side = kind === 'conquest' ? holder : undefined;
    for (const level of levels) {
      // A mission is the same whatever else is saved with it.
      const turn = (PLACES.get(region) ?? 0) * 20 + nth * 5 + level;
      const name = `${kind}-${level}-${region.replace('/', '_')}`;
      const ground =
        typeof cause === 'string'
          ? null
          : makeGround({ at: region, kind, level, drop: null, day: DAY, won: turn, cause });
      if (!ground) {
        console.error(`${name}: nobody can land there`);
        continue;
      }
      const file = { version: 3, alias: 'Harrow', save: 'pad', starter: holder, pledge: holder };
      const relief = await crew(turn, side);
      const player = arrivedOf(JSON.stringify({ slot: 0, file: JSON.stringify(file), crew: null, relief }), now);
      const leader = { ...player, account: 'player', options: 0, say: SILENT, goers: goersOf(player, []) };
      const { manifest, team } = rosterOf([leader], war, turn, level, side, true);
      if (team.length !== 4) throw new Error(`${name}: ${team.length} go down, not four`);
      writeFileSync(join(folder, `${name}.land`), ground.land);
      writeFileSync(join(folder, `${name}.orders`), ground.orders);
      writeFileSync(join(folder, `${name}.json`), manifest);
      console.log(`${name}: ${relief.map(({ name, role, trait }) => `${name}, ${trait} ${role}`).join('; ')}`);
    }
  }
}
