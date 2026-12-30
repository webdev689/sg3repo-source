import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { calls } from '../platform/lastShiftCalls.ts';
import { records } from '../platform/lastShiftRecords.ts';
import type { CourtArchive } from '../platform/courtPulse.ts';
import type { BlurbLine } from '../platform/messages.ts';
import { openPage } from './deskPageForTests.ts';
import { inbox, remembrance } from './relayReader.ts';

const heard = calls.cave.opened.map(([duration, speaker, text]) => ({
  ...{ speaker, text, duration },
  channel: 'recording' as const,
}));
const last = heard.at(-1)!;
const recording = {
  id: 'recording/cave',
  world: 'Tern',
  district: 'Basalt flues',
  site: 'Nine Bell Mine',
  room: 'Winch house',
  who: last.speaker,
  text: 'What an older story said here.',
  kind: 'recording' as const,
};
const roll = { ...recording, id: 'roll/cave', kind: 'roll' as const, who: 'Crew roll' };
const archive: CourtArchive = {
  ...{ fallen: [], finds: [roll, recording] },
  ...{ decorated: false, missingCrew: false, missingEvidence: false },
};

function open() {
  mock.timers.enable({ apis: ['setTimeout'] });
  const page = openPage();
  Object.assign(window, { setTimeout: globalThis.setTimeout });
  const said: (BlurbLine | null)[] = [];
  const reader = remembrance(document.body, archive, (line) => said.push(line));
  return {
    ...{ page, said, reader },
    click: (selector: string) => page.find(selector).click(),
    close: () => {
      reader.dispose();
      mock.timers.reset();
    },
  };
}

test('a recording plays whole, each voice in turn, and rests on the last word of the one who stayed', () => {
  const { page, said, click, close } = open();
  click('[data-shelf="1"]');
  assert.equal(page.find('article p').textContent, records.cave.names.join(', '));
  click('[data-shelf="2"]');
  assert.deepEqual([page.find('h3').textContent, page.find('article p').textContent], [last.speaker, last.text]);
  assert.deepEqual(said, [], 'nothing plays unasked');
  click('#rlPlay');
  for (const line of heard) {
    assert.deepEqual([said.at(-1), page.find('article p').textContent], [line, line.text]);
    mock.timers.tick(line.duration * 1000);
  }
  assert.deepEqual(said, [...heard, null]);
  assert.equal(page.find('article p').textContent, last.text);
  close();
});

test('the same button, another shelf, a lost record, a hidden page and leaving each silence a recording', () => {
  const { page, said, reader, click, close } = open();
  const ends: [string, () => void][] = [
    ['the same button', () => click('#rlPlay')],
    ['another shelf', () => click('[data-shelf="0"]')],
    ['a hidden page', () => Object.assign(document, { hidden: true }).dispatchEvent(new Event('visibilitychange'))],
    ['a lost record', () => reader.refresh({ ...archive, finds: [] })],
    ['leaving', () => reader.dispose()],
  ];
  for (const [how, end] of ends) {
    Object.assign(document, { hidden: false });
    reader.refresh(archive);
    click('[data-shelf="0"]');
    click('[data-shelf="2"]');
    said.length = 0;
    click('#rlPlay');
    end();
    mock.timers.tick(60_000);
    assert.deepEqual(said, [heard[0], null], how);
  }
  assert.ok(page.find('article'));
  close();
});

test('an unchanged record plays on as the archive is read again, and an older story has no page here', () => {
  const { page, said, reader, click, close } = open();
  click('[data-shelf="2"]');
  click('#rlPlay');
  reader.refresh({ ...archive, finds: [roll, { ...recording }] });
  assert.deepEqual(said, [heard[0]]);
  reader.refresh({ ...archive, finds: [{ ...recording, id: 'recording/9' }] });
  assert.match(page.find('[data-shelf="2"]').textContent, /0$/);
  close();
});

test('the memorials say they are being read until the crew is, and unavailable only once that failed', () => {
  const { page, reader, close } = open();
  const said = () => page.find('h3').textContent;
  reader.refresh({ ...archive, missingCrew: true, reading: true });
  assert.equal(said(), 'Loading records…');
  reader.refresh({ ...archive, missingCrew: true });
  assert.equal(said(), 'Records unavailable');
  reader.refresh(archive);
  assert.equal(said(), 'No names on this watch');
  close();
});

test('an empty mailbox says why when the accounts could not be read', () => {
  const page = openPage();
  const state = { chosen: '', filter: 'all' as const, failed: '' };
  const words = (failed: string) => {
    inbox(document.body, { messages: [], missing: false, read: () => true }, true, { ...state, failed });
    return [page.find('h3').textContent, page.find('p').textContent];
  };
  assert.equal(words('')[0], 'No messages');
  assert.deepEqual(words('The accounts <did> not answer.'), ['Mailbox unavailable', 'The accounts <did> not answer.']);
});
