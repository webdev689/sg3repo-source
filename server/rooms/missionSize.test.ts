import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeGround } from '#ground';
import type { CompanyPage, SeenState } from '../../shared/rooms/companyForTests.ts';
import { FIELD_METRES, markOf, type Spot } from '../../shared/rooms/rally.ts';
import { warWith } from '../../shared/war/warForTests.ts';
import { FILES, HOLD, bound, pads } from './missionForTests.ts';

interface FieldState extends SeenState {
  readonly squad: {
    readonly me: number;
    readonly mates: readonly { readonly slot: number; readonly p: Spot & { readonly most: number } }[];
  };
  readonly sortie?: { readonly exit: Spot & { readonly phase: string } };
  readonly conquest?: { readonly exit: Spot & { readonly phase: string }; readonly posts: readonly Spot[] };
}
const read = (page: CompanyPage) => page.state() as FieldState;
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

// On this day at Breakwater both missions land beyond the old boundary and both exits are out there too.
// On the open mission the squad asks for the extraction pad itself, before it can be used.
const site = 'nacre/breakwater';
for (const kind of ['open', 'conquest'] as const)
  test(`four commanders agree on the outer ${kind} field after a late landing, full transfer and rejoin`, async () => {
    const { arrives, pass, wages, gone, restarts } = pads(
      {},
      {
        ben: { ...FILES.ben, pledge: 'Jovian' },
        cal: { ...FILES.ada, alias: 'Flint' },
        dee: { ...FILES.ada, alias: 'North' },
      },
    );
    const front =
      kind === 'open'
        ? warWith({ region: site, attacker: 'Lattice', defender: 'Jovian' })
        : warWith({ region: site, attacker: 'Jovian', defender: 'Dorset' });
    wages(front);
    const drop = kind === 'open' ? { x: -416, z: -512 } : null;
    const ada = await arrives('ada', { flight: { ...HOLD, at: site, kind, drop } }),
      ben = await arrives('ben'),
      cal = await arrives('cal'),
      dee = await arrives('dee');
    for (const page of [ada, ben, cal, dee]) page.says({ ready: true });
    pass(3.2);
    const start = ada.rally!.start!;
    assert.equal(start.planned.kind, kind);
    assert.deepEqual(start.planned.drop, drop);
    assert.deepEqual(
      start.soldiers.map(({ seat }) => seat),
      [0, 1, 2, 3],
    );
    ada.lands();
    cal.lands();
    dee.says(bound(start.number));
    // A loading page gets nothing. A mismatch can request the full field three times, never a fourth.
    ben.says(bound(start.number));
    pass(0.1);
    assert.equal(ben.sent, undefined);
    const made = makeGround(start.planned)!;
    assert.equal(markOf(made), start.ground);
    const packets = () => ben.sizes.filter((size) => size >= made.land.length + made.orders.length).length;
    for (let turn = 1; turn <= 4; turn++) {
      ben.says({ down: { mission: start.number, ground: `different-${turn}`, from: 0 } });
      pass(0.1);
      assert.equal(packets(), Math.min(3, turn));
      assert.deepEqual(ben.sent, made);
    }
    const header = new DataView(made.land.buffer, made.land.byteOffset);
    const metres = (offset: number) => header.getInt32(offset, true) / 1000;
    assert.deepEqual([metres(12), header.getInt32(16, true), header.getInt32(20, true)], [2, 501, 501]);
    const centre = { x: metres(4) + FIELD_METRES / 2, z: metres(8) + FIELD_METRES / 2 };
    ben.lands(ben.sent);
    // Dee is still loading when the landing wait expires. The others must already be running.
    pass(11, () => ({ interact: true }));
    const initial = read(ada);
    assert.ok(initial.t > 0);
    const exit = (initial.sortie ?? initial.conquest)!.exit;
    assert.ok(apart(initial.p, centre) > 400 && apart(exit, centre) > 400);
    assert.equal(exit.phase, 'locked');
    if (drop) assert.ok(apart(initial.p, exit) < 0.1);
    else assert.equal(initial.conquest!.posts.length, 5);
    dee.lands();
    pass(0.5);
    gone(ben);
    const walk = (page: CompanyPage) => (page === ada ? { look: [Math.PI / 2, 0], z: 1 } : {});
    pass(3, walk);
    const back = await arrives('ben');
    pass(0.1);
    assert.equal(back.rally!.start!.ground, start.ground);
    back.lands();
    pass(2, walk);
    pass(0.5);
    const pages = [ada, back, cal, dee],
      states = pages.map(read);
    assert.deepEqual(
      states.map(({ squad }) => squad.me),
      [0, 1, 2, 3],
    );
    assert.ok(apart(initial.p, states[0]!.p) > 5);
    for (const state of states) {
      assert.ok(apart(state.p, centre) > 400);
      assert.ok(Math.abs(state.t - states[0]!.t) < 0.05);
      assert.deepEqual((state.sortie ?? state.conquest)!.exit, exit);
      assert.deepEqual(state.conquest?.posts, states[0]!.conquest?.posts);
      assert.equal(state.squad.mates.length, 3);
      for (const mate of state.squad.mates) assert.ok(apart(mate.p, states[mate.slot]!.p) < 0.05);
    }
    for (const page of pages) {
      assert.equal(page.closed, null);
      assert.equal(page.sent, undefined);
    }
    assert.equal(restarts.count, 0);
  });
