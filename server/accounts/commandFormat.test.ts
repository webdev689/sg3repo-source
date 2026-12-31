// Development diagnostic for this change. Emit only differences against the repository formatter.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
  'client/src/game/pilotTraffic.ts',
  'client/src/game/game.ts',
  'client/src/game/courtUse.ts',
  'client/src/game/orbitShips.ts',
  'client/src/game/courtGuide.ts',
  'client/src/game/pilotWalk.ts',
  'client/src/game/pilotCourt.ts',
  'client/src/game/homecoming.ts',
  'client/src/game/pilotDeck.ts',
  'client/src/game/deckCompany.ts',
  'client/src/game/pilotTraffic.test.ts',
  'client/src/game/courtGuide.test.ts',
  'server/accounts/commandWatch.test.ts',
  'server/rooms/missionGuests.ts',
  'client/src/rules/squad.ts',
  'client/src/net/squadLink.ts',
  'client/src/mission/scene/squadHud.ts',
  'client/src/game/sharedPlay.ts',
  'client/src/game/transmatPads.ts',
  'client/src/game/companyCall.ts',
  'client/src/game/expedition.ts',
  'shared/rooms/companyForTests.ts',
  'client/src/game/expedition.test.ts',
  'client/src/mission/scene/squadHud.test.ts',
  'server/accounts/commandRadio.ts',
  'shared/chat.ts',
  'client/src/game/chatDesk.ts',
  'server/accounts/chat.ts',
  'server/accounts/commandRadio.test.ts',
  'server/accounts/commandPopulation.test.ts',
  'client/src/platform/chat.ts',
  'client/src/page/chatBook.ts',
  'server/rooms/missionReservations.ts',
  'client/src/platform/outcome.ts',
  'client/src/game/missionResult.ts',
  'client/src/page/menuOutcome.ts',
  'client/src/game/missionResult.test.ts',
  'client/src/page/menuOutcome.test.ts',
  'server/accounts/commandFlights.ts',
  'server/rooms/commanderJourney.test.ts',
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

// During the development pass, also show the type and lint readings if style fails first.
test('commanders compile against the current game and pass the project lint rules', () => {
  const { status: types } = spawnSync('npm', ['run', '-s', 'check:types'], { stdio: 'inherit' });
  const { status: lint } = spawnSync('node', ['node_modules/eslint/bin/eslint.js', ...files], { stdio: 'inherit' });
  assert.equal(types, 0);
  assert.equal(lint, 0);
});
