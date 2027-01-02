import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';

const all = (line: string) =>
  hear(line)
    .entities.filter(({ named }) => named)
    .map(({ kind, text, pronoun }) => `${kind} ${text}${pronoun ? ` ${pronoun}` : ''}`);
const same = (lines: Readonly<Record<string, string[]>>) => {
  for (const [line, found] of Object.entries(lines)) assert.deepEqual(all(line), found, line);
};

test('a name is known by how it is introduced, whatever its case', () => {
  same({
    'her names Pepper': ['person Pepper she'],
    'darren his name is': ['person Darren he'],
    'my friend Jonas is here': ['person Jonas he'],
    'hes called Otis': ['person Otis he'],
    'my bands called wet cement': ['thing Wet Cement'],
    'our union is called night owls': ['union Night Owls'],
    'we named the cat Miso': ['animal Miso'],
    'my brother lee borrowed it': ['person Lee he'],
    'the new girl, Petra, is good': ['person Petra she'],
    '@korva come here': ['commander Korva'],
    'my old boss Mr Hale': ['person Mr Hale he'],
  });
});

test('a pet and a soldier keep their kind when they are named', () => {
  same({
    'my dog biscuit is asleep': ['animal Biscuit'],
    'my dog is called Biscuit and Biscuit is asleep': ['animal Biscuit', 'animal Biscuit'],
    'lost Tamsin tonight': ['soldier Tamsin she'],
    'my medic Osei is hurt': ['soldier Osei'],
    'i named my rifle Gertrude': ['gear Gertrude'],
  });
});

test('a capital inside a sentence, or a name that is nothing else', () => {
  same({
    'I think Ravenna saw it': ['person Ravenna'],
    'tell priya i said hi': ['person Priya she'],
    'we went to Lisbon': ['place Lisbon'],
    'im in Ljubljana': ['place Ljubljana'],
  });
});

test('words that only look like names are not names', () => {
  same({
    'i will mark it': [],
    'may i come': [],
    'Will you come': [],
    'STOP SHOUTING AT ME': [],
    'i called my mum': [],
    'my dog will eat anything': [],
    'the rose in the garden': [],
    'hope you are ok': [],
    'I love This Game': [],
  });
});
