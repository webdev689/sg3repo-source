import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import type { Clause } from './types.ts';

const name = (one: Clause['subject']) => (typeof one === 'string' ? one : one?.text);
const all = (line: string) =>
  hear(line).clauses.map(({ subject, verb, object, is, when, not }) =>
    [name(subject) ?? '-', not ? 'not' : '', verb, is ? `= ${is}` : '', name(object) ?? '', when]
      .filter(Boolean)
      .join(' '),
  );
const same = (lines: Readonly<Record<string, string[]>>) => {
  for (const [line, found] of Object.entries(lines)) assert.deepEqual(all(line), found, line);
};

test('who did what, to what, and when', () => {
  same({
    'my dog ate the sofa': ['dog eat sofa past'],
    'i will bring pizza': ['you bring pizza ahead'],
    'you lost my rifle': ['me lose rifle past'],
    'were opening a bakery': ['us open bakery now'],
    'priya moved to lisbon': ['Priya move Lisbon past'],
    'missed my bus': ['you miss bus past'],
  });
});

test('what somebody is', () => {
  same({
    'shes very old': ['she be = old now'],
    'my brother is a cook': ['brother be = cook now'],
    'im not scared': ['you not be = scared now'],
    'the van was late': ['van be = late past'],
  });
});

test('a name is called to whoever has it', () => {
  same({
    'my dog is called Biscuit': ['dog call Biscuit now'],
    'her name is Pepper': ['she call Pepper now'],
    'my name is Ilse': ['you call Ilse now'],
    'my friend Jonas': ['friend call Jonas now'],
  });
});

test('a line with no stops falls into its parts', () => {
  same({
    'i think he sat down and she left': ['you think now', 'he sit past', 'she leave past'],
    'the soup was cold so i made toast': ['soup be = cold past', 'you make toast past'],
  });
});

test('a pronoun means whoever the line named before it', () => {
  const [, second] = hear('my brother Tomas went jovian and he loves it').clauses;
  assert.equal(name(second!.subject), 'Tomas');
});

test('what is left over stands by', () => {
  const [clause] = hear('the vet saw my cat on tuesday').clauses;
  assert.deepEqual(
    clause!.rest.map(({ kind }) => kind),
    ['day'],
  );
});
