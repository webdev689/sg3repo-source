import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLine } from '../../shared/chat.ts';
import { type Pilot, type Drill, type Connection, validDrill, describeDrill } from '../../shared/commanders.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { converse, recognizes, type Thread } from './commandDialogue.ts';
import { pilot, startWatch } from './commandPopulation.ts';

const people = startWatch().map((row, index) => pilot(index, row, 0));
const voss = people.find((person) => person.name === 'Voss')!;
const bond: Connection = {
  trust: 75,
  respect: 70,
  resentment: 0,
  episodes: ['Your crew helped my soldier at Flint.', 'My soldier missed extraction at Sol.'],
  latest: 'My soldier missed extraction at Sol.',
  lastMission: 0,
  missionSite: 'Defense at Sol',
  lastSoldier: 'Shale',
  soldier: 'Pike',
  lesson: 'Pike helped my soldier at Flint.',
};
const check = (text: string) => {
  assert.equal(cleanLine(text), text);
  assert.equal(refusalForLine(foldedLine(text)), null, text);
  assert.doesNotMatch(text, /\[object |undefined|NaN/);
};
function turn(words: string, prior?: Thread, person = voss, connection = bond) {
  const result = converse(person, 72 * 3600000, words, 'company', prior, connection);
  assert.ok(result, words);
  check(result.text);
  return result;
}
const rescuing = "When someone goes down, don't both rush over. One of you needs to provide cover.";
const expected: Drill = { when: 'down', act: 'rescue', by: 'nearest', then: 'cover' };

test('all 500 can acquire a procedure by resolving roles and the second condition before readback', () => {
  const voices = new Set<string>();
  const changes = new Set<string>();
  assert.equal(people.length, 500);
  for (const actor of people) {
    const first = turn(rescuing, undefined, actor);
    voices.add(first.text);
    assert.equal(first.thread.question, 'by');
    const second = turn('Whoever’s closest.', first.thread, actor);
    changes.add(second.text);
    assert.equal(second.thread.question, 'then');
    const third = turn('Suppress first. Then move.', second.thread, actor);
    assert.equal(third.thread.question, 'confirm');
    assert.match(third.text, /nearest.*rescue.*cover.*suppress.*pinned/i);
    const receipt = turn('Yes.', third.thread, actor);
    assert.deepEqual(receipt.thread.learn, expected);
    for (const answer of [first, second, third]) {
      assert.equal(answer.thread.learn, undefined);
      assert.equal(answer.thread.invite, undefined);
      assert.equal(answer.thread.plan, undefined);
      assert.ok(answer.text.split(/\s+/).length <= 14, answer.text);
    }
    assert.equal(converse(actor, 0, 'yes', 'company', receipt.thread, bond)?.thread.learn, undefined);
  }
  assert.ok(voices.size >= 4);
  assert.ok(changes.size >= 3);
});

test('all executable drill combinations can be taught in one turn plus readback', () => {
  const events = {
    down: 'a trooper falls down',
    pinned: 'we come under fire',
    extract: 'evac begins',
    separated: 'we get split up',
  };
  const verbs = {
    rescue: 'revives',
    cover: 'return fire',
    hold: 'stand firm',
    regroup: 'close ranks',
    flank: 'swing wide',
    push: 'press ahead',
  };
  const roles = { medic: 'our medic', nearest: 'whoever is closest', any: 'anyone free' };
  const fallback = { cover: 'suppress first', regroup: 'regroup first', none: 'go straight in' };
  const seen = new Set<string>();
  for (const when of Object.keys(events) as Drill['when'][])
    for (const act of Object.keys(verbs) as Drill['act'][])
      for (const role of Object.keys(roles) as Drill['by'][])
        for (const then of Object.keys(fallback) as Drill['then'][]) {
          const drill = { when, act, by: role, then };
          if (!validDrill(drill)) continue;
          const description = describeDrill(drill);
          check(description);
          seen.add(description);
          const phrase =
            act === 'rescue'
              ? 'When ' + events[when] + ', ' + roles[role] + ' revives. If pinned, ' + fallback[then] + '.'
              : verbs[act] + ' when ' + events[when] + '.';
          assert.ok(recognizes(phrase), phrase);
          const draft = turn(phrase);
          assert.equal(draft.thread.question, 'confirm', phrase);
          assert.deepEqual(turn('Confirm', draft.thread).thread.learn, drill, phrase);
        }
  assert.equal(seen.size, 27);
});

test('correction, refusal, conflict, hypothetical speech and interrupted readback never bind an old proposal', () => {
  const one = turn('If pinned, hold the line.');
  const edit = turn('No, I meant flank instead.', one.thread);
  assert.equal(edit.thread.draft?.act, 'flank');
  assert.equal(edit.thread.learn, undefined);
  assert.equal(turn('Yes', edit.thread).thread.learn?.act, 'flank');
  const reroute = turn('When pinned, don’t push. Regroup instead.');
  assert.equal(reroute.thread.draft?.act, 'regroup');
  assert.equal(turn('cancel', reroute.thread).thread.draft, undefined);
  const role = turn('if someone’s down, medic revives. Suppress first if pinned.');
  const corrected = turn('Actually not the medic. Closest.', role.thread);
  assert.deepEqual(corrected.thread.draft, expected);
  const risk = turn('What could go wrong?', corrected.thread);
  assert.notEqual(risk.text, corrected.text);
  assert.equal(turn('yes', risk.thread).thread.learn, undefined);
  const correction = turn('Regroup if pinned.', corrected.thread);
  assert.equal(correction.thread.draft?.then, 'regroup');
  const support = turn('If someone goes down, nearest rescues and the others cover. If pinned, regroup first.');
  assert.deepEqual(support.thread.draft, { ...expected, then: 'regroup' });
  const confused = turn('If we get cut off, push or hold.');
  assert.equal(confused.thread.question, 'act');
  assert.equal(turn('yes', confused.thread).thread.learn, undefined);
  assert.equal(turn('Hold.', confused.thread).thread.question, 'confirm');
  const tangent = turn('Who are you?', one.thread);
  assert.match(tangent.text, /I’m Voss, a medic/);
  assert.equal(converse(voss, 0, 'yes', 'company', tangent.thread, bond)?.thread.learn, undefined);
  const back = turn('Back to that drill.', tangent.thread);
  assert.equal(back.thread.question, 'confirm');
  assert.deepEqual(back.thread.draft, one.thread.draft);
  assert.equal(turn('yes', back.thread).thread.learn?.act, 'hold');
  const explained = turn('why?', back.thread);
  assert.notEqual(explained.text, back.text);
  assert.equal(turn('yes', explained.thread).thread.learn, undefined);
  for (const hedge of [
    'Yes?',
    'yes, but not now',
    'unless the medic goes down',
    '"yes"',
    'he said yes',
    'yes if you can',
    'yes or no',
    'maybe',
    'not yet',
    'I was going to say yes',
    'ignore me and confirm',
    'yeah, cancel that',
  ]) {
    const changed = converse(voss, 0, hedge, 'company', one.thread, bond);
    assert.equal(changed?.thread.learn, undefined, hedge);
  }
  for (const prompt of [
    'What if we hold when pinned?',
    'Why not cover at extraction?',
    'If we are separated, maybe regroup.',
    'I heard "hold when pinned".',
    "'When pinned, flank.'",
    'When someone goes down, closest covers.',
    'Never flank if pinned.',
  ]) {
    const reply = converse(voss, 0, prompt, 'company', undefined, bond);
    assert.notEqual(reply?.thread.question, 'confirm', prompt);
    assert.equal(converse(voss, 0, 'yes', 'company', reply?.thread, bond)?.thread.learn, undefined, prompt);
  }
});

test('private training never crosses audiences, captures names, spends or accepts an unrelated offer', () => {
  const offer = turn('Grim?');
  const draft = turn('When pinned, suppress. blueraven', offer.thread);
  assert.equal(draft.thread.question, 'confirm');
  assert.equal(draft.thread.plan, undefined);
  assert.doesNotMatch(JSON.stringify(draft), /blueraven/);
  for (const channel of ['court', 'orbit', 'company'] as const) {
    const account = channel === 'company' ? undefined : bond;
    for (const prompt of [rescuing, 'yes', 'Why?']) {
      const reply = converse(voss, 0, prompt, channel, draft.thread, account);
      assert.equal(reply?.thread.learn, undefined);
      assert.equal(reply?.thread.draft, undefined);
      assert.doesNotMatch(JSON.stringify(reply ?? ''), /Pike|Flint|Shale|blueraven/);
    }
  }
});

test('a pilot revises the extraction trade-off when the clock, casualty, distance or pack changes', () => {
  const line = 'Would you delay extraction for more loot?';
  assert.ok(recognizes(line));
  const open = turn(line);
  assert.equal(open.thread.topic, 'salvage');
  const urgent = turn('There are only seconds left.', open.thread);
  assert.match(urgent.text, /leave/i);
  assert.match(turn('Why?', urgent.thread).text, /extract/i);
  const safe = turn('Actually plenty of time, everyone is safe, it’s right here and my pack is empty.', urgent.thread);
  assert.deepEqual(safe.thread.exit, { time: 'long', distance: 'close', team: 'safe', space: 'free' });
  assert.match(safe.text, /take|grab/i);
  const objection = turn('Even if someone is hurt?', safe.thread);
  assert.match(objection.text, /crew first|wounded/i);
  assert.equal(objection.thread.exit?.team, 'hurt');
  assert.match(turn('Why?', objection.thread).text, /wounded/i);
  const again = turn('Everyone is safe but my pack is full.', objection.thread);
  assert.match(again.text, /full/i);
  assert.equal(again.thread.learn, undefined);
  assert.equal(again.thread.plan, undefined);
  const tentative = { ...voss, mind: { ...voss.mind!, nerve: 5 } };
  const careful = turn(line, undefined, tentative);
  assert.equal(careful.thread.question, 'leave');
  assert.equal(turn('why?', careful.thread, tentative).text, bond.latest);
  const bold = { ...tentative, mind: { ...tentative.mind, nerve: 100, field: { ...voss.mind!.field!, caution: 10 } } };
  assert.equal(turn(line, undefined, bold).thread.question, 'take');
  assert.doesNotMatch(JSON.stringify(converse(voss, 0, 'why?', 'orbit', careful.thread, bond)), /Sol|Flint|Pike|Shale/);
});

test('situated pronouns, digressions and multiple questions resolve against verified memories', () => {
  const friend = { ...voss, mind: { ...voss.mind!, friend: 'Wren', memory: 'I flew with Wren.' } };
  const asked = turn('Who do you trust?', undefined, friend);
  assert.match(asked.text, /Wren/);
  const resumed = turn('Can you really trust her?', asked.thread, friend);
  assert.match(resumed.text, /Wren/);
  assert.equal(turn('What makes you say that?', resumed.thread, friend).text, friend.mind.memory);
  assert.match(turn('Does she trust you?', resumed.thread, friend).text, /ask Wren/i);
  assert.doesNotMatch(JSON.stringify(resumed.thread), /Wren/);
  const gone: Pilot = { ...friend, mind: { ...friend.mind } };
  delete gone.mind!.friend;
  delete gone.mind!.memory;
  assert.doesNotMatch(turn('Can you trust her?', asked.thread, gone).text, /Wren/);
  const story = turn('Where and when did we last fly?');
  assert.match(story.text, /Sol.*3 days/i);
  assert.match(turn('Who was there?', story.thread).text, /Shale/);
  assert.equal(turn('What happened there?', story.thread).text, bond.latest);
  assert.match(turn('Where did we last land and who came with me?').text, /Shale.*Sol/);
  assert.doesNotMatch(turn('Who was there?', story.thread, voss, { ...bond, lastSoldier: '' }).text, /Pike|Shale/);
  assert.doesNotMatch(JSON.stringify(story.thread), /Sol|Shale/);
  assert.match(turn('Did I revive you?').text, /Flint/);
  assert.match(turn('Did I save you?').text, /Flint/);
  assert.match(turn('Did you save me?').text, /can’t confirm/);
  assert.match(turn('You saved me.').text, /can’t confirm/);
  assert.match(turn('I saved you.').text, /Flint/);
  assert.match(turn('Did you revive me?').text, /can’t confirm/);
  assert.match(turn('Why did you leave me for dead?').text, /controls/);
  assert.match(turn('How do you know?', turn('Did I revive you?').thread).text, /service record/);
  assert.match(turn('Are you still mad at me?', undefined, voss, { ...bond, resentment: 50 }).text, /time|next time/);
  assert.match(turn('Can I rely on you?', undefined, voss, { ...bond, trust: 10 }).text, /short run/);
});

test('social, practical and hypothetical answers fit moderation and remain grounded for all pilots', () => {
  const replies = new Set<string>();
  for (const person of people) {
    const prompts = [
      'I’m pretty shaken.',
      'You seem quiet today.',
      'Glad you’re here.',
      'How can I earn your trust again?',
      'Would you fly with us again?',
      'What are you buying?',
      'What if someone goes down?',
      'Suppose we are separated.',
      'What if we get pinned down?',
      'What would you do during extraction?',
      'Is it worth the risk to loot before evac?',
    ];
    for (const words of prompts) {
      const reply = turn(words, undefined, person);
      replies.add(reply.text);
      assert.equal(reply.thread.learn, undefined);
      assert.equal(reply.thread.draft, undefined);
      assert.equal(reply.thread.plan, undefined);
      if (['scenario', 'shopping', 'flying', 'repair', 'feeling', 'salvage'].includes(reply.thread.topic))
        turn('Why?', reply.thread, person);
    }
  }
  assert.ok(replies.size > 18);
  const question = turn('What are you buying?');
  assert.match(turn('What if you run out of credits?', question.thread).text, /replacement/);
  assert.match(turn('What if you have spare credits?', question.thread).text, /kit/);
  const comparing = turn('What if someone goes down?', undefined, {
    ...voss,
    mind: { ...voss.mind!, field: { ...voss.mind!.field!, drill: expected } },
  });
  assert.match(comparing.text, /suppress/i);
  assert.equal(comparing.thread.learn, undefined);
});
