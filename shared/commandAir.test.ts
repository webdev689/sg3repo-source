import { test } from 'node:test';
import { createAir, type AirPeer, type AirFrame, type AirRequest } from './commandAir.ts';
function checkAir() {
  const { CommandAir } = createAir();
  let checks = 0;
  const verify = (pass: unknown, why: string) => {
    if (!pass) throw Error(why);
    checks++;
  };
  const voss = { id: 'p10', name: 'Voss', gap: 3, seen: 3, sector: 'east' };
  const glass = { ...voss, id: 'p11', name: 'GlassBolt', gap: 4, seen: 6 };
  const air = new CommandAir();
  const read = (time: number, peers: AirPeer[] = [voss, glass], request?: AirRequest, flags: Partial<AirFrame> = {}) =>
    air.step({ time, peers, ...flags }, request);
  verify(read(0)?.count === 3, 'first hand');
  verify(!read(0) && !read(1), 'spacing');
  const more = read(1.5);
  verify(more?.topic === 'correction' && more.count === 6 && more.replyTo === voss.id, 'second viewpoint');
  verify(!read(4.5), 'no oscillation');
  verify(read(6.6)?.topic === 'proposal', 'response to correction');
  verify(read(8.5, [voss, glass], 'push', { target: glass.id })?.topic === 'challenge', 'overextension');
  verify(read(10.5, [voss, glass], undefined, { down: 1 })?.urgent, 'interrupt');
  verify(!read(12, [voss, glass], 'quiet') && !read(15, [voss, glass], undefined, { escape: 2 }), 'silence');
  read(16, [voss, glass], 'resume');
  verify(read(17, [voss, glass], undefined, { escape: 2 })?.topic === 'evac', 'evac after resume');
  air.reset();
  const far = { id: 'p42', name: 'Ash', gap: 17 };
  verify(read(20, [far], 'regroup')?.topic === 'readback', 'readback');
  verify(!read(21, [far]), 'no premature completion');
  verify(read(23, [{ ...far, gap: 6 }])?.topic === 'complete', 'measured completion');
  verify(read(25, [far], 'cover')?.topic === 'readback', 'cover');
  verify(read(36, [far])?.topic === 'unconfirmed', 'no fabricated firing');
  verify(
    !read(37, [
      { ...glass, human: true },
      { ...voss, muted: true },
    ]),
    'takeover and mute',
  );
  verify(
    !read(40, [
      { ...glass, gap: 44 },
      { ...voss, health: 0 },
    ]),
    'range and life',
  );
  verify(!read(43, [voss, voss]), 'ambiguous seat');
  verify(!read(49, [voss], undefined, { occupied: true }), 'priority');
  verify(read(50, [voss])?.topic === 'contact', 'new event');
  verify(read(54, [{ ...voss, seen: 1 }])?.topic === 'correction', 'self correction');
  verify(read(58, [{ ...voss, seen: 0 }])?.topic === 'lost', 'limited negative');
  verify(!read(62, [voss], undefined, { cold: true }), 'clear');
  verify(!read(1, [{ ...voss, seen: 0 }]), 'rewind forgets');
  verify(!read(5, [{ ...voss, sector: '<img>' }]), 'invalid bearing');
  const full = new CommandAir();
  let count = 0;
  for (let n = 0; n < 1200; n++) {
    if (full.step({ time: n / 60, peers: [voss, glass] }, 'report')) count++;
  }
  verify(count <= 7, 'radio flood');
  for (let i = 0; i < 500; i++) {
    const peer = { ...voss, id: 'p' + i, name: 'Wing' + i, gap: i % 30 };
    const original = JSON.stringify(peer);
    const result = new CommandAir().step({ time: 0, peers: [peer] });
    verify(result?.id === peer.id && result.count === 3 && result.sector === 'east', 'identity');
    verify(JSON.stringify(peer) === original, 'read only');
    verify(JSON.stringify(result) === JSON.stringify(new CommandAir().step({ time: 0, peers: [peer] })), 'stable');
  }
  return { checks, count };
}
test('limited observations, correction, interruption, durable quiet and acknowledgements for the full roster', () => {
  checkAir();
});

test('a second commander answers with a separate shot, never a guessed count', () => {
  const radio = new (createAir().CommandAir)();
  const one = { id: 'p19', name: 'Ash', gap: 4 };
  const two = { id: 'p20', name: 'Mori', gap: 7 };
  const first = radio.step({ time: 1, peers: [{ ...one, hit: 'north' }, two] });
  if (first?.topic !== 'hit') throw Error('missing confirmation');
  if (radio.step({ time: 4.5, peers: [one, two] })) throw Error('no evidence of a second shot');
  const next = radio.step({ time: 5, peers: [one, { ...two, hit: 'south' }] });
  if (next?.id !== two.id || next.replyTo !== one.id || next.count !== undefined || next.sector !== 'south')
    throw Error('independent bearing');
  const why = radio.step({ time: 7, peers: [one, two] }, 'why');
  if (!why?.text.includes('south')) throw Error('forgot reason');
});
