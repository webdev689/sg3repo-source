import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openCompanyDoor } from '../../../shared/rooms/companyDoor.ts';
import { MISSION_WASM, ROOM_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { companyFrom, loadFieldRules } from '../rules/company.ts';
import { missionFrom } from '../rules/mission.ts';
import { OPTIONS } from './deploymentForTests.ts';
import { DirectorView } from './directorView.ts';
import { together } from './sharedPlay.ts';

test('the release module has no inspector and is refused when developer exports are expected', () => {
  assert.equal(missionFrom(MISSION_WASM).director, undefined);
  assert.equal(companyFrom(MISSION_WASM).director, undefined);
  assert.throws(() => missionFrom(MISSION_WASM, true), /lacks function mission_director/);
  assert.throws(() => companyFrom(MISSION_WASM, true), /lacks function company_director/);
});

test('a regular Company deployment loads mission.wasm once and uses separate rules memory', async (t) => {
  const bytes = new Uint8Array(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
  const served = t.mock.method(globalThis, 'fetch', (url: URL) => {
    assert.ok(url.pathname.endsWith('/generated/wasm/mission.wasm'));
    return Promise.resolve(new Response(bytes, { headers: { 'Content-Type': 'application/wasm' } }));
  });
  const [solo, shared] = await loadFieldRules(true);
  assert.ok(shared);
  assert.equal(served.mock.callCount(), 1);
  solo.make(null, OPTIONS, 42);
  assert.ok(solo.state());
  assert.equal(shared.state(), null);
  assert.equal(shared.director, undefined);
  assert.equal(solo.director, undefined);
});

test('a missing or incompatible inspector leaves regular solo and Company deployments available', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const bytes = new Uint8Array(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
  let missing = true;
  const served = t.mock.method(globalThis, 'fetch', (url: URL) => {
    if (url.pathname.endsWith('/director.wasm') && missing) return Promise.reject(new TypeError('missing director'));
    return Promise.resolve(new Response(bytes, { headers: { 'Content-Type': 'application/wasm' } }));
  });
  for (const company of [false, true]) {
    const [solo, shared] = await new DirectorView().rules(company);
    assert.equal(solo.director, undefined);
    assert.equal(!!shared, company);
    assert.equal(shared?.director, undefined);
    missing = false;
  }
  assert.equal(warn.mock.callCount(), 2);
  assert.equal(served.mock.callCount(), 4);
});

const path = process.env.STARGRIM_DIRECTOR_WASM;
if (path)
  test('the inspector reads a solo run and one of two Company pages without changing turns or the normal view', async (t) => {
    const { alone, askedMission, groundOf } = await import('./deployment.ts');
    const bytes = new Uint8Array(readFileSync(path));
    const served = t.mock.method(globalThis, 'fetch', (url: URL) => {
      assert.ok(url.pathname.endsWith('/generated/wasm/director.wasm'));
      return Promise.resolve(new Response(bytes, { headers: { 'Content-Type': 'application/wasm' } }));
    });
    const [rules, guest] = await new DirectorView().rules(true);
    assert.ok(guest);
    const compiled = new WebAssembly.Module(bytes);
    assert.equal(served.mock.callCount(), 1);
    assert.throws(() => missionFrom(compiled), /exports function mission_director/);
    assert.throws(() => companyFrom(compiled), /exports function company_director/);
    assert.equal(rules.director!(), null);
    assert.equal(guest.director!(), null);

    const place = askedMission('?operation=open&at=juniper/sower-fen&level=2')!;
    const saved = { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Dorset' };
    const ground = groundOf(place, saved);
    const solo = alone(rules, place, saved);
    solo.land(ground, OPTIONS);
    const first = solo.director!();
    assert.ok(first && first.regions.length);
    assert.equal(first.pressure.length, 1);
    for (let i = 0; i < 600; i++) solo.tick({});
    const before = solo.state(),
      signature = rules.fingerprint();
    const later = solo.director!();
    assert.ok(later && later.limit > 0 && later.active <= later.limit);
    assert.deepEqual(solo.director!(), later);
    assert.equal(rules.fingerprint(), signature);
    assert.deepEqual(solo.state(), before);
    assert.equal('director' in before.sortie!, false);

    const seed = place.seed;
    const names = ['Kestrel', 'Ada'];
    const manifest = JSON.stringify({
      commanders: names.map((alias) => ({ saved: { ...saved, alias }, options: OPTIONS })),
      mates: [],
    });
    const room = openCompanyDoor(ROOM_WASM, ground, manifest, seed);
    assert.ok(room);
    const pages = [companyFrom(MISSION_WASM), guest];
    const start = {
      names,
      soldiers: [],
      number: 1,
      manifest,
      seed,
      ground: '',
      planned: { at: place.at!, kind: place.kind, level: place.level, drop: null, day: 20000, won: 0, cause: null },
    };
    const plays = pages.map((page, seat) => {
      const play = together(
        {
          lands() {
            page.join(ground, manifest, seed, seat);
            page.joined(0);
          },
          tick(input) {
            const turns = page.tick(input);
            if (turns.length) assert.equal(room.hear(seat, turns), 0);
          },
        },
        page,
        start,
        seat,
        null,
      );
      play.land(ground, OPTIONS);
      return play;
    });
    const [regular, inspector] = plays;
    assert.equal(regular!.director, undefined);
    for (let tick = 0; tick < 600; tick++) {
      room.tick();
      const news = room.news();
      if (news.length) for (const page of pages) assert.ok(page.hear(news));
      for (const play of plays) play.tick({});
      if (tick % 30 === 0) {
        const snapshot = inspector!.director!();
        assert.ok(snapshot && snapshot.regions.length);
        assert.deepEqual(snapshot.pressure.map(({ seat }) => seat).sort(), [0, 1]);
        assert.ok(snapshot.groups.every((group) => group.count > 0 && Number.isFinite(group.toX + group.toZ)));
      }
    }
    const [one, two] = pages.map((page) => page.state()!);
    assert.deepEqual(one!.host, two!.host);
    assert.equal(one!.sortie!.t, two!.sortie!.t);
    assert.equal('director' in one!.sortie!, false);
    assert.equal('director' in two!.sortie!, false);
  });
else
  test('one diagnostic deployment alone and alongside a release Company page', {
    skip: 'needs STARGRIM_DIRECTOR_WASM',
  });
