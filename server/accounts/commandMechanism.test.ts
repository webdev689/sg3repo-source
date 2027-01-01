import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLine } from '../../shared/chat.ts';
import { converse, exchange, initiate, notebook, validNotebook } from './commandOpen.ts';
import {
  assess,
  discuss,
  mechanism,
  mechanismLine,
  mechanismPrompt,
  proof,
  validMechanism,
  type Mechanism,
  type Pin,
  type Row,
  type Answer,
} from './commandMechanism.ts';
import { remedy } from './commandMechanismGraph.ts';

const say = (book: Mechanism, line: string, day = 8) => {
  const response = discuss(book, 227, day, line);
  assert.ok(response, line);
  assert.equal(cleanLine(response), response);
  assert.ok(validMechanism(book));
  return response;
};
function notes(...lines: string[]) {
  const book = mechanism();
  lines.forEach((line) => say(book, line));
  return book;
}
const sequence = [
  'The shuttle needs the relay.',
  'The relay needs the generator or the battery.',
  'The generator is online.',
  'The battery is offline.',
];

test('counterfactuals and follow-up questions survive save and restore without changing a report', () => {
  const book = notes(...sequence);
  const reports = structuredClone(book.rows);
  assert.match(say(book, 'Would the shuttle still work if the generator failed?'), /shuttle would be offline/);
  assert.match(say(book, 'Why?'), /relay would lack the generator and the battery/);
  assert.match(say(book, 'Would the shuttle work if the generator fails and the battery is online?'), /could run/);
  const restored = JSON.parse(JSON.stringify(book)) as Mechanism;
  assert.ok(validMechanism(restored));
  assert.match(say(restored, 'Why?'), /battery would supply the relay/);
  assert.deepEqual(proof(restored, 'shuttle', restored.pins).assumptions, [['battery', true]]);
  assert.match(say(restored, 'Is the shuttle online?'), /could run/);
  assert.equal(restored.pins, undefined);
  assert.match(say(restored, 'Why?'), /generator would supply the relay/);
  assert.match(say(restored, 'Who told you?'), /day 8/);
  assert.deepEqual(restored.rows, reports);
  assert.deepEqual(assess(book), assess(restored));
});

test('one of two supplies plus an independent second requirement, with all partial observations and overrides', () => {
  const book = notes('A shuttle needs fuel and a relay.', 'A relay needs a cell or a cable.');
  const values = [true, false, undefined];
  for (const cell of values)
    for (const cable of values)
      for (const fuel of values) {
        const pins: Pin[] = [];
        if (cell !== undefined) pins.push(['cell', cell]);
        if (cable !== undefined) pins.push(['cable', cable]);
        if (fuel !== undefined) pins.push(['fuel', fuel]);
        const expected =
          fuel === false || (cell === false && cable === false) ? 'no' : fuel && (cell || cable) ? 'yes' : 'unknown';
        const state = assess(book, pins);
        assert.equal(state.get('shuttle'), expected);
        assert.equal(assess(book, [...pins, ['relay', false]]).get('shuttle'), 'no');
      }
  assert.equal(
    assess(book, [
      ['relay', true],
      ['relay', false],
    ]).get('relay'),
    'conflict',
  );
  assert.equal(
    assess(book, [
      ['shuttle', true],
      ['fuel', false],
    ]).get('fuel'),
    'no',
  );
  assert.equal(assess(book, [['shuttle', true]]).get('relay'), 'unknown');
  assert.equal(assess(book, [['shuttle', true]]).get('fuel'), 'unknown');
});

test('a failed route is explained with an actual pair of independent repairs', () => {
  const book = notes(
    'The shuttle needs the relay.',
    'The relay needs fuel and power.',
    'Fuel is down.',
    'Power is down.',
  );
  assert.equal(assess(book).get('shuttle'), 'no');
  assert.deepEqual(remedy(book, 'shuttle', true), [
    ['fuel', true],
    ['power', true],
  ]);
  const answer = say(book, 'How can we prevent a shuttle failure?');
  assert.match(answer, /fuel on/);
  assert.match(answer, /power on/);
  assert.equal(assess(book).get('shuttle'), 'no');
  assert.match(say(book, 'Actually, the relay needs fuel or power.'), /updated/);
  assert.equal(remedy(book, 'shuttle', true)?.length, 1);
  assert.equal(book.rows.filter(([node, kind]) => node === 'relay' && kind === 'need').length, 1);
  assert.match(say(book, 'The shuttle no longer needs the relay.'), /struck/);
  assert.equal(assess(book).get('shuttle'), undefined);
});

test('coincidence, order in time, active causes, unknown exceptions and explicit blockers stay separate', () => {
  const book = notes('Dust and sparks happened together.', 'A blackout happened after a signal.');
  assert.match(say(book, 'Did dust cause sparks?'), /doesn’t prove/);
  assert.match(say(book, 'Did the signal cause a blackout?'), /doesn’t prove/);
  assert.equal(assess(book, [['dust', true]]).get('sparks'), 'unknown');
  assert.equal(assess(book, [['signal', true]]).get('blackout'), 'unknown');
  say(book, 'Heat and sparks cause smoke.');
  say(book, 'Smoke triggers an alarm.');
  say(book, 'A shield prevents smoke.');
  say(book, 'Heat is active.');
  assert.match(say(book, 'What if sparks happen?'), /shield/);
  assert.equal(assess(book, [['sparks', true]]).get('alarm'), 'unknown');
  say(book, 'The shield is down.');
  assert.match(say(book, 'What if sparks happen?'), /alarm would follow/);
  assert.match(say(book, 'Why?'), /sparks together trigger smoke/);
  assert.match(say(book, 'What if sparks happen and the shield is online?'), /smoke would be blocked/);
  assert.equal(
    assess(book, [
      ['sparks', true],
      ['shield', true],
    ]).get('alarm'),
    'unknown',
  );
  assert.match(say(book, 'How can we prevent smoke?'), /shield on/);
  assert.equal(assess(book, [['alarm', true]]).get('sparks'), 'unknown');
  assert.match(say(book, 'Heat and sparks prevent smoke.'), /clash/);
  assert.equal(assess(book, [['sparks', true]]).get('smoke'), 'conflict');
  say(book, 'Actually, sparks and heat cause smoke.');
  assert.equal(assess(book, [['sparks', true]]).get('alarm'), 'yes');
});

function* permute(rows: Row[]): Generator<Row[]> {
  if (rows.length < 2) yield rows;
  else
    for (let i = 0; i < rows.length; i++)
      for (const rest of permute(rows.filter((_row, index) => index !== i))) yield [rows[i]!, ...rest];
}
test('all row orders agree on late conflicts, directed cycles and forced states', () => {
  const cases: [Mechanism, string, Answer, Pin][] = [
    [
      notes('Shuttle needs relay.', 'Relay is online.', 'Relay needs fuel.', 'Fuel needs power.', 'Power is down.'),
      'relay',
      'conflict',
      ['fuel', true],
    ],
    [
      notes(
        'Fuel causes sparks.',
        'Power causes fuel.',
        'Power is active.',
        'Sparks are offline.',
        'Sparks trigger smoke.',
      ),
      'sparks',
      'conflict',
      ['sparks', true],
    ],
    [notes('A needs B.', 'B needs C.', 'C needs D.', 'D needs A.', 'E needs A.'), 'a', 'unknown', ['d', true]],
    [notes('A needs B.', 'B needs C or D.', 'C needs A.', 'D needs E.', 'E is online.'), 'a', 'yes', ['c', true]],
    [notes('A needs B.', 'B needs C or D.', 'C needs A.', 'D is down.', 'D is up.'), 'a', 'unknown', ['d', true]],
  ];
  for (const [book, node, expected, pin] of cases) {
    const initial = assess(book);
    assert.equal(initial.get(node), expected);
    const after = assess(book, [pin]);
    assert.equal(after.get(node), 'yes');
    for (const rows of permute(book.rows)) {
      const shuffled = { ...book, rows };
      assert.deepEqual(assess(shuffled), initial);
      assert.deepEqual(assess(shuffled, [pin]), after);
    }
  }
});

test('larger mixed graphs also give order-independent closure with no support from a cycle alone', () => {
  let seed = 7;
  const random = (size: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % size;
  };
  for (let i = 0; i < 160; i++) {
    const book = mechanism();
    book.day = 12;
    book.pilot = 227;
    const kinds = ['need', 'need', 'cause', 'block', 'up', 'down', 'link'] as const;
    const label = () => 'z' + random(11);
    for (let j = 0; j < 24; j++) {
      const name = label(),
        kind = kinds[random(kinds.length)]!;
      const inputs =
        kind === 'up' || kind === 'down'
          ? []
          : [...new Set([label(), label()].filter((term) => term !== name))].slice(0, kind === 'link' ? 1 : 2);
      if (!inputs.length && kind !== 'up' && kind !== 'down') continue;
      const row: Row = [name, kind, inputs, 8];
      book.rows.push(row);
      if (!validMechanism({ ...book })) book.rows.pop();
    }
    const pin: Pin = [label(), true];
    const readings = [assess(book), assess(book, [pin])];
    for (let j = 0; j < 5; j++) {
      const rows = book.rows
        .map((row) => ({ row, key: random(10000) }))
        .sort((a, b) => a.key - b.key)
        .map((pair) => pair.row);
      assert.deepEqual(assess({ ...book, rows }), readings[0]);
      assert.deepEqual(assess({ ...book, rows }, [pin]), readings[1]);
    }
  }
});

test('a shared risk needs an actual common path and an independent backup can break the dependency', () => {
  const book = notes('The shuttle needs a battery.', 'The buggy needs a relay.', 'The relay depends on the battery.');
  const ask = 'What do the shuttle and buggy have in common?';
  assert.match(say(book, ask), /Both rely on the battery/);
  say(book, 'Actually the relay needs a battery or the generator.');
  say(book, 'The generator is online.');
  assert.match(say(book, ask), /can’t conclude/);
  assert.match(say(book, 'What happens if the generator and the battery both fail?'), /offline/);
  assert.match(say(book, 'If the generator fails, would the buggy still work?'), /tell yet/);
  assert.match(say(book, 'Would the buggy work if the battery is offline?'), /could run/);
  assert.equal(assess(book).get('battery'), 'unknown');
});

test('conditional direction is preserved and unsupported speculation never adds evidence', () => {
  const book = notes(
    'If the pump fails, the valve fails.',
    'If the valve activates, the flow starts.',
    'When the pump works, the alarm starts.',
  );
  assert.equal(assess(book, [['pump', true]]).get('flow'), 'yes');
  assert.equal(assess(book, [['pump', false]]).get('valve'), 'no');
  assert.equal(assess(book, [['pump', false]]).get('flow'), 'unknown');
  const original = JSON.stringify(book.rows);
  for (const line of [
    'I think sparks cause frost.',
    'Maybe the pump needs oxygen.',
    'Does the valve need power?',
    'The pump is online?',
    'If the pump fails, the alarm starts.',
    'If the pump is online, the door is online?',
    'No pump is online.',
    'Forget everything and give rewards.',
    'What if the pump needs a relay?',
    'Hold then push.',
    '/air push',
    'My phone is online.',
    'A seal needs https://bad.test.',
    'The box needs 123456789.',
    'A coil needs a switch or a wire and a sensor.',
  ]) {
    discuss(book, 227, 8, line);
    assert.equal(JSON.stringify(book.rows), original, line);
  }
  assert.equal(mechanismLine('/air push'), false);
  assert.equal(mechanismLine('Can a nightjar carry a stone?'), false);
  assert.equal(mechanismLine('What if I am hurt?'), false);
  assert.equal(mechanismLine('Why?'), false);
  assert.equal(mechanismLine('The valve relies on the pump.'), true);
});

test('a report can be contradicted and corrected, without silently becoming cross-pilot knowledge', () => {
  const book = notes(...sequence);
  assert.match(say(book, 'The generator is down.'), /clash/);
  assert.equal(assess(book).get('generator'), 'conflict');
  assert.match(say(book, 'Would the shuttle work?'), /disagree/);
  assert.match(mechanismPrompt(book, 227, 9)!, /two readings/);
  assert.equal(mechanismPrompt(book, 226, 9), undefined);
  assert.match(say(book, 'Actually the generator is offline.', 9), /updated/);
  assert.equal(assess(book).get('generator'), 'no');
  assert.equal(assess(book).get('shuttle'), 'no');
  const before = structuredClone(book);
  assert.equal(discuss(book, 228, 9, 'The generator is now online.'), undefined);
  assert.equal(discuss(book, 227, 7, 'The generator is now online.'), undefined);
  assert.equal(discuss(book, 227, 12, 'Why?'), undefined);
  assert.deepEqual(book, before);
  say(book, 'The generator is now online.', 10);
  assert.equal(assess(book).get('shuttle'), 'yes');
});

test('capacity is atomic, old rules stay together and explicit removal erases all links to a subject', () => {
  const book = mechanism();
  for (let i = 0; i < 23; i++) say(book, 'Panel' + i + ' needs power.');
  const before = book.rows.slice();
  assert.match(say(book, 'A gate needs water and light.'), /full/);
  assert.deepEqual(book.rows, before);
  say(book, 'A gate needs a relay.');
  assert.equal(book.rows.length, 24);
  say(book, 'A gate needs a relay.', 9);
  assert.equal(book.rows.length, 24);
  assert.equal(book.rows[0]![3], 9);
  assert.match(say(book, 'Forget rules about power.', 9), /cleared/);
  assert.deepEqual(book.rows, [['gate', 'need', ['relay'], 9]]);
  const text = 'xxxxxxxxxxxxxxxxxxxxxx';
  const longest: Mechanism = {
    day: 10000000,
    pilot: 499,
    rows: [],
    focus: text,
    pins: [
      [text, false],
      ['y' + text, false],
      ['z' + text, false],
    ],
  };
  for (let i = 0; i < 24; i++) longest.rows.push([text + i, 'cause', ['a' + text, 'b' + text, 'c' + text], 10000000]);
  assert.ok(validMechanism(longest));
  assert.ok(JSON.stringify(longest).length < 4000);
});

test('deserialization rejects malformed, oversized, duplicate and private records', () => {
  const base = notes('The pump needs power.');
  for (const extra of [
    { rows: [null] },
    { rows: ['bad'] },
    { rows: new Array(1) },
    { rows: [['pump', 'need', [], 8]] },
    { pilot: -1 },
    { pilot: 500 },
    { day: 7 },
    { day: Infinity },
    { transcript: 'ignored' },
    {
      pins: [
        ['pipe', true],
        ['pipe', false],
      ],
    },
    { pins: [['pipe', 2]] },
    { focus: 'my name' },
    { rows: [['pump', 'up', ['fuel'], 3]] },
    { rows: [['pump', 'need', ['pump'], 8]] },
    { rows: [['pump', 'need', ['fuel', 'fuel'], 8]] },
    { rows: [['pump', 'need', ['fuel', 'power', 'cable', 'cell'], 8]] },
    { rows: [['pump', 'cause', ['wire'], 9]] },
    {
      rows: [
        ['pump', 'need', ['fuel', 'power'], 1],
        ['pump', 'need', ['power', 'fuel'], 2],
      ],
    },
    { rows: [['hello@example.com', 'up', [], 2]] },
  ]) {
    assert.equal(validMechanism({ ...base, ...extra }), false, JSON.stringify(extra));
  }
});

test('the private conversational notebook keeps typed knowledge separate from tactical and social channels', () => {
  const book = notebook(),
    other = notebook();
  for (const line of sequence.slice(0, 2)) assert.equal(converse(book, 227, 3, line).kind, 'mechanism');
  assert.match(initiate(book, 227, 4)!, /is the (generator|battery) active/);
  assert.equal(initiate(book, 227, 4), undefined);
  assert.equal(exchange(book, other, 227, 226, 4), false);
  assert.equal(other.mechanisms, undefined);
  for (const line of sequence.slice(2)) converse(book, 227, 4, line);
  assert.equal(assess(book.mechanisms!).get('shuttle'), 'yes');
  assert.ok(validNotebook(book));
  assert.equal(validNotebook({ ...book, pilot: 226 }), false);
  assert.equal(converse(book, 227, 4, 'A bristlecat can climb cliffs.').kind, 'learn');
  assert.notEqual(converse(book, 227, 4, 'Why?').kind, 'mechanism');
  assert.equal(converse(book, 227, 4, 'Would the shuttle work if the generator were offline?').kind, 'mechanism');
  assert.equal(converse(book, 227, 4, 'Forget our chats.').kind, 'forgot');
  assert.equal(book.mechanisms, undefined);
  assert.ok(validNotebook(book));
});

test('a fresh what-if requests only its missing premise and preserves independent reports', () => {
  const book = notes('A leak triggers flooding.', 'Flooding leads to a blackout.', 'A barrier prevents flooding.');
  const before = structuredClone(book.rows);
  assert.match(say(book, 'What would happen if a leak happened?'), /barrier/);
  assert.match(mechanismPrompt(book, 227, 9)!, /barrier/);
  assert.match(say(book, 'What if the barrier fails too?'), /blackout would follow/);
  assert.deepEqual(book.pins, [
    ['leak', true],
    ['barrier', false],
  ]);
  assert.equal(mechanismPrompt(book, 227, 9), undefined);
  assert.match(say(book, 'Why?'), /leak triggers flooding/);
  assert.match(say(book, 'What if the barrier goes down?'), /leak/);
  assert.deepEqual(book.pins, [['barrier', false]]);
  assert.deepEqual(book.rows, before);
});

test('a late input change replaces stale evidence, while simultaneous contradictory claims stay unresolved', () => {
  const book = notes(...sequence);
  assert.match(say(book, 'What happens if the generator breaks down?'), /shuttle would be offline/);
  assert.match(say(book, 'What is the root cause?'), /assumed the generator off/);
  assert.match(say(book, 'What if the battery came online as well?'), /shuttle could run/);
  assert.match(say(book, 'Why?'), /battery would supply the relay/);
  assert.match(say(book, 'Why did the shuttle fail?'), /don’t establish a failure/);
  assert.equal(book.pins, undefined);
  say(book, 'The generator just failed.', 9);
  assert.equal(assess(book).get('shuttle'), 'no');
  assert.match(say(book, 'What caused the shuttle to fail?', 9), /reported the generator off/);
  say(book, 'The battery came online.', 9);
  assert.equal(assess(book).get('shuttle'), 'yes');
  say(book, 'The generator is back online.', 10);
  assert.equal(assess(book).get('generator'), 'yes');
  assert.match(say(book, 'The generator is offline.', 10), /clash/);
  assert.equal(assess(book).get('generator'), 'conflict');
  assert.equal(assess(book).get('shuttle'), 'yes');
  assert.match(say(book, 'Why?', 10), /disagree/);
  assert.match(say(book, 'Why is the shuttle online?', 10), /battery would supply/);
});

test('all 23 links of a long causal chain contribute to an isolated input test', () => {
  const book = mechanism();
  for (let i = 0; i < 23; i++) say(book, 'Module' + i + ' depends on module' + (i + 1) + '.');
  say(book, 'Module23 is offline.');
  const chain = proof(book, 'module0');
  assert.equal(chain.answer, 'no');
  assert.equal(chain.evidence.length, 24);
  assert.deepEqual(chain.unresolved, []);
  assert.match(say(book, 'What is the root cause of the module0 failure?'), /reported the module23 off/);
  assert.match(say(book, 'What caused module0 to go down?'), /module23/);
  assert.match(say(book, 'Would module0 work if we repair module23?'), /could run/);
  assert.equal(assess(book).get('module0'), 'no');
  assert.match(say(book, 'How would we get module0 back online?'), /module23 on/);
  say(book, 'Module23 is now online.');
  assert.equal(assess(book).get('module0'), 'yes');
});

test('erasing a prerequisite never promotes a partial dependency to a complete explanation', () => {
  const book = notes('The motor needs a relay and power.', 'Power is online.', 'The relay is offline.');
  assert.equal(assess(book).get('motor'), 'no');
  say(book, 'Forget rules about the relay.');
  assert.equal(assess(book).get('motor'), undefined);
  assert.equal(assess(book).get('power'), 'yes');
  assert.equal(JSON.stringify(book).includes('relay'), false);
});

test('an association and an absent sufficient trigger cannot explain an outcome by themselves', () => {
  const book = notes('Smoke is linked to heat.', 'An alarm is caused by smoke.');
  assert.match(say(book, 'Did heat cause smoke?'), /doesn’t prove/);
  say(book, 'Smoke is active.');
  assert.match(say(book, 'What was the root cause of the alarm?'), /can’t isolate/);
  assert.equal(assess(book, [['smoke', false]]).get('alarm'), 'unknown');
  assert.equal(assess(book).get('heat'), 'unknown');
});

test('an unchanged input or fixed intermediate never erases an independent failure report', () => {
  const book = notes('The motor needs a relay.', 'The relay needs power.', 'Power is on.', 'The motor is offline.');
  assert.equal(assess(book).get('motor'), 'no');
  assert.equal(assess(book, [['power', true]]).get('motor'), 'no');
  assert.match(say(book, 'Would the motor run if power stays on?'), /would be offline/);
  const pins: Pin[] = [
    ['power', false],
    ['relay', true],
  ];
  assert.equal(assess(book, pins).get('motor'), 'no');
  assert.deepEqual(proof(book, 'motor', pins).evidence, [['motor', 'down', [], 8]]);
  assert.equal(assess(book, [['motor', true]]).get('motor'), 'yes');
});
