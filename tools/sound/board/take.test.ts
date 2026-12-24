import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { takesOf } from '../../../client/src/platform/soundSheet.ts';
import { asItIs, chosen, OFFERS, settingOf, type Line, type Pick } from './choices.ts';
import { SCENES } from './scenes.ts';
import { MOMENTS } from '../moments.ts';
import { take, type Files } from './take.ts';

const read = (path: string) => readFileSync(join(import.meta.dirname, '../../..', path), 'utf8');
const FILES: Files = {
  sheet: read('client/src/platform/sounds.json'),
  cues: read('tools/freesound/cues.json'),
  options: read('tools/sound/board/options.json'),
};
type Table = Record<string, Line>;
type Cue = { id: string; picked?: number; cut?: number[]; gain?: number };
const linesOf = (text: string): Record<string, Table> => {
  const { sounds, ...others } = JSON.parse(text) as { sounds: Record<string, Table> } & Record<string, Table>;
  return { ...others, sounds: Object.assign({}, ...Object.values(sounds)) as Table };
};
const cuesOf = (text: string) => (JSON.parse(text) as { cues: Cue[] }).cues;
const BEFORE = linesOf(FILES.sheet);
const pick = (each: Partial<Pick> & Pick) => ({ ...each, was: settingOf(BEFORE[each.kind]![each.name]!) });

test('every offer can be taken into the game, and changes no sound but its own', () => {
  for (const offer of OFFERS)
    for (const option of offer.options) {
      const name = offer.names[0]!;
      const { files, fresh } = take([pick({ ...asItIs(offer.kind, name), option: option.id, volume: -2 })], FILES, {});
      const after = linesOf(files.sheet);
      for (const [kind, table] of Object.entries(BEFORE))
        for (const [each, line] of Object.entries(table)) {
          const own = kind === offer.kind && offer.names.includes(each);
          const next = chosen(line, option, -2);
          // Only the board calls a recording by its Freesound number.
          const wanted = fresh.length ? { ...next, recording: fresh[0] } : next;
          assert.deepEqual(after[kind]![each], own ? wanted : line, `${option.id}: ${each}`);
        }
      const [was, now] = [cuesOf(FILES.cues), cuesOf(files.cues)];
      for (const cue of was) {
        const kept = now.find(({ id }) => id === cue.id);
        const played = Object.values({ ...after['sounds'], ...after['recorded'] }).some((line) =>
          takesOf(line).includes(cue.id),
        );
        if (kept && !fresh.includes(cue.id)) assert.deepEqual(kept, cue);
        else if (!kept) assert.ok(!played, `${cue.id} is played and its cue is gone`);
      }
      const takes = option.freesound ? [option, ...(option.others ?? [])] : [];
      assert.deepEqual(
        fresh.map((id) => now.find((cue) => cue.id === id)?.picked),
        takes.map(({ freesound }) => freesound),
      );
      if (!takes.length) assert.deepEqual(now, was);
    }
});

test('a recording cut again is cut from its whole, where the game cut it from', () => {
  const again = {
    kind: 'sounds',
    names: ['landing'],
    query: 'landing',
    options: [
      {
        id: 'landing.short.223153',
        words: 'The same landing, cut short',
        freesound: 223153,
        cut: [0.1, 0.2],
        again: 'landing.hard',
        set: { recording: 'landing.short.223153', level: -10 },
      },
    ],
  };
  const files = { ...FILES, options: JSON.stringify({ offers: [again] }) };
  const taken = take([pick({ ...asItIs('sounds', 'landing'), option: 'landing.short.223153' })], files, {});
  const [old, made] = [cuesOf(FILES.cues).find(({ id }) => id === 'landing.hard')!, cuesOf(taken.files.cues).at(-1)!];
  assert.equal(made.id, 'landing.short');
  assert.deepEqual(old.cut, [0, 0.4]);
  assert.deepEqual(made.cut, [0.08, 0.16], 'at the pace the whole plays at, 0.8');
  assert.equal(made.gain, old.gain);
  const whole = cuesOf(taken.files.cues).some(({ id }) => id === 'landing.hard');
  assert.ok(whole, 'and the whole stays, as a beacon’s thud still plays it');
});

test('an option of several takes brings each in by its own name, and the takes it had leave', () => {
  const option = (id: string, others: number[]) => ({
    id: `foe.growl.${id}`,
    words: 'A growl',
    freesound: Number(id),
    cut: [0, 1],
    others: others.map((freesound, index) => ({ freesound, cut: [index + 1, 1] })),
    set: { recording: `foe.growl.${id}`, level: 2, ...(others.length && { takes: [0, ...others.map(() => 1)] }) },
  });
  const [many, one] = [option('11', [11, 12]), option('13', [])];
  const offers = (each: object) => JSON.stringify({ offers: [{ kind: 'sounds', names: ['down'], options: [each] }] });
  const first = take([pick({ ...asItIs('sounds', 'down'), option: many.id })], { ...FILES, options: offers(many) }, {});
  assert.deepEqual(first.fresh, ['foe.growl', 'foe.growl.2', 'foe.growl.3']);
  const line = linesOf(first.files.sheet)['sounds']!['down']!;
  assert.deepEqual([line['recording'], line['takes']], ['foe.growl', [0, 1, 1]]);
  const cues = cuesOf(first.files.cues).filter(({ id }) => id.startsWith('foe.growl'));
  assert.deepEqual(
    cues.map(({ id, picked, cut }) => [id, picked, cut]),
    [
      ['foe.growl', 11, [0, 1]],
      ['foe.growl.2', 11, [1, 1]],
      ['foe.growl.3', 12, [2, 1]],
    ],
  );
  const again = { ...asItIs('sounds', 'down'), option: one.id, was: settingOf(line) };
  const second = take([again], { ...first.files, options: offers(one) }, {});
  assert.deepEqual(cuesOf(second.files.cues).filter(({ id }) => id.startsWith('foe.growl')).length, 1);
  assert.equal(linesOf(second.files.sheet)['sounds']!['down']!['takes'], undefined);
});

test('an option the build has not measured is refused, for its level and takes are not known', () => {
  const offers = [
    {
      kind: 'sounds',
      names: ['heal'],
      options: [{ id: 'mend.1', words: '', freesound: 1, set: { recording: 'mend' } }],
    },
  ];
  assert.throws(
    () =>
      take(
        [pick({ ...asItIs('sounds', 'heal'), option: 'mend.1' })],
        { ...FILES, options: JSON.stringify({ offers }) },
        {},
      ),
    /not measured/,
  );
});

test('a volume alone moves the level and how loud it must be heard', () => {
  const { files, fresh } = take([pick({ ...asItIs('sounds', 'step'), volume: -3 })], FILES, { step: { heard: -42 } });
  const [was, now] = [BEFORE['sounds']!['step']!, linesOf(files.sheet)['sounds']!['step']!];
  assert.equal(now.level, Math.round((was.level! - 3) * 100) / 100);
  assert.equal(now['heard'], -45);
  assert.deepEqual(fresh, []);
  assert.equal(files.cues, FILES.cues);
});

test('a pick already in, one the board never offered and one of no sound change nothing', () => {
  const stale = { ...asItIs('sounds', 'step'), volume: -3, was: 'something else' };
  const strange = pick({ ...asItIs('sounds', 'dash'), option: '../../etc' });
  const loud = pick({ ...asItIs('sounds', 'dash'), volume: 99 });
  const { files, said } = take([stale, strange, loud, asItIs('sounds', 'toString')], FILES, {});
  assert.equal(files.sheet, FILES.sheet);
  assert.equal(files.cues, FILES.cues);
  assert.equal(said.length, 4);
});

test('a wish for others is said and changes nothing', () => {
  const { files, said } = take([pick({ ...asItIs('sounds', 'roar'), more: true, note: 'lower' })], FILES, {});
  assert.equal(files.sheet, FILES.sheet);
  assert.match(said.join(), /lower/);
});

test('every row and mark of a scene is something of the game', () => {
  for (const { moment, marks, rows, id } of SCENES) {
    assert.ok(MOMENTS[moment], id);
    for (const [second] of marks) assert.ok(second < MOMENTS[moment].seconds, id);
    for (const [kind, name] of rows) assert.ok(BEFORE[kind]![name], `${id}: ${name}`);
  }
});
