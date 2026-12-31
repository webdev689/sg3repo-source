import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { sectionOf, UNSORTED } from './areas.ts';
import { remarksOn, tidy } from './edits.ts';
import { boardLines, heldAt } from './lines.ts';
import { STORY } from './story.ts';
import { UNMET } from './unmet.ts';
import { applyEdits, rewrite } from './take.ts';
import { gameWords, wordsOf } from '../gameWords.ts';

const root = join(import.meta.dirname, '../../..');
const script = 'client/src/page/x.ts';
/** The code once the line that reads `was` says `to`; the second of two alike where `nth` is 1. */
const written = (file: string, code: string, was: string, to: string, nth = 0) => {
  const places = wordsOf(file, code).flatMap(({ text }, place) => (text === was ? place : []));
  return rewrite(file, code, places[nth]!, to);
};

test('an edit changes its own line and nothing else in the code', () => {
  const twice = "const a = 'Hold the ring.';\nconst b = 'Hold the ring.';\n";
  assert.equal(
    written(script, twice, 'Hold the ring.', 'Get out.', 1),
    "const a = 'Hold the ring.';\nconst b = 'Get out.';\n",
  );
  assert.equal(written(script, "const a = 'Go now.';", 'Go now.', "Don't go."), "const a = 'Don\\'t go.';");
  assert.equal(
    written(script, 'const a = `<h2>Your crew</h2><p>Your crew is full.</p>`;', 'Your crew is full.', 'No room.'),
    'const a = `<h2>Your crew</h2><p>No room.</p>`;',
  );
  const rust = 'crates/mission/src/x.rs';
  assert.equal(written(rust, 'let a = "Hold the \\\n    ring.";', 'Hold the ring.', 'Get out.'), 'let a = "Get out.";');
});

test('an edit keeps each value the game fills in, in its order', () => {
  const intro = 'client/src/mission/dialogue.ts';
  const name = "const line = [39.4, 41.5, 'Venn', 'I’m {commander}.'];";
  assert.equal(
    written(intro, name, 'I’m {commander}.', 'My name is {commander}.'),
    "const line = [39.4, 41.5, 'Venn', 'My name is {commander}.'];",
  );
  assert.equal(
    written(
      script,
      'const a = `Visit ${names[{ a: 1 }.a]} for ${n} more.`;',
      'Visit {} for {} more.',
      '{} has {} left.',
    ),
    'const a = `${names[{ a: 1 }.a]} has ${n} left.`;',
  );
  assert.equal(
    written(script, "const a = 'Visit ' + name + ' to recruit.';", 'Visit {} to recruit.', 'Go to {} for more.'),
    "const a = 'Go to ' + name + ' for more.';",
  );
});

test('an edit that cannot be written safely is left for a person', () => {
  const bold = 'const a = `<p>Press <b>F</b> to climb.</p>`;';
  assert.equal(written(script, bold, 'Press F to climb.', 'Hold F to climb.'), null, 'a tag stands inside the line');
  assert.equal(
    written(script, 'const a = `Visit ${name} now.`;', 'Visit {} now.', 'Visit now.'),
    null,
    'a value is lost',
  );
  assert.equal(written(script, "const a = 'Go now.';", 'Go now.', '${steal()}'), null, 'code is no line');
});

test('an Expedition clock can be edited without changing the source label or hiding a second sentence', () => {
  const file = 'client/src/mission/operations/expeditionLog.ts';
  const before = "const note = ['Crew roll', 'The clock stopped at 04:10.'];";
  const changed = written(file, before, 'The clock stopped at 04:10.', 'The clock stopped at 02:53.');
  assert.ok(changed);
  assert.deepEqual(
    wordsOf(file, changed).map(({ kind, text }) => [kind, text]),
    [
      ['label', 'Crew roll'],
      ['message', 'The clock stopped at 02:53.'],
    ],
  );
  const line = wordsOf(file, changed)[1]!;
  assert.ok(
    remarksOn(
      { ...line, id: 'test', part: 'Log', area: 'Expeditions', place: 1 },
      'It stopped. The crew left.',
      [],
      10,
    ).some((message) => message.includes('sentences')),
  );
});

test('a line of the rules is read with who says it and for how long, however its call has them', () => {
  const cues = (code: string) => wordsOf('crates/mission/src/x.rs', code).map(({ who, seconds }) => [who, seconds]);
  assert.deepEqual(cues('self.com("Get to the ring. Run!".into(), 2.2, "Kovac");'), [['Kovac', 2.2]]);
  assert.deepEqual(cues('self.com(\n    format!("Take {tag}."),\n    4.,\n    "Venn",\n);'), [['Venn', 4]]);
  assert.deepEqual(cues('self.venn("Pick it up.", 5.0);'), [['Venn', 5]]);
  assert.deepEqual(cues('[(1.2, 3.4, "Moss", "What is that?"), (5., 2., "Venn", "Wait.")]'), [
    ['Moss', 3.4],
    ['Venn', 2],
  ]);
  assert.deepEqual(cues('let (who, line) = ("Adair", "Three this time.");'), [['Adair', undefined]]);
  assert.deepEqual(cues('[(38.4, 3.6, "Venn", "*radio static*")]'), [['Venn', 3.6]]);
  assert.deepEqual(cues('[(50.2, 3.4, "Venn", "*radio static* team? *radio static* report")]'), [['Venn', 3.4]]);
  assert.deepEqual(cues('let pattern = "*not a cue*";'), []);
  assert.deepEqual(cues('self.note("The room is full.", kind);'), [[undefined, undefined]]);
  assert.deepEqual(cues('fn load(&mut self) {\n self.advise(if dry { "Tank empty." } else { "Tank low." });\n}'), [
    ['Visor', undefined],
    ['Visor', undefined],
  ]);
  assert.deepEqual(
    cues('fn say(&self) {\n self.note("All in.");\n}\n\n    pub fn fit(&mut self) {\n self.advise(words);'),
    [[undefined, undefined]],
  );
});

test('the board lists every line where it stands, with who says it and for how long', () => {
  const lines = boardLines(root);
  assert.equal(new Set(lines.map(({ file, place }) => file + place)).size, lines.length, 'each place is listed once');
  const shift = lines.filter(({ file }) => file.endsWith('/lastShiftCalls.ts'));
  assert.equal(shift.length, 3 * (2 + 6 + 2));
  // A log and a roll in each place with their titles, then every name on the rolls.
  const papers = lines.filter(({ file }) => file.endsWith('/lastShiftRecords.ts'));
  assert.equal(papers.filter(({ kind }) => kind === 'message').length, 3 * 2);
  assert.equal(papers.filter(({ kind }) => kind === 'label').length, 3 * 2);
  assert.equal(papers.length, 3 * 4 + 10 + 9 + 6);
  assert.ok(papers.every(({ area }) => area === 'Expeditions'));
  const log = lines.filter(({ file }) => file.endsWith('/expeditionLog.ts'));
  assert.equal(log.filter(({ kind }) => kind === 'message').length, 4);
  assert.ok(log.every(({ area }) => area === 'Expeditions'));
  for (const take of shift) {
    assert.equal(take.area, 'Expeditions');
    assert.equal(take.kind, take.text.endsWith('!') ? 'bark' : 'line');
    assert.ok(take.seconds && take.seconds > 0 && take.who);
  }
  const call = lines.find(({ text }) => text.startsWith('{call}, do you read?'));
  assert.deepEqual([call?.who, call?.seconds, call?.area], ['Venn', 3.75, 'Mission dialogue']);
  assert.equal(lines.find(({ text }) => text === 'Then stay on it.')?.seconds, 1.7);
  assert.ok(!lines.some(({ text, area }) => text === 'Venn' && area === 'Mission dialogue'), 'a speaker is no line');
  const filed = new Set(
    lines.flatMap(({ file, area }) => (/page\/(console|operations)|vesselModules/.test(file) ? area : [])),
  );
  assert.deepEqual([...filed], ['Sol Court and your vessel'], 'the vessel’s screens are with the vessel');
  assert.ok(!lines.some(({ text }) => text === 'BayExtended'), 'a model’s part is no line');
  assert.ok(lines.length > 2500 && lines.some(({ file }) => file === 'site/index.html'));
  assert.ok(!lines.some(({ file }) => /^(site\/panel|server\/bot)\//.test(file)), 'the staff panel is no player text');
  assert.ok(!lines.some(({ file }) => file === 'client/src/game/directorView.ts'), 'the inspector is for developers');
  assert.ok(!lines.some(({ who }) => who === 'Visor'), 'no player hears the visor');
  const code = new Set(gameWords(root).map(({ file, text }) => file + text));
  const gone = UNMET.flatMap((words) =>
    Object.entries(words).flatMap(([file, texts]) => texts.filter((text) => !code.has(file + text))),
  );
  assert.deepEqual(gone, [], 'the code no longer says these: take them out of tools/words/board/unmet.ts');
});

test('a line is in the section a player meets it in, and code is no line', () => {
  const lines = boardLines(root);
  const sorted = (file: string) => [sectionOf(file, 'X').area, sectionOf(file, 'X').part];
  assert.deepEqual(sorted('client/src/page/workshopPanel.ts'), ['Gear, shops and workshop', 'Workshop']);
  assert.deepEqual(sorted('client/src/mission/scene/conquestHud.ts'), [
    'Galaxy map and Conquest',
    'Battles on the ground',
  ]);
  assert.deepEqual(sorted('client/src/game/courtTalk.ts'), ['Voices and overheard talk', 'People in Sol Court']);
  assert.deepEqual(sorted('client/src/page/brandNew.ts'), [UNSORTED, 'X'], 'a new file is listed all the same');
  const shaders = lines.filter(({ text }) => /: array|^NFK?C$|^Bearer /.test(text)).map(({ text }) => text);
  assert.deepEqual(shaders, []);
  const unsorted = new Set(lines.flatMap(({ area, file }) => (area === UNSORTED ? file : [])));
  assert.deepEqual([...unsorted], [], 'these have no place on the board yet: name one in areas.ts');
});

test('the mission’s dialogue runs in the order it plays, each line in its moment', () => {
  const lines = boardLines(root).filter(({ area }) => area === 'Mission dialogue');
  const stray = lines
    .filter(({ part }) => !/^\d+\. /.test(part))
    .map(({ file, line, text }) => `${file}:${line} ${text}`);
  assert.deepEqual(stray, [], 'place each of these in tools/words/board/story.ts');
  const held = new Set(gameWords(root).map(heldAt));
  const unheard = STORY.flatMap(([, parts]) => parts).filter(({ from }) => !held.has(from));
  assert.deepEqual(unheard, [], 'these name no line of the game now');
  const said = lines.map(({ text }) => text);
  const played = [
    'Commander, Search Four. We found a way in.',
    'Back up. Back up! It’s turning on its own.',
    '{call}, do you read? Search Four contact is lost.',
    'Commander, Hale is in here with me.',
    'I really tried. He’s gone.',
    'Iles? Do you copy? Leading the recruit your way.',
    'Use a grenade to clear the way.',
    'Skitterlings! Watch the vents.',
    'Then stay on it.',
    'Your codex helps keep track of the small details and guides the way.',
    'Clear the way and keep moving.',
    'Flicker up ahead. Watch where that beam stops.',
    'Shrike overhead! Shoot while it charges or keep moving.',
    'Take it down! Target its weak points.',
    'I have reinforcements prepping for transmat.',
    'That’ll keep them down.',
    'I got the driver’s seat. Rookie, take the turret.',
    'Everyone in? Hold on to something.',
    'Not using the gate.',
    'Got a long road ahead of us. Transmat is across the flats.',
    'Shit, we’re losing power.',
    'We’re in the clear boys!',
    'Alright, everyone out.',
    'RUN!',
    '*radio static* team? *radio static* report',
    'Iles. Okafor. Reyes. Hale. Kovac. Adair. Moss.',
    'I’m {commander}.',
    'What about the Collective?',
    'We move forward. Let’s make way for Sol Court.',
  ].map((text) => said.indexOf(text));
  assert.ok(!played.includes(-1));
  assert.deepEqual(
    played,
    [...played].sort((one, two) => one - two),
  );
  assert.equal(lines.find(({ text }) => text === 'One down. One to go.')?.when, 'First relay');
  const name = lines.find(({ text }) => text === 'I’m {commander}.');
  assert.deepEqual([name?.who, name?.seconds], ['Venn', 2.1]);
  assert.deepEqual(
    lines
      .filter(({ text }) => text === '*radio static* team? *radio static* report')
      .map(({ who, seconds }) => [who, seconds]),
    [
      ['Venn', 3.6],
      ['Venn', 3.4],
    ],
  );
});

test('an edit goes to every place that says its words, and one whose words are gone is reported', () => {
  const lines = boardLines(root);
  const line = lines.find(({ text }) => text === 'Then stay on it.')!;
  const edit = { id: line.id, was: line.text, to: 'Stay on it.', note: '' };
  const gone = { ...edit, id: 'gone', was: 'No line says this.' };
  const { files, left } = applyEdits(root, [edit, gone, { ...edit, note: 'Give Venn one more line here.' }]);
  assert.match(files.get(line.file)!, /'Venn', 'Stay on it\.'/);
  assert.deepEqual(
    left.map(({ why }) => why),
    ['the game no longer says this', 'it has a note'],
  );
  const places = lines.filter(({ text }) => text === 'Unavailable');
  assert.ok(places.length > 1 && places.every(({ id }) => id === places[0]!.id), 'the same words are one edit');
  const all = applyEdits(root, [{ id: places[0]!.id, was: 'Unavailable', to: 'Not ready', note: '' }]);
  assert.deepEqual(all.left, []);
  for (const { file, place } of places) assert.equal(wordsOf(file, all.files.get(file)!)[place]!.text, 'Not ready');
});

test('an edit is told what it breaks, loses or cannot be said in time', () => {
  const line = {
    id: 'a',
    file: script,
    place: 0,
    line: 1,
    text: 'Go to {} now.',
    kind: 'line',
    area: '',
    part: '',
  } as const;
  const told = (to: string, seconds = 2) => remarksOn({ ...line, seconds }, to, [], 10);
  assert.deepEqual(told('Get to {} now.'), []);
  assert.match(told('Get out now.').join(), /Keep each \{\}/);
  assert.match(remarksOn({ ...line, text: 'I’m {commander}.' }, 'I’m {call}.', [], 10).join(), /Keep each/);
  assert.match(told('Get yourself over to {} now.').join(), /more time/);
  assert.match(told('Go to {} — now.').join(), /A dash/);
  assert.match(told('').join(), /take this line out/);
  assert.match(told('Go to {} now. Run and never look back!').join(), /a bark holds 5/, 'a shout, once it ends as one');
  assert.deepEqual(remarksOn({ ...line, kind: 'bark', text: 'Run!' }, 'Run now, and do not look back.', [], 10), []);
  assert.equal(tidy(' Don\'t  say "go". '), 'Don’t say “go”.');
});
