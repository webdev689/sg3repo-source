import assert from 'node:assert/strict';
import { test } from 'node:test';
import { courtCut, options, outfitDescription } from '../../../shared/crew/look.ts';
import { dressingRoom, pieceNote } from './commanderWardrobe.ts';

const look = { face: 0, skin: 2, hair: 1, color: 1, beard: 1, headset: 0, outfit: 4 };
const rack = (html: string, key: string) => html.split(`data-rack="${key}"`)[1]!.split('data-rack')[0]!;

test('a new commander wears their one outfit, sees the locked ones, and has no headwear to open', () => {
  const html = dressingRoom(look, true, { outfit: [4], headset: [0] });
  assert.match(
    html,
    /data-slot="outfit" aria-pressed="true"><small>Outfit<i>1\/8<\/i><\/small><b[^>]*>Militia fatigues/,
  );
  assert.match(html, /data-slot="headset" aria-pressed="false" disabled><small>Headwear<\/small><b[^>]*>N\/A/);
  assert.doesNotMatch(html, /data-wear="headset"|Service cap/);
  const outfits = rack(html, 'outfit');
  assert.match(outfits, /data-piece="4" aria-pressed="true" aria-label="Militia fatigues"[^>]* data-worn>/);
  assert.equal(outfits.match(/ · Locked" title="[^"]*" data-locked><canvas/g)?.length, 7);
  assert.match(outfits, /<h3>Militia fatigues<\/h3><span class="ccState">Wearing/);
});

test('headwear opens once some is bought, and nothing changes where the commander may not dress', () => {
  const owned = { outfit: [4], headset: [0, 2] };
  const html = dressingRoom({ ...look, headset: 2 }, true, owned);
  assert.match(html, /data-slot="headset" aria-pressed="false"><small>Headwear<i>1\/3<\/i><\/small><b[^>]*>Watch cap/);
  const hats = rack(html, 'headset');
  assert.match(hats, /aria-label="No hat"[^>]*"><canvas/);
  assert.match(hats, /aria-label="Watch cap"[^>]* data-worn>[\s\S]*aria-label="Beret · Locked"[^>]* data-locked>/);
  const still = dressingRoom({ ...look, headset: 2 }, false, owned);
  assert.equal(still.match(/data-wear="\w+"[^>]* disabled>/g)?.length, 10, 'all but the two worn');
});

test('the Atelier coats each have a locked fitting and an owned slot on the ID', () => {
  const closed = rack(dressingRoom(look, true, { outfit: [4], headset: [0] }), 'outfit');
  for (const id of Object.values(courtCut)) {
    const name = options.outfit[id]!;
    const note = outfitDescription(id);
    assert.ok(note.length > 0);
    assert.ok(closed.includes(name + ' · Locked'));
    assert.ok(pieceNote('outfit', id, false).includes(note));
    const worn = rack(dressingRoom({ ...look, outfit: id }, true, { outfit: [4, id], headset: [0] }), 'outfit');
    assert.ok(worn.includes('aria-label="' + name + '" title="' + name + '" data-worn'));
    assert.ok(worn.includes(note));
  }
});
