import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import { gallery, galleryEvidence, shaftTop } from './shiftGalleries.ts';
import { examining, traceSites } from './traceSites.ts';
import { evidenceWall } from './shiftEvidence.ts';
import { lookout } from './shiftVistas.ts';
import { ShiftLog } from './expeditionLog.ts';
import { elevation } from './shiftStrata.ts';
import { deck, planExpedition, workplaces } from './expeditionPlan.ts';

const quiet: ExpeditionState = {
  t: 60,
  powered: true,
  recovered: false,
  opened: false,
  shortcut: false,
  use: null,
  warning: null,
  outcome: null,
  charge: null,
  finds: [],
  exit: { x: 0, z: 0, phase: 'locked', clock: 0, span: 0, radius: 6 },
};

function visit(seed: number, name: string) {
  const shift = planExpedition(seed, 1);
  const room = shift.rooms.find((r) => r.name === name)!;
  assert.ok(room, name);
  const log = new ShiftLog();
  const read = (t: number, p = room, updates: Partial<ExpeditionState> = {}) =>
    log.read(shift, { p, t, dead: false, expedition: { ...quiet, ...updates, t } });
  return { log, read, room, shift };
}

test('each service detour has its own local evidence, once per landing alongside the earlier clue', () => {
  for (const [seed, name, detail] of [
    [4, 'Sterilizer', /clip/i],
    [5, 'Blasting shelter', /lunch/i],
    [8, 'Fan house', /file/i],
    [9, 'Air plant', /clock/i],
    [15, 'Customs', /shoes/i],
    [130, 'Scrub room', /wristband/i],
  ] as const) {
    const { log, read, shift, room } = visit(seed, name);
    const first = shift.rooms.find((r) => r.name === workplaces[shift.site])!;
    assert.equal(read(60, first), null);
    assert.equal(read(61, first)?.who, first.name);
    assert.equal(read(68, first), null);
    assert.equal(read(69, { ...room, x: room.x + 7 }), null);
    const clue = read(70);
    assert.equal(clue?.who, name);
    assert.match(clue.text, detail);
    assert.equal(read(77), null);
    assert.equal(read(78, first), null);
    assert.equal(read(100), null);
    assert.equal(read(101), null, 'a gap in snapshots should not repeat the discovery');
    log.clear();
    assert.equal(read(60), null);
    assert.equal(read(61)?.who, name);
  }
});

test('a local observation yields immediately to a warning or recording and never queues behind it', () => {
  const { read, room } = visit(8, 'Fan house');
  const warning = { ...room, clock: 2 };
  assert.equal(read(60), null);
  assert.equal(read(61, room, { warning }), null);
  assert.equal(read(62, room, { use: { does: 'take', held: 0.1, seconds: 1 } }), null);
  assert.equal(read(63)?.who, room.name);
  assert.equal(read(64, room, { warning }), null);
  assert.equal(read(65), null);
  const other = visit(4, 'Sterilizer');
  const recovered = { recovered: true, exit: { ...quiet.exit, phase: 'ready' as const } };
  assert.equal(other.read(60, other.room, recovered), null);
  assert.equal(other.read(61, other.room, recovered)?.who, other.room.name);
  const opened = { ...recovered, opened: true };
  assert.match(other.read(62, other.room, opened)!.text, /belt/);
  assert.equal(other.read(69, other.room, opened), null);
});

test('a detour can stand alone and stays quiet while aiming, taking fire or hearing an order', () => {
  const { log, shift, room } = visit(46, 'Scrub room');
  assert.ok(!shift.rooms.some((r) => r.name === workplaces[shift.site]));
  const at = (t: number) => ({ t, p: room, expedition: { ...quiet, t }, dead: false });
  assert.equal(log.read(shift, at(60)), null);
  assert.equal(log.read(shift, { ...at(61), aim: 1 }), null);
  assert.equal(log.read(shift, { ...at(62), hurt: 0.8 }), null);
  assert.equal(log.read(shift, { ...at(63), note: { who: 'Dispatch', text: 'Wait.', born: 63, end: 64 } }), null);
  assert.equal(log.read(shift, at(64))?.who, room.name);
});

test('every district gives the squad a piece of Sol even when they leave the recorder sealed', () => {
  const documents = new Set<string>();
  const rolls = new Set<string>();
  for (let seed = 1; seed <= 27; seed++) {
    const plan = planExpedition(seed, 0);
    for (let level = 0; level < 5; level++) {
      const shift = planExpedition(seed, level);
      assert.equal(shift.district, plan.district);
      const log = new ShiftLog();
      const read = (t: number, changes: Partial<ExpeditionState>) =>
        log.read(shift, { dead: false, t, expedition: { ...quiet, ...changes, t } });
      assert.equal(read(12, { powered: false }), null);
      const document = read(13, {});
      assert.ok(document);
      assert.equal(document.channel, undefined);
      assert.match(document.who + ' ' + document.text, /Earth|Mars|Jupiter|Sol|Saturn|Venus|Mercury|Uranus/);
      const ready = { ...quiet.exit, phase: 'ready' as const };
      const roll = read(19, { recovered: true, exit: ready });
      assert.equal(roll?.who, 'Crew roll');
      assert.equal(roll.channel, undefined);
      for (const { who, text } of [document, roll]) {
        assert.ok(who.split(' ').length <= 3 && text.split(' ').length <= 12, text);
      }
      documents.add(document.text);
      rolls.add(roll.text);
      const leaving = { recovered: true, exit: { ...ready, phase: 'arriving' as const } };
      assert.equal(read(25, leaving)?.who, 'Entry pad');
      assert.equal(read(32, leaving), null);
    }
  }
  assert.equal(documents.size, 27);
  assert.equal(rolls.size, 27);
});

test('the same seed tells the same story after other landings, even with the crew roll copied at once', () => {
  const log = new ShiftLog();
  const page = (seed: number, level: number) => {
    const plan = planExpedition(seed, level);
    log.clear();
    const read = (t: number, changes: Partial<ExpeditionState>) =>
      log.read(plan, { dead: false, t, expedition: { ...quiet, ...changes, t } });
    const ready = { recovered: true, exit: { ...quiet.exit, phase: 'ready' as const } };
    assert.equal(read(9, { powered: false }), null);
    const sheet = read(10, ready);
    assert.ok(sheet && sheet.who !== 'Crew roll');
    const roll = read(16, ready);
    assert.equal(roll?.who, 'Crew roll');
    assert.equal(read(23, ready), null);
    return [plan.district, sheet.text, roll.text];
  };
  const played = Array.from({ length: 27 }, (_, i) => page(i + 1, 0));
  for (let i = 26; i >= 0; i--) assert.deepEqual(page(i + 1, 4), played[i]);
  for (const district of new Set(played.map(([name]) => name))) {
    const rows = played.filter(([name]) => name === district);
    assert.equal(rows.length, 3);
    assert.notEqual(rows[0]![1], rows[1]![1]);
    assert.notEqual(rows[0]![2], rows[1]![2]);
  }
});

test('only a quiet landing on the last platform reads the copy, once per visit to the Expedition', () => {
  const papers = new Set<string>();
  for (let seed = 1; seed <= 9; seed++) {
    const plan = planExpedition(seed, 1);
    const r = plan.rooms.find((r) => r.crossing)!;
    const top = r.crossing!.pads.at(-1)!;
    const height = deck + elevation(plan, r.z) + top.h;
    const log = new ShiftLog();
    const read = (t: number, y = height, aim = 0) =>
      log.read(plan, {
        t,
        aim,
        p: { ...top, motion: { kind: 'ground', height: y } },
        dead: false,
        expedition: { ...quiet, t },
      });
    assert.equal(read(60), null);
    assert.equal(read(61, height - top.h), null);
    assert.equal(read(62, height, 1), null);
    const note = read(63)!;
    papers.add(note.who);
    assert.equal(read(64), note);
    assert.equal(read(71), null);
    log.clear();
    assert.equal(read(73), null);
    assert.equal(read(74)?.text, note.text);
  }
  assert.equal(papers.size, 9);
});

test('two clear wall mounts per landing, readable from the right floor and facing the actual prop', () => {
  const recovered = new Set<string>();
  for (let seed = 1; seed <= 270; seed++) {
    const plan = planExpedition(seed, seed % 5);
    const sites = traceSites(plan);
    assert.deepEqual(
      sites.map((s) => s.type),
      ['trace', 'keepsake'],
      String(seed),
    );
    assert.notEqual(sites[0]!.room, sites[1]!.room);
    for (const s of sites) {
      assert.notEqual(s.side, lookout(s.room, plan));
      assert.notEqual(s.side, evidenceWall(s.room));
      assert.ok(!s.room.crossing);
      assert.ok(!s.room.opens.includes(s.side) || Math.abs(s.u) >= 7.7);
      const p = {
        x: s.x + s.nx * 2,
        z: s.z + s.nz * 2,
        yaw: Math.atan2(-s.nx, s.nz),
        motion: { kind: 'ground' as const, height: s.floor },
      };
      assert.equal(examining(plan, p), s);
      assert.equal(examining(plan, { ...p, yaw: p.yaw + Math.PI }), undefined);
      assert.equal(examining(plan, { ...p, pitch: 1.25 }), undefined);
      assert.equal(examining(plan, { ...p, motion: { kind: 'jump', height: s.floor } }), undefined);
      assert.equal(examining(plan, { ...p, motion: { kind: 'ground', height: s.floor + shaftTop } }), undefined);
      const log = new ShiftLog();
      const read = (t: number, paused = false) =>
        log.read(plan, { dead: false, p, paused, t, expedition: { ...quiet, t } });
      assert.equal(read(60), null);
      assert.equal(read(61, true), null);
      assert.equal(log.drain(), null);
      const caption = read(62);
      const paper = log.drain();
      assert.ok(caption && paper);
      assert.equal(paper.kind, s.type);
      assert.equal(paper.room, s.room.name);
      assert.equal(paper.text, caption.text);
      assert.equal(!!paper.print, s.type === 'trace');
      assert.equal(log.drain(), null);
      assert.equal(read(63), caption);
      assert.equal(log.drain(), null);
      assert.ok(caption.text.split(' ').length <= 12);
      recovered.add(paper.id);
    }
  }
  assert.equal(recovered.size, 12);
});

test('the folded letters belong to the upper locker, never the escape route below or a passing jump', () => {
  const letters = new Set<string>();
  for (let seed = 1; seed <= 9; seed++) {
    const plan = planExpedition(seed, 1);
    const room = plan.rooms.find((r) => r.form === 'court')!;
    const locker = galleryEvidence(room, plan);
    const deckLevel = deck + elevation(plan, room.z);
    const log = new ShiftLog();
    const read = (t: number, level: number, kind: 'ground' | 'jump' = 'ground', distance = 1.35) => {
      const p = {
        x: locker.x,
        z: locker.z + gallery(room, plan).approach * distance,
        motion: { kind, height: deckLevel + level },
      };
      log.read(plan, { dead: false, p, t, expedition: { ...quiet, t } });
      return log.drain();
    };
    assert.equal(read(60, 0), null);
    assert.equal(read(61, 0), null);
    assert.equal(read(62, shaftTop / 2), null);
    assert.equal(read(63, shaftTop, 'jump'), null);
    assert.equal(read(64, shaftTop, 'ground', 2.15), null);
    const paper = read(65, shaftTop);
    assert.equal(paper?.kind, 'letter');
    assert.equal(paper.room, room.name);
    assert.ok(paper.text.split(' ').length <= 12);
    assert.equal(read(72, shaftTop), null);
    letters.add(paper.text);
  }
  assert.equal(letters.size, 9);
});

test('concurrent squad events file in caption order, with no retroactive credit on a late join', () => {
  const log = new ShiftLog();
  const plan = planExpedition(12, 3);
  const tick = (t: number, done: boolean) => {
    const line = log.read(plan, {
      dead: false,
      t,
      expedition: { ...quiet, t, powered: done, recovered: done, opened: done },
    });
    const paper = log.drain();
    assert.equal(paper?.text, line?.text);
    return paper?.kind;
  };
  assert.equal(tick(12, false), undefined);
  assert.equal(tick(13, true), 'document');
  assert.equal(tick(19, true), 'roll');
  assert.equal(tick(25, true), 'recording');
  assert.equal(tick(32, true), undefined);
  log.clear();
  assert.equal(tick(14, true), undefined);
  assert.equal(tick(15, true), undefined);
});

test('cold freight dispatch leaves the first switch order to the mission display', () => {
  for (let seed = 1; seed <= 27; seed++) {
    const plan = planExpedition(seed, 3);
    const incident = { job: 1 as const, isolated: false, intake: false, spent: false };
    const log = new ShiftLog();
    const call = log.read(plan, { dead: false, t: 2, expedition: { ...quiet, t: 2, powered: false, incident } });
    if (call) assert.doesNotMatch(call.text, /relay|power up|head to|go to/i);
    assert.equal(log.drain(), null);
  }
});

test('watching a squadmate and tending a casualty cannot collect their discoveries', () => {
  const { log, shift, room } = visit(8, 'Fan house');
  const squad = {
    me: 0,
    charges: 2,
    given: 3,
    out: false,
    fall: null,
    hot: false,
    pointed: null,
    said: null,
    aid: null,
    mates: [],
  };
  const at = (t: number) => ({ t, dead: false, p: room, expedition: { ...quiet, t } });
  log.read(shift, at(50));
  assert.equal(log.read(shift, { ...at(51), squad: { ...squad, out: true } }), null);
  assert.equal(log.drain(), null);
  assert.equal(
    log.read(shift, { ...at(52), squad: { ...squad, aid: { does: 'revive', slot: 2, held: 1, seconds: 2 } } }),
    null,
  );
  assert.equal(log.drain(), null);
  assert.equal(log.read(shift, { ...at(53), squad })?.who, room.name);
  assert.equal(log.drain()?.kind, 'detail');
});

test('pausing through a document keeps it out of the book unless the player returns in time', () => {
  const plan = planExpedition(3, 2);
  for (const resume of [14, 20]) {
    const log = new ShiftLog();
    const read = (t: number, paused = false) => {
      log.read(plan, { t, paused, dead: false, expedition: { ...quiet, t, powered: t >= 13 } });
      return log.drain()?.kind;
    };
    assert.equal(read(12), undefined);
    assert.equal(read(13, true), undefined);
    assert.equal(read(resume), resume === 14 ? 'document' : undefined);
    assert.equal(read(resume + 1), undefined);
  }
});
