import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answer12 } from './ask12.ts';
import { cleanLine } from '../../../shared/chat.ts';
import type { Fact } from './memory12.ts';

function note(subject: string, relation: string, object: string, day = 1, extra: Partial<Fact> = {}): Fact {
  return { subject, relation, object, day, ...extra };
}
const history = [
  note('lunet', 'color', 'lilac', 99),
  note('lunet', 'color', 'teal', 79, { retired: true }),
  note('lunet', 'color', 'indigo', 3, { retired: true }),
  note('lunet', 'inventor', 'sael', 2),
  note('lunet', 'seller', 'erin', 6),
  note('lunet', 'material', 'steel'),
  note('lunet', 'kind', 'mirror'),
  note('lunet', 'can', 'reflect sunlight'),
];
const ask = (query: string, facts = history, focus = 'lunet') => answer12(query, focus, facts, 121);

test('the current value, original value, previous value and source use distinct records', () => {
  const before = JSON.stringify(history);
  assert.match(ask('What color is it now?')!.text, /lilac/);
  assert.match(ask('What was the original color of the lunet?')!.text, /indigo/);
  assert.match(ask('What was its previous color?')!.text, /teal/);
  assert.doesNotMatch(ask('Which shade is it now?')!.text, /indigo|teal/);
  assert.match(ask('Who invented it?')!.text, /Sael/);
  assert.match(ask('Who sells the lunet?')!.text, /Erin/);
  assert.match(ask('Who told you the material of the lunet?')!.text, /120 days ago\./);
  assert.match(
    ask('Who told you that?', [note('lunet', 'color', 'lilac', 3, { source: 47 })])!.text,
    /another commander/,
  );
  assert.equal(ask('What color is it?', history, 'unrelated'), undefined);
  assert.equal(answer12('What color is it?', 'lunet', [note('lunet', 'color', 'violet', 9)], 6), undefined);
  assert.equal(JSON.stringify(history), before);
});

test('a tool can be identified by its use and recalled as a compound description without guessing', () => {
  assert.match(ask('What is a lunet?')!.text, /steel mirror\. It can reflect sunlight\./);
  assert.match(ask('What do I need to reflect sunlight?', history, '')!.text, /Lunet/);
  assert.match(ask('What material did we use for it?')!.text, /steel/);
  assert.ok(ask('How much does the lunet weigh?')!.uncertain);
  assert.ok(
    ask(
      'Who invented a lunet?',
      history.filter((row) => row.relation !== 'inventor'),
    )!.uncertain,
  );
  assert.equal(ask('How many fighters are in my squad?'), undefined);
  assert.equal(ask('Hello again.'), undefined);
  assert.equal(ask('Can we chat about my family?'), undefined);
  assert.equal(ask('Tell me a story about the lunet.'), undefined);
  assert.equal(ask('What is the password for the lunet?'), undefined);
  assert.equal(
    ask('Which tool will reflect sunlight?', [...history, note('bake', 'can', 'reflect sunlight')], '')?.uncertain,
    true,
  );
});

test('a personal exception blocks inheritance and the parent can be found through several categories', () => {
  const facts = [
    note('irril', 'kind', 'vetch'),
    note('vetch', 'kind', 'hopper'),
    note('hopper', 'can', 'locate crystals'),
    note('hopper', 'eat', 'bramble'),
    note('irril', 'eat', 'fig'),
    note('fig', 'location', 'cold locker'),
  ];
  assert.match(ask('What does irril eat?', facts)!.text, /fig/);
  assert.doesNotMatch(ask('What does irril eat?', facts)!.text, /bramble/);
  assert.match(ask('Where can I find its food?', facts, 'irril')!.text, /cold locker/);
  assert.match(ask('What can irril do?', facts)!.text, /locate crystals/);
  const blocked = [note('irril', 'can', 'locate crystals', 5, { negative: true }), ...facts];
  assert.match(ask('Can irril locate crystals?', blocked)!.text, /No.*cannot/);
  assert.notEqual(ask('Can irril locate metals?', blocked)?.text.startsWith('Yes.'), true);
  assert.notEqual(ask('Does irril wear a fig?', facts)?.text.startsWith('Yes.'), true);
});

test('conditional replies preserve their condition and source for a follow-up', () => {
  const facts = [note('gadget', 'color when wet', 'navy'), note('gadget', 'color when dry', 'silver')];
  assert.match(ask('Which shade is the gadget when dry?', facts)!.text, /silver when dry/);
  assert.match(ask('Which shade is the gadget when wet?', facts)!.text, /navy when wet/);
  const both = ask('Which shade is the gadget?', facts)!;
  assert.match(both.text, /navy when wet/);
  assert.match(both.text, /silver when dry/);
  assert.equal(both.fact, facts[0]);
});

test('an explanation follows recorded edges but never infers a cause from a mere association', () => {
  const rows = [
    note('jet', 'cause', 'vibration'),
    note('vibration', 'cause', 'noise'),
    note('noise', 'link', 'danger'),
  ];
  const why = ask('What caused the noise?', rows)!;
  assert.match(why.text, /vibration/i);
  assert.match(why.text, /jet/i);
  assert.match(ask('What happens when the jet fires?', rows)!.text, /noise/);
  assert.doesNotMatch(why.text, /danger/i);
  assert.notEqual(ask('What caused the danger?', rows)?.text.includes('noise'), true);
});

test('unambiguous short names work while two matches require clarification', () => {
  const rows = [note('garden lamp', 'color', 'purple'), note('workshop lamp', 'color', 'copper')];
  assert.match(ask('What color is the garden lamp?', rows)!.text, /purple/);
  assert.ok(ask('What color is the lamp?', rows)!.uncertain);
  assert.match(ask('What color is the lamp?', rows.slice(0, 1))!.text, /purple/);
});

test('invented labels survive JSON hops for all 500 IDs with the same bounded answer', () => {
  for (let id = 0; id < 500; id++) {
    const name = 'relory' + id;
    const records = [
      note(name, 'kind', 'instrument'),
      note(name, 'material', 'brass'),
      note(name, 'can', 'monitor vibrations'),
    ];
    const answer = ask('What is a ' + name + '?', records)!;
    assert.equal(answer.text, ask('What is a ' + name + '?', JSON.parse(JSON.stringify(records)) as Fact[])!.text);
    assert.ok(answer.text.length <= 180 && cleanLine(answer.text));
    assert.ok(answer.text.includes('brass instrument'));
    assert.ok(answer.text.includes('monitor vibrations'));
  }
});

test('multi-attribute descriptions resolve an alias and its latest schedule', () => {
  const rows = [
    note('reed train', 'kind', 'tram'),
    note('reed train', 'cargo', 'melon'),
    note('reed train', 'name', 'windrose'),
    note('windrose', 'kind', 'reed train'),
    note('windrose', 'from', 'new orchards'),
    note('reed train', 'time', 'noon'),
    note('night train', 'kind', 'tram'),
    note('night train', 'cargo', 'silk'),
  ];
  assert.match(ask('What is the name of the melon tram?', rows, '')!.text, /Windrose/);
  assert.match(
    ask('We need melons. Which tram should we book and where do we meet it?', rows, '')!.text,
    /Windrose.*New Orchards/,
  );
  assert.match(ask('When does Windrose leave?', rows, '')!.text, /noon/);
  assert.equal(ask('What does the other one carry?', rows, 'windrose')?.fact?.object, 'silk');
});
test('joining two separate properties retains the evidence without guessing missing parts', () => {
  const rows = [
    note('lightbread', 'ingredient', 'flour'),
    note('lightbread', 'spice', 'saffron'),
    note('lightbread', 'spice', 'pepper', 1, { retired: true }),
  ];
  const result = ask('Which ingredients are in lightbread?', rows, '')!.text;
  assert.match(result, /flour.*saffron/);
  assert.doesNotMatch(result, /pepper/);
  assert.match(ask('Which color and material do I use for the mirror?', history, '')!.text, /lilac.*steel/);
});
test('reverse code queries and recorded interactions follow explicit links only', () => {
  const rows = [
    note('raised flag', 'means at coast', 'water'),
    note('broken fence', 'attract', 'wolf'),
    note('wolf', 'chase', 'duck'),
  ];
  assert.match(ask('How do I ask for water at the coast?', rows, '')!.text, /flag.*water/);
  assert.match(ask('What happens when the fence is broken?', rows, '')!.text, /wolf.*duck/i);
  assert.equal(
    ask('What happens when the fence is broken?', rows.slice(0, 2), '')?.text.includes('duck') ?? false,
    false,
  );
});
test('identification does not substitute a familiar object for an unknown answer', () => {
  const records = history.filter((row) => row.relation !== 'inventor');
  assert.ok(ask('Who invented the steel mirror?', records, '')?.uncertain);
  assert.ok(ask('What is the other one made from?', records, 'lunet')?.uncertain);
  const times = [note('cloudrunner', 'time', 'dusk')];
  assert.match(ask('Which boat would depart close to sunset?', times, '')!.text, /Cloudrunner|cloudrunner/);
});
