import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { options } from '../../../shared/crew/look.ts';
import { ARMORY } from '../mission/arms/sheets.ts';
import { RELAY_WALL } from '../mission/keel/relayWall.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import { RelayStation } from './relayStation.ts';
import { fileOf, key, runAt, shellAt, VIEW } from './shellForTests.ts';

test('the vessel relay opens once on its own approach, keeps audio on and leaves the player visible', () => {
  const player = { ...runAt('orbit').p, ...RELAY_WALL.station, y: 1.61, yaw: Math.PI / 2, pitch: 0 };
  const profile = fileOf({ alias: 'Rey', cleared: true, save: 'orbit', planet: 'Raum' });
  const { shell, said, score, figures, clear } = shellAt('orbit', { profile, p: player });
  const images: number[] = [];
  const relay = new RelayStation({ view: VIEW, pad: null }, ARMORY, (look) => {
    assert.ok(look);
    images.push(look.outfit);
    return { width: 1, height: 1, getContext: () => ({ getImageData: () => ({}) }) } as unknown as OffscreenCanvas;
  });
  clear();
  const use = [key('e')];
  assert.equal(relay.step(shell, REF_SCREEN, use, true), use);
  relay.step(shell, REF_SCREEN, [key('e', true, true)]);
  assert.equal(images.length, 0);
  assert.deepEqual(relay.step(shell, REF_SCREEN, use), []);
  assert.equal(shell.route, 'paused');
  const message = said.find((event) => event.kind === 'menu');
  assert.ok(message?.kind === 'menu' && message.menu?.kind === 'paused');
  assert.equal(message.menu.alias, 'Rey');
  assert.equal(message.menu.terminal?.outfits.length, options.outfit.length);
  assert.deepEqual(
    images,
    options.outfit.map((_outfit, index) => index),
  );
  assert.equal(figures.length, 0);
  assert.ok(score.some((command) => command.kind === 'pause' && !command.paused));
  assert.equal(relay.step(shell, REF_SCREEN, use), use);
  assert.equal(images.length, options.outfit.length);
});
