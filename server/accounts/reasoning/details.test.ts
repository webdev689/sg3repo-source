import assert from 'node:assert/strict';
import { test } from 'node:test';
import { converse, notebook, exchange, validNotebook, type Notebook } from '../commandOpen.ts';
function say(page: Notebook, line: string, day = 3) {
  const reply = converse(page, 227, day, line);
  const saved: unknown = JSON.parse(JSON.stringify(page));
  assert.ok(validNotebook(saved), line);
  assert.ok(Buffer.byteLength(JSON.stringify(saved)) < 16001);
  return reply.text;
}
test('an adjective in a compound noun, function and maker are independently accessible', () => {
  const page = notebook();
  say(page, 'A broncan is a copper spoon that stirs gravy.');
  assert.match(say(page, 'What is it made of again?'), /copper/);
  assert.match(say(page, 'If I bought a broncan, what would I use it for?'), /stir gravy/);
  say(page, 'Lin invented the broncan.');
  assert.match(say(page, 'Who made it?'), /Lin/);
  say(page, 'Actually, Rem invented the broncan.');
  assert.match(say(page, 'Who made it?'), /Rem/);
  assert.doesNotMatch(say(page, 'Who made it?'), /Lin/);
  assert.match(say(page, 'How old is Rem?'), /don’t know/);
  const peer = notebook();
  exchange(page, peer, 227, 16, 4);
  assert.ok(!peer.details);
  assert.ok(!JSON.stringify(peer).includes('rem'));
  assert.equal(converse(page, 227, 4, 'forget me').kind, 'forgot');
  assert.deepEqual(page, { ...notebook(), pilot: 227, day: 4 });
});
test('private definitions can support a role analogy and an indirect description', () => {
  const page = notebook();
  say(page, 'A nolf is a wooden fan for drying mugs.');
  say(page, 'A snoff is a brush you use to clean a mirror.');
  assert.match(say(page, 'What is a snoff?'), /clean a mirror/);
  assert.match(say(page, 'A nolf is to a wooden fan as a snoff is to what?'), /^Brush\./);
  assert.match(say(page, 'What should I pick to dry mugs?'), /nolf/i);
  assert.equal(page.facts.facts.length, 0);
  assert.equal(exchange(page, notebook(), 227, 228, 4), false);
});
test('changing a detail, ambiguity, time travel and malformed values', () => {
  const page = notebook();
  say(page, 'The beacon is painted blue.');
  say(page, 'Now the beacon is red.');
  assert.match(say(page, 'What color is it?'), /red/);
  const before = JSON.stringify(page);
  for (const line of ['My password is purple', 'My phone number is 5551212', 'Email me at pilot@example.org']) {
    assert.equal(converse(page, 227, 4, line).kind, 'private');
    assert.equal(JSON.stringify(page), before);
  }
  assert.equal(converse(page, 227, 2, 'clear our memory').kind, 'unknown');
  assert.equal(JSON.stringify(page), before);
  const future = structuredClone(page);
  future.details!.rows[0]![3] = 5;
  assert.ok(!validNotebook(future));
  assert.ok(!validNotebook({ ...page, details: { ...page.details, unexpected: 'field' } }));
  assert.ok(!validNotebook({ ...page, details: { ...page.details, rows: [['radio', 'maker', 'my name', 3]] } }));
});
test('a bounded detail index coexists with R10, spatial and story claims under churn', () => {
  const page = notebook();
  for (let i = 0; i < 60; i++) {
    const tag = 'glimm' + String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26));
    say(page, 'A ' + tag + ' is a copper spoon for heating stew.');
    say(page, 'The ' + tag + ' is in the blue locker.');
    say(page, 'A ' + tag + ' can steer submarines.');
    say(page, 'The ' + tag + ' needs power.');
  }
  say(page, 'Tell me a story about a sailor.');
  assert.ok(page.details!.rows.length <= 32 && page.details!.rows.length > 0);
  assert.equal(page.mechanisms!.rows.length, 24);
  assert.equal(page.facts.facts.length, 48);
  assert.ok(page.extra11?.play.active);
});
