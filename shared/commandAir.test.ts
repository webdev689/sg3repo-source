import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CommandAir, type AirFrame, type AirPeer, type AirRequest } from './commandAir.ts';

const voss = { id: 'p10', name: 'Voss', gap: 3 };
const glass = { id: 'p11', name: 'GlassBolt', gap: 4 };
function radio() {
  const air = new CommandAir();
  const read = (time: number, peers: AirPeer[] = [voss, glass], request?: AirRequest, flags: Partial<AirFrame> = {}) =>
    air.step({ time, peers, ...flags }, request);
  return read;
}

test('nobody calls unasked, whatever happens to them', () => {
  const read = radio();
  const busy = [
    { ...voss, hit: 'north', firing: true },
    { ...glass, gap: 30, health: 9, helping: true },
  ];
  for (let n = 0; n < 7200; n++) assert.equal(read(n / 60, n % 400 < 200 ? busy : undefined), undefined);
});

test('an order is read back, then confirmed or doubted only by what is seen', () => {
  const read = radio();
  const far = { id: 'p42', name: 'Ash', gap: 17 };
  assert.equal(read(20, [far], 'regroup')?.topic, 'readback');
  assert.equal(read(21, [far]), undefined, 'no premature completion');
  assert.equal(read(23, [{ ...far, gap: 6 }])?.topic, 'complete');
  assert.equal(read(25, [far], 'cover')?.topic, 'readback');
  assert.equal(read(36, [far])?.topic, 'unconfirmed', 'no fabricated firing');
  assert.equal(read(38, [{ ...far, health: 20 }], 'push')?.topic, 'challenge');
  assert.equal(read(40, [far], 'hold')?.topic, 'readback');
  assert.equal(read(42, [far], 'cancel')?.topic, 'cancel');
  assert.equal(read(60, [far]), undefined, 'a cancelled order is not reported on');
});

test('an answer can be asked about, and quiet outlasts everything but resume', () => {
  const read = radio();
  assert.equal(read(1, undefined, 'report', { target: glass.id })?.id, glass.id);
  const why = read(3, undefined, 'why');
  assert.deepEqual([why?.id, why?.replyTo], [glass.id, glass.id]);
  assert.equal(read(5, undefined, 'copy')?.topic, 'copy');
  assert.equal(read(20, undefined, 'why')?.topic, 'clarify');
  assert.equal(read(22, undefined, 'quiet'), undefined);
  assert.equal(read(24, undefined, 'report'), undefined);
  assert.equal(read(26, undefined, 'resume'), undefined);
  assert.equal(read(28, undefined, 'report')?.topic, 'report');
});

test('only a living commander in range, unmuted and with a seat of their own, answers', () => {
  const mute: AirPeer[][] = [
    [{ ...voss, human: true }],
    [{ ...voss, away: true }],
    [{ ...voss, muted: true }],
    [{ ...voss, gap: 44 }],
    [{ ...voss, health: 0 }],
    [{ ...voss, name: '<img>' }],
    [voss, voss],
  ];
  for (const peers of mute) assert.equal(radio()(1, peers, 'report'), undefined);
  assert.equal(radio()(1, [voss], 'report', { occupied: true }), undefined);
  const read = radio();
  let count = 0;
  for (let n = 0; n < 1200; n++) if (read(n / 60, undefined, 'report')) count++;
  assert.ok(count > 1 && count <= 7, 'the radio cannot be flooded');
});

test('each commander answers as themselves, the same way each time', () => {
  for (let i = 0; i < 500; i++) {
    const peer = { id: 'p' + i, name: 'Wing' + i, gap: i % 30 };
    const first = radio()(0, [peer], 'hold');
    assert.equal(first?.id, peer.id);
    assert.deepEqual(radio()(0, [peer], 'hold'), first);
  }
});
