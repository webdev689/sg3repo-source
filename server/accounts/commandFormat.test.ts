// Development diagnostic for this change. Emit only differences against the repository formatter.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { format, resolveConfig } from 'prettier';

const files = [
  'server/rooms/missionWords.ts',
  'shared/rooms/rally.ts',
  'server/rooms/missionRelief.ts',
  'server/rooms/missionPay.ts',
  'server/rooms/missionSeats.ts',
  'server/rooms/mission.ts',
  'client/src/platform/briefing.ts',
  'client/src/game/briefingCompany.ts',
  'client/src/page/briefingCompany.ts',
  'client/src/page/briefingSquad.ts',
  'client/src/page/briefingScreen.ts',
  'server/rooms/missionForTests.ts',
  'server/rooms/missionRelief.test.ts',
  'client/src/page/briefingSquad.test.ts',
  'client/src/net/accounts.ts',
  'client/src/net/accounts.test.ts',
  'client/src/net/socialLink.ts',
  'client/src/platform/social.ts',
  'client/src/game/friendsDesk.ts',
  'client/src/net/readWatch.ts',
  'client/src/page/watchPanel.ts',
  'client/src/page/socialPanel.ts',
  'client/src/page/menuForms.ts',
  'client/src/game/friendsDesk.test.ts',
  'client/src/net/socialLink.test.ts',
  'client/src/page/watchPanel.test.ts',
  'shared/commanders.ts',
  'server/accounts/commandPopulation.ts',
  'server/accounts/database.ts',
  'server/accounts/earnings.ts',
  'server/accounts/commandRecords.ts',
  'server/accounts/commandWatch.ts',
  'server/accounts/social.ts',
  'server/accounts/worker.ts',
  'server/rooms/roomObject.ts',
  'server/accounts/housekeeping.ts',
  'server/accounts/commandVoice.ts',
];

test('commander source formatting diagnostics', async () => {
  const config = await resolveConfig(files[0]!);
  for (const filepath of files) {
    const before = readFileSync(filepath, 'utf8');
    const after = await format(before, { ...config, filepath });
    if (before === after) continue;
    const old = before.split('\n');
    const rows = after.split('\n');
    const edits = rows.map((row) => (old.includes(row) ? old.indexOf(row) : row));
    for (let start = 0; start < edits.length; start += 15) {
      console.log('SGFORMAT' + JSON.stringify([filepath, start, edits.slice(start, start + 15)]) + 'SGEND');
    }
  }
});
