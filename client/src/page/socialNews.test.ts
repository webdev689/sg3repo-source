import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missionNames } from '../platform/warWords.ts';
import { difficulties } from '../platform/difficulty.ts';
import { symbol } from './pauseInventory.ts';
import { badge } from './unionArt.ts';
import { paintPlayerNews, playerPanel } from './socialNews.ts';

test('incoming requests use the Social symbols, public names and the route to the right screen', () => {
  const invite = playerPanel({ kind: 'social', requests: [{ action: 'company', name: 'Rey<&"' }] });
  assert.ok(invite.includes(symbol(1)));
  assert.match(invite, /Rey&lt;&amp;&quot;/);
  assert.match(invite, /Pause → Social/);
  assert.doesNotMatch(invite, /<button|tabindex/);
  const interest = playerPanel({ kind: 'social', requests: [{ action: 'volunteer', name: 'Harrow' }] });
  assert.match(interest, /Sol Relay → Group Finder/);
  const sigil = { base: 5, mark: 11, tint: 1 };
  const union = playerPanel({ kind: 'union', tag: 'SOL', house: 'Sol Watch', by: 'Ada', sigil });
  assert.ok(union.includes(badge(sigil)));
  assert.match(union, /Invited by Ada/);
  assert.match(union, /Social → Union hall/);
});

test('each mission uses briefing terms and a clock tick changes only the reading', () => {
  const ready = {
    kind: 'mission',
    phase: 'ready',
    mode: 'open',
    level: 3,
    site: 'High Kite',
    world: 'Kestrel',
    by: 'Harrow',
    hint: 'Go to a transmat pad to join.',
    seconds: 30,
  } as const;
  for (const mode of ['open', 'hold', 'expedition', 'conquest'] as const) {
    const panel = playerPanel({ ...ready, mode });
    assert.ok(panel.includes(missionNames[mode]));
    assert.ok(panel.includes(difficulties[ready.level]));
    assert.ok(panel.includes(symbol(12)));
    assert.match(panel, /High Kite, Kestrel/);
    assert.match(panel, /Harrow/);
  }
  const clock = { textContent: '30 s' };
  const line = { innerHTML: 'initial', querySelector: () => clock };
  paintPlayerNews(line as unknown as HTMLElement, { ...ready, seconds: 29 }, ready);
  assert.equal(clock.textContent, '29 s');
  assert.equal(line.innerHTML, 'initial');
  paintPlayerNews(line as unknown as HTMLElement, { ...ready, phase: 'departing', seconds: 3, hint: '' }, ready);
  assert.match(line.innerHTML, /Transmat/);
  assert.doesNotMatch(line.innerHTML, /Go to a transmat pad/);
});

test('the mark follows its sender through requests and orders and never attaches to the destination or Union', () => {
  const friend = { action: 'friend', name: 'Rey' } as const;
  const combined = playerPanel({ kind: 'social', requests: [friend, { ...friend, pilot: 'p7' }] });
  assert.equal(combined.match(/class="sgCore"/g)?.length, 1);
  assert.match(combined, /Rey · <sg-pilot><sg-call>Rey/);
  assert.doesNotMatch(playerPanel({ kind: 'social', requests: [{ ...friend, name: 'p7' }] }), /sgCore/);
  const house = playerPanel({ kind: 'union', tag: 'FIRE', house: 'Red Hand', by: 'Rey<&', pilot: 'p7' });
  assert.match(house, /<strong>Red Hand<\/strong>/);
  assert.match(house, /Invited by <sg-pilot><sg-call>Rey&lt;&amp;/);
  const call = {
    kind: 'mission',
    phase: 'ready',
    by: 'Rey',
    mode: 'open',
    site: 'High Kite',
    world: 'Kestrel',
    level: 3,
    seconds: 3,
    hint: '',
  } as const;
  const line = { innerHTML: '', querySelector: () => ({ textContent: '' }) };
  paintPlayerNews(line as unknown as HTMLElement, { ...call, pilot: 'p7' }, call);
  assert.match(line.innerHTML, /Led by <sg-pilot>/);
  assert.match(line.innerHTML, /<strong>High Kite, Kestrel<\/strong>/);
  paintPlayerNews(line as unknown as HTMLElement, call, { ...call, pilot: 'p7' });
  assert.doesNotMatch(line.innerHTML, /sgCore/);
});

test('two actions from one player print the name once and keep both request types', () => {
  const panel = playerPanel({
    kind: 'social',
    requests: [
      { action: 'company', name: 'Rey' },
      { action: 'friend', name: 'Rey' },
    ],
  });
  assert.equal(panel.match(/Rey/g)?.length, 1);
  assert.match(panel, /Company invitation · Friend request/);
  assert.match(panel, /<b>2<\/b>/);
});
