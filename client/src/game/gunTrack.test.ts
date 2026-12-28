// Which sounds a gun is heard by, in the page's own list of them and in the real rules, and when the page is told.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  archetypesFor,
  FOUNDRY_MODELS,
  gunSounds,
  variantFor,
  type ArmoryChoice,
  type Foundry,
} from '../../../shared/armory.ts';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { PIECE } from '../mission/ordnance/clock.ts';
import { ART } from '../platform/art.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import { ofGun, SOUNDS, takesOf } from '../platform/soundSheet.ts';
import { missionFrom } from '../rules/mission.ts';
import { OPTIONS } from './deploymentForTests.ts';
import { alone, askedMission, groundOf } from './deployment.ts';
import { GunTrack } from './gunTrack.ts';
import { runAt, shellAt } from './shellForTests.ts';

/** Every gun there is to fit, in each cadence it comes in. */
const fits: ArmoryChoice[] = (Object.keys(FOUNDRY_MODELS) as Foundry[]).flatMap((foundry) =>
  [0, 2, 4, 6, 8].flatMap((first) =>
    archetypesFor(first).map((archetype) => ({
      ...{ foundry, variant: variantFor(first, archetype), archetype, sight: 0, tuning: {} },
    })),
  ),
);

test('every gun has a line of the sheet for its shot and its reload, no line is left over, and each recording is there', () => {
  const named = new Set(fits.flatMap((fit) => Object.values(gunSounds(fit))));
  const lines = Object.keys(SOUNDS).filter((name) => /^(?:fire|reload)[A-Z][a-z]+(?:\d|High|Burst)$/.test(name));
  assert.deepEqual([...named].sort(), lines.sort());
  assert.equal(lines.length, 100);
  const heard = new Set(
    Object.values(SOUNDS)
      .flatMap(takesOf)
      .filter((id) => ofGun(id)),
  );
  const listed = Object.keys(ART).filter((name) => ofGun(name));
  assert.deepEqual([...heard].sort(), listed.sort());
  assert.equal(listed.length, 363);
});

test('the rules name the shot and the reload of every gun as the page does', () => {
  const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
  const place = askedMission('?operation=hold&seed=7031&level=1')!;
  const ground = groundOf(place);
  const mercer = starfarerRecord(openingRecruit('Mercer', { seed: 5, points: 0, kills: 0 }), 'Mercer')!;
  for (const gun of fits) {
    const play = alone(missionFrom(module), place, { starter: gun.foundry }, [{ record: mercer, gun }]);
    play.land(ground, OPTIONS);
    const said = new Set<string>();
    for (let tick = 0; tick < 240 && said.size < 2; tick++) {
      play.tick(said.size ? { acts: ['reload'] } : { fire: true });
      for (const event of play.events())
        if (event.kind === 'fx' && /^(?:fire|reload)/.test(event.name)) said.add(event.name);
    }
    assert.deepEqual([...said], Object.values(gunSounds(gun)), `${gun.foundry} ${gun.variant} ${gun.archetype}`);
  }
});

test('the page is told once of each gun that comes into play: its own, the squad’s and the ordnance brought', () => {
  const track = new GunTrack();
  const told = (run: object) => {
    const names: string[] = [];
    track.follow(run, (said: ScoreCommand) => said.kind === 'guns' && names.push(...said.names));
    return names;
  };
  const claret = { foundry: 'Crimson', variant: 0, sight: 0 };
  const barrage = { foundry: 'Dorset', variant: 2, archetype: 'burst', sight: 0 };
  assert.deepEqual(told({ gun: 'Crimson', armory: claret }), ['fireClaret0', 'reloadClaret0']);
  assert.deepEqual(told({ gun: 'Crimson', armory: claret }), []);
  const squad = { mates: [{ gun: 'Dorset', armory: barrage }] };
  assert.deepEqual(told({ gun: 'Crimson', armory: claret, squad }), ['fireBarrage0', 'reloadBarrageBurst']);
  assert.deepEqual(told({ ammo: { Gatling: 72 } }), ['gatling', 'gatlingCoast', 'reloadGatling']);
  const brought = told({ brought: [{ slot: PIECE.lobber }, { slot: PIECE.artillery }] });
  assert.ok(brought.length === 12 && brought.every((name) => name.startsWith('lobber.')));
  const burns = told({ squad: { mates: [{ gun: 'Flamethrower', armory: claret }] } });
  assert.ok(burns.length === 10 && burns.every((name) => name.startsWith('flame.')));
});

test('local rounds reach the mixer with their own mission times even in a shared draw', () => {
  const { shell, score, clear } = shellAt('search');
  clear();
  const shot = { kind: 'fx', name: 'fireSentry0', voice: 'fireSentry0', pan: 0 } as const;
  shell.stepped(runAt('search', { t: 8 }), [shot]);
  shell.stepped(runAt('search', { t: 8.08 }), [shot, { ...shot, at: [2, 1] }]);
  assert.deepEqual(
    score.filter((command) => command.kind === 'fx' && command.voice === shot.voice),
    [
      { kind: 'fx', voice: shot.voice, pan: 0, shot: 8 },
      { kind: 'fx', voice: shot.voice, pan: 0, shot: 8.08 },
      { kind: 'fx', voice: shot.voice, pan: 0, at: [2, 1], shot: { time: 8.08, slot: null } },
    ],
  );
});
