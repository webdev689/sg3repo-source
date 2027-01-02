// Commanders with two real days behind them are asked about their own life. What they say is in their record, keeps the
// laws on dialogue, does not change between two talks, and where the record is empty it claims nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { faults } from '../../../tools/talk/check.ts';
import says from '../../../tools/talk/says/self.json' with { type: 'json' };
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { pilot } from '../commandPopulation.ts';
import { choose } from './choose.ts';
import { followOf } from './follow.ts';
import library from './library/self.json' with { type: 'json' };
import { libraryOf } from './library.ts';
import type { Moves } from './moves.ts';
import { selfWith, TOPICS } from './self.ts';
import { fleet } from './selfForTests.ts';
import { type Life, selfOf } from './selfOf.ts';
import { commander, heardAs, momentAs } from './talkForTests.ts';
import type { HeardTurn, Offer, Read } from './types.ts';
import { voice } from './voice.ts';

const moves = new Map(Object.entries(library)) as unknown as Moves;
const parts = [followOf(moves), selfWith(moves), libraryOf(moves)];
const { records, now } = fleet();
const lives: readonly Life[] = records.map((record, index) =>
  selfOf({ pilot: pilot(index, record, now), record, crew: record.hold?.crew, contacts: [], now }),
);
const scene = { now, planets: [], fronts: [] };
const moveOf = new Map(Object.entries(says).flatMap(([move, lines]) => lines.map((line) => [line, move] as const)));
const plain = (text: string) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const sentences = (text: string) => text.split(/[.?!]+["']?(?:\s|$)/).filter((part) => part.trim());

/** A talk, line by line, each read as the move its line is written for. */
function talk(self: Life, lines: readonly string[], seed = 1): string[] {
  const past: HeardTurn[] = [];
  return lines.map((line) => {
    const heard = heardAs(line);
    const move = moveOf.get(line);
    const reads: Read[] = move ? [{ move, sure: 0.9 }] : [];
    const moment = momentAs(heard, reads, [...past], { self, scene, seed: seed + past.length });
    const { say, mark } = choose(
      parts.flatMap((part) => part(moment)),
      moment,
    );
    const text = voice(say, self);
    past.push({ by: 'you', text: line, at: now, heard, reads }, { by: 'me', text, at: now, mark, heard, reads: [] });
    return text;
  });
}
const offered = (self: Life, line: string, move: string): readonly Offer[] =>
  selfWith(moves)(momentAs(heardAs(line), [{ move, sure: 0.9 }], [], { self, scene }));
const some = (wanted: (life: Life) => unknown, many = 12) => {
  const found = lives.filter(wanted).slice(0, many);
  assert.ok(found.length, 'the two days have somebody like that');
  return found;
};
const holdsOne = (text: string, names: readonly string[]) => names.some((name) => text.includes(name));

test('there are more than fifty things to ask, and code answers from the record first', () => {
  assert.ok(Object.keys(library).length >= 50);
  for (const move of Object.keys(TOPICS)) {
    const entry = moves.get(move);
    assert.ok(entry, `${move} has replies for an empty record`);
    assert.equal(entry.by, move);
    assert.ok(entry.replies.length >= 8);
  }
});

test('everything said from a record keeps the laws on dialogue and passes the chat filter', () => {
  let many = 0;
  for (const self of lives.filter((_life, index) => index % 5 === 0))
    for (const [move, lines] of Object.entries(says)) {
      const line =
        move === 'self.soldier_named'
          ? `how is ${self.crew[0]?.name} doing`
          : move === 'self.opinion_of'
            ? `what do you think of ${self.peers?.[0]?.name}`
            : lines[0]!;
      for (const { say } of offered(self, line, move)) {
        many++;
        assert.deepEqual(faults(say), [], `${move}: ${say}`);
        assert.ok(sentences(say).length <= 3, `${move}: ${say}`);
        assert.doesNotMatch(say, /undefined|NaN|(?<!\w)\d|null|\{/, `${move}: ${say}`);
        assert.equal(refusalForLine(foldedLine(voice(say, self))), null, `${move}: ${say}`);
      }
    }
  assert.ok(many > 10_000, `${many} answers`);
});

test('the best soldier is one of theirs, the same one in every talk, and there is a reason', () => {
  for (const self of some(({ crew }) => crew.some(({ rescues }) => rescues))) {
    const names = self.crew.map(({ name }) => name);
    const named = new Set<string>();
    for (let seed = 0; seed < 12; seed++) {
      const [who, why] = talk(self, ['whos your best soldier', 'why'], seed * 31);
      named.add(names.find((name) => who!.includes(name)) ?? who!);
      assert.ok(why && !/^(?:No idea|You have me)/.test(why), why);
    }
    assert.equal(named.size, 1, [...named].join(' / '));
    assert.ok(names.includes([...named][0]!));
  }
});

test('asked who has the most kills, they count', () => {
  for (const self of some(({ crew }) => crew.some(({ kills }) => kills))) {
    const top = self.crew.toSorted((a, b) => (b.kills ?? 0) - (a.kills ?? 0))[0]!;
    const [who] = talk(self, ['which soldier of yours has the most kills']);
    const level = self.crew.filter(({ kills }) => kills === top.kills).map(({ name }) => name);
    assert.ok(holdsOne(who!, level), who);
  }
});

test('the dead have a name, a place and a day, and the cause is not made up', () => {
  for (const self of some(({ lost }) => lost.length)) {
    const names = self.lost.map(({ name }) => name);
    const [who, where, when, how, again] = talk(self, [
      'have you lost anyone',
      'where was that',
      'when was that',
      'what happened',
      'have you lost people',
    ]);
    assert.ok(holdsOne(who!, names), who);
    assert.ok(holdsOne(where!, self.lost.map(({ where: site }) => site!).filter(Boolean)), where);
    assert.match(when!, /ago|today|yesterday/i);
    assert.doesNotMatch(how!, /\b(?:shot|burned|husk|flicker|killed by)\b/i);
    assert.notEqual(again, who, 'the same question is not answered in the same words');
  }
});

test('who has lost nobody says so, and names nobody', () => {
  for (const self of some(({ lost, unread }) => !lost.length && !unread)) {
    const [answer] = talk(self, ['have any of your crew died']);
    assert.ok(
      !holdsOne(
        answer!,
        [...self.crew, ...(self.peers ?? [])].map(({ name }) => name),
      ),
      answer,
    );
  }
});

test('the last flight is the last flight, and who was there is who was there', () => {
  for (const self of some(({ flights }) => flights[0]?.with.length)) {
    const [flight] = self.flights;
    const [told, who] = talk(self, ['how did your last mission go', 'who was with you']);
    assert.ok(told!.includes(flight!.planet) || told!.includes(flight!.region!), told);
    assert.ok(holdsOne(who!, [...flight!.with, flight!.sent ?? '?']), who);
    assert.match(
      told!,
      flight!.won ? /won|got it done|went well|it worked|take that/i : /fail|lost|wrong|without|bad|finish/i,
    );
  }
});

test('a rival is the one in the record, and who has none names none', () => {
  for (const self of some(({ rivals }) => rivals.length)) {
    const [who] = talk(self, ["who don't you get along with"]);
    assert.ok(who!.includes(self.rivals[0]!.name), who);
  }
  const [none] = some(({ rivals, peers }) => !rivals.length && !peers?.some(({ regard }) => regard === 'sour'));
  const [who] = talk(none!, ["who don't you get along with"]);
  assert.ok(
    !holdsOne(
      who!,
      none!.peers!.map(({ name }) => name),
    ),
    who,
  );
});

test('a belief is the same on any day, with its own reason behind it', () => {
  for (const line of ['why do you fight', 'what would you do with a free day', 'do you believe in luck']) {
    const { replies } = moves.get(moveOf.get(line)!)!;
    for (const self of lives.slice(0, 20)) {
      const heard = new Set<string>();
      for (let seed = 0; seed < 20; seed++) {
        const [view, why] = talk(self, [line, 'why'], seed * 17);
        heard.add(view!);
        const reply = replies.find((one) => typeof one !== 'string' && plain(voice(one.say, self)) === plain(view!));
        assert.ok(typeof reply === 'object' && reply.why, view);
        assert.equal(plain(why!), plain(voice(reply.why, self)));
      }
      assert.ok(heard.size <= 3, `${heard.size} views of one thing`);
    }
  }
  const colors = new Set(lives.slice(0, 60).map((self) => talk(self, ['whats your favourite color'])[0]));
  assert.ok(colors.size >= 5, 'and it is not everybody the same');
  for (const self of lives.slice(0, 20))
    assert.equal(new Set([1, 50, 99].map((seed) => talk(self, ['whats your favourite color'], seed)[0])).size, 1);
});

test('asked five times in a talk, they do not say one thing twice', () => {
  const asked = Object.entries(says).filter(([move]) => moves.get(move)?.by === undefined);
  for (const [move, lines] of asked) {
    if (['self.favorite_color', 'self.hated_enemy'].includes(move)) continue;
    const answers = talk(lives[3]!, lines.slice(0, 5));
    assert.equal(new Set(answers).size, 5, `${move}: ${answers.join(' | ')}`);
  }
});

test('on an open channel nobody is named', () => {
  for (const life of some(({ lost, peers }) => lost.length && peers?.length, 8)) {
    const self = { ...life, open: true };
    const names = [...life.crew, ...life.lost, ...life.peers!].map(({ name }) => name);
    for (const [move, lines] of Object.entries(says))
      for (const { say } of TOPICS[move] ? offered(self, lines[0]!, move) : [])
        for (const name of names)
          assert.ok(!new RegExp(`(?<![\\w])${name}(?![\\w])`).test(say.replace(self.ship, '')), `${move}: ${say}`);
    assert.match(talk(self, ['how many missions have you flown'])[0]!, /\w/);
  }
});

test('without the vessel they do not say that nobody died', () => {
  const index = lives.findIndex(({ lost }) => lost.length);
  const record = records[index]!;
  const self = selfOf({ pilot: pilot(index, record, now), record, contacts: [], now });
  for (let seed = 0; seed < 10; seed++) {
    const [answer] = talk(self, ['have you lost anyone'], seed * 13);
    assert.doesNotMatch(answer!, /^(?:No\b|Not yet|Nobody, so far|I haven)/, answer);
  }
});

test('the bare contract is enough: a commander with no more than that answers too', () => {
  const self: Life = commander;
  assert.match(talk(self, ['whos your best soldier'])[0]!, /Tove|Brandt|Ilse/);
  assert.match(talk(self, ['have you lost anyone'])[0]!, /Oren/);
  const [who, why] = talk(self, ["who don't you get along with", 'why']);
  assert.match(who!, /Castell/);
  assert.match(why!, /left me at the ring|talked it through/);
});

test('a question about something else is left to the others', () => {
  const moment = momentAs(heardAs('my cat is ill'), [{ move: 'pets.ill', sure: 0.9 }], [], { self: lives[0]!, scene });
  assert.deepEqual(selfWith(moves)(moment), []);
});
