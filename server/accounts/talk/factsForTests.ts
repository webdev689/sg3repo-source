// A war with four fights, some news and a mission about to start, and the facts asked a talk in it, for their tests.
import assert from 'node:assert/strict';
import type { Front, War } from '../../../shared/war/war.ts';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { faults } from '../../../tools/talk/check.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { facts } from './facts.ts';
import { sceneOf } from './sceneOf.ts';
import { heardAs, listener, momentAs, said } from './talkForTests.ts';
import type { HeardTurn, Listener, Offer, Read } from './types.ts';

export const NOW_HERE = HOUR_NOW * 3_600_000;
const fronts: readonly (Pick<Front, 'region' | 'attacker' | 'defender'> & Partial<Front>)[] = [
  { region: 'tern/south-cut', attacker: 'Crimson', defender: 'Saturnian', bar: 0.62, ends: HOUR_NOW + 11 },
  { region: 'castor/signal-hill', attacker: 'Lattice', defender: 'Dorset', bar: 0.91, ends: HOUR_NOW + 30 },
  { region: 'nacre/breakwater', attacker: null, defender: 'Lattice', bar: 0.4, ends: null },
  { region: 'rusk/black-acre', attacker: 'Dorset', defender: 'Jovian', bar: 0.44 },
];
export const war: War = {
  ...warWith(...fronts),
  news: [
    { at: HOUR_NOW - 3, what: 'took', place: 'orra/dusk-shelf', by: 'Lattice', from: 'Crimson' },
    { at: HOUR_NOW - 9, what: 'held', place: 'tern/cold-harbor', by: 'Crimson', from: 'Dorset' },
    { at: HOUR_NOW - 120, what: 'arrived', place: 'ember', by: 'Lattice', from: null },
  ],
};
export const warScene = sceneOf(war, undefined, NOW_HERE);

interface Setting {
  readonly reads?: readonly Read[];
  readonly listener?: Listener;
  readonly war?: War;
}

/** What the facts offer to the last of these lines, each answered by them in turn. */
export function offersTo(lines: readonly string[], setting: Setting = {}): readonly Offer[] {
  const scene = setting.war ? sceneOf(setting.war, undefined, NOW_HERE) : warScene;
  const past: HeardTurn[] = [];
  let offers: readonly Offer[] = [];
  for (const [index, line] of lines.entries()) {
    const reads = index === lines.length - 1 ? [...(setting.reads ?? [])] : [];
    offers = facts(momentAs(heardAs(line), reads, past, { scene, listener: setting.listener ?? listener }));
    past.push(said('you', line));
    if (offers[0]) past.push(said('me', offers[0].say, offers[0].mark));
  }
  return offers;
}

/** Each line, a follow-up after " // ", is answered under its move, in the voice and past the chat's filter. */
export function answers(rows: readonly (readonly [line: string, move: string, says?: RegExp])[]): void {
  for (const [line, move, says] of rows) {
    const offers = offersTo(line.split(' // '));
    assert.equal(offers[0]?.mark?.move, `facts.${move}`, line);
    for (const { say } of offers) {
      assert.deepEqual(faults(say), [], `${line}: ${say}`);
      assert.equal(refusalForLine(foldedLine(say)), null, say);
      if (says) assert.match(say, says, line);
    }
  }
}
