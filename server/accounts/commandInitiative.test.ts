import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanLine, readChatFeed } from '../../shared/chat.ts';
import { encodePlan } from '../../shared/commandPlan.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { accounts } from './accountsForTests.ts';
import { HOUR } from './limits.ts';
import { nameOf, startWatch, roll, type RecordOfService } from './commandPopulation.ts';
import { mind8 } from './commandCognition.ts';
import { initiativeCue, openRisk, reviewRisk } from './commandInitiative.ts';
import { inquiry } from './commandInquiry.ts';
const scene = 19,
  plan = encodePlan(63, scene, 5, 1);
function conflict(i: number, row: RecordOfService, h: number) {
  assert.ok(mind8.cognitionReport(i, row, h, { scene, plan, score: 87, source: (i + 499) % 500 }));
  assert.ok(mind8.cognitionTrial(i, row, h, { scene, plan, score: -72, injured: true }));
}
test('a pilot counts moves and runs as a person would', () => {
  const row = startWatch()[0]!;
  conflict(0, row, 504000);
  const feeling = { topic: 'reviewMood', depth: 1 } as const;
  assert.match(reviewRisk(0, row, 504000, 'why?', feeling, nameOf).text, / 1 recent move with/);
  const fresh = startWatch()[1]!;
  assert.ok(mind8.cognitionTrial(1, fresh, 504000, { scene, plan, score: 70 }));
  assert.doesNotMatch(reviewRisk(1, fresh, 504000, 'why?', feeling, nameOf).text, /recent move/);
});
test('500 private radio threads remain grounded through objections, condition changes, expiry and blocked names', () => {
  const h = 504000;
  for (const [id, row] of startWatch().entries()) {
    assert.equal(openRisk(id, row, h), undefined);
    conflict(id, row, h);
    const opening = openRisk(id, row, h)!;
    assert.match(opening.text, /contradicted/);
    const before = JSON.stringify(row);
    for (const line of [
      'why?',
      'who told you?',
      'how are you feeling?',
      'what if we are wounded?',
      'try cover then regroup',
      'yes',
      'no',
      'another option',
    ]) {
      assert.ok(inquiry(line, opening.thread), line);
      const reply = reviewRisk(id, row, h, line, opening.thread, nameOf);
      assert.equal(cleanLine(reply.text), reply.text);
      assert.equal(refusalForLine(foldedLine(reply.text)), null, reply.text);
      assert.ok(!reply.thread.learn && !reply.thread.draft && !reply.thread.invite);
      if (line === 'why?') assert.match(reply.text, /-72.*87/);
      if (line === 'who told you?') assert.equal(reply.thread.citation, 'p' + ((id + 499) % 500));
      if (line === 'what if we are wounded?') {
        assert.equal(reply.thread.finding?.value, 51);
        assert.equal(reviewRisk(id, row, h, 'actually, we are healthy', reply.thread).thread.finding?.value, 19);
      }
    }
    const hidden = reviewRisk(id, row, h, 'who told you?', opening.thread, () => undefined);
    assert.equal(hidden.thread.citation, undefined);
    assert.match(hidden.text, /private/);
    assert.match(reviewRisk(id, row, h + 505, 'why?', opening.thread).text, /aged out/);
    assert.equal(JSON.stringify(row), before);
  }
  assert.equal(initiativeCue('yes', { topic: 'instruction', depth: 1, draft: { when: 'down' } }), false);
  assert.equal(initiativeCue('who was it?', { topic: 'friend', depth: 1 }), false);
});

test('private Company poll initiates once, accepts follow-ups and cannot teach from a bare yes', async () => {
  const {
    clock,
    ask,
    named,
    rows,
    deps: { database },
  } = accounts();
  const h = 504000;
  clock.now = h * HOUR + 100;
  const token = await named('Ada');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const since = clock.now;
  const room = JSON.stringify(['attachment', id, [['p227', since]]]);
  let window = Math.ceil(since / 115000);
  while (roll(window + room.length) % 3 !== 0) window++;
  clock.now = window * 115000 + 1000;
  const fleet = startWatch();
  conflict(227, fleet[227]!, h);
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)')
    .bind(h, JSON.stringify(fleet))
    .run();
  await database
    .prepare("INSERT INTO command_duty(pilot,owner,automatic,since,until) VALUES('p227',?1,0,?2,?3)")
    .bind(id, since, clock.now + HOUR)
    .run();
  const read = async (extra: object = {}) => {
    const result = await ask('POST', '/v1/chat', { token, body: { channel: 'company', radio: true, ...extra } });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const feed = readChatFeed(result.body);
    assert.ok(feed);
    return feed;
  };
  await Promise.all([read(), read()]);
  const { scope, lines } = await read();
  assert.equal(lines.length, 1);
  assert.match(lines[0]!.text, /contradicted/);
  const say = async (text: string) => {
    clock.now += 7000;
    await read({ scope, text });
    clock.now += 8000;
    return (await read()).lines.at(-1)!.text;
  };
  assert.match(await say('Why?'), /-72.*87/);
  assert.match(await say('Who told you?'), /GlassBolt/);
  assert.match(await say('What if we are wounded?'), /projection/);
  assert.match(await say('Yes'), /teach me a drill/);
  assert.equal(await rows('command_conversations'), 0);
  await database
    .prepare(
      "INSERT INTO command_contacts(account_id,pilot,muted) VALUES(?1,'p226',1) ON CONFLICT(account_id,pilot) DO UPDATE SET muted=1",
    )
    .bind(id)
    .run();
  assert.ok(!(await read()).lines.some((line) => line.text.includes('GlassBolt')));
});
