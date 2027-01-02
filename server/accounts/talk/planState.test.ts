// What is agreed after some lines: the choice, who does what, in which order, what is shared out, when, and if.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import { missing } from './planForTests.ts';
import { planned } from './planState.ts';
import { momentAs, said } from './talkForTests.ts';

/** The plan after these lines of the player, with a word of the commander's own behind a ">". */
function after(text: string) {
  const lines = text.split(' // ');
  const last = lines.pop()!;
  const past = lines.map((line) => ({
    ...(line.startsWith('>') ? said('me', line.slice(1)) : said('you', line)),
    heard: hear(line.replace(/^>/, '')),
  }));
  return planned(momentAs(hear(last), [], past, { line: last })).plan;
}
function agreed(rows: readonly (readonly [lines: string, state: string])[]): void {
  for (const [lines, state] of rows) assert.deepEqual(missing(state, after(lines)), [], lines);
}

test('who does what, and who does it after a change', () =>
  agreed([
    ['i cover the left, you cover the right', 'me: right | you: left'],
    ['i cover the left, you cover the right // swap us', 'me: left | you: right'],
    ['you fix the relay and i shoot // actually you shoot, i fix the relay', 'me: shoot | you: fix the relay'],
    ['you bring kits // and grenades too please', 'me: kits'],
    ['you drive, i shoot // rest stays. dana watches the back', 'me: drive | you: shoot | Dana: back'],
    ['you hold the door // scrap that // you carry the cell', 'me: carry the cell'],
  ]));

test('who goes first and last', () =>
  agreed([
    ['Nils first, then me, then you, Farah last', 'who: Nils, you, me, Farah'],
    ['Nils first, then me, then you // Nils drops to the back', 'who: you, me, Nils'],
    ['me first, then you, Omar last // swap me and Omar', 'who: Omar, me, you'],
    ['you go in first // no wait, me first', 'who: you, me'],
  ]));

test('what is done first and last', () =>
  agreed([
    ['camp first, then the relay, then home', 'what: camp, relay, home'],
    ['camp first, then the relay // relay before the camp', 'what: relay, camp'],
    ['camp, then the relay, then the nest // skip the relay', 'what: camp, nest'],
  ]));

test('numbers shared out', () =>
  agreed([
    ['we got 6 kits. 2 for my gate, 2 for yours', 'share: of 6 & 2'],
    ['8 grenades between us, 3 for you and 5 for me', 'share: of 8 & me 3 & you 5'],
    ['5 kits. 2 for the gates, the rest for the core', 'share: of 5 & gates 2 & core 3'],
  ]));

test('a choice, and what they settle on', () =>
  agreed([
    ['do we run hard or normal tonight // normal', 'pick: normal'],
    ['hard or brutal? // >Brutal. It pays. // ok go with that', 'pick: brutal'],
    ['the mine or the convoy? // mine then // no, the other one', 'pick: convoy'],
  ]));

test('when, and what if', () =>
  agreed([
    ['we go tomorrow at 8', 'when: tomorrow & 8'],
    ['we go tomorrow at 8 // make it 9:30', 'when: tomorrow & 9:30'],
    ['you hold the door // if it breaks fall back to me', 'if: breaks > & fall back'],
    ['you hold the door // dont shoot until i say', 'rule: shoot until you say'],
    ['if its the mine i want Bram // it is the mine', 'pick: none | if: mine > & Bram'],
  ]));
