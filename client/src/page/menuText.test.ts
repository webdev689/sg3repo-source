import { lootIcon } from '../platform/loot.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Paused } from '../platform/messages.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { factionGlyph } from './starfarerArt.ts';
import { readPrefs } from '../platform/fieldPreferences.ts';
import { deployedAt, pausedAt } from './pausedForTests.ts';
import { STYLE } from './menuLook.ts';
import { pauseStyle } from './pauseStyle.ts';
import { starfarerSurface } from './starfarerSurface.ts';
import { weaponLook } from './weaponLook.ts';
import { fieldInventory, fieldPack, inspectItem, packItems } from './pauseInventory.ts';
import { itemContents } from './itemInspection.ts';
import { effectDetails } from './weaponEffects.ts';
import { pausedCard } from './menuPauseText.ts';
import { stageOf } from '../platform/introStage.ts';
import { missionNames } from '../platform/warWords.ts';
import { completeCard, defeatCard, freshPrefs, memoryOf } from './menuText.ts';

test('a command memory carries the family and shelter without an equipment grant', () => {
  assert.equal(
    memoryOf({ origin: 0, path: 1 }),
    '“They left a space for my birthplace. It’s still blank. Crimson gave me a bunk. I took the late watch.”',
  );
});

test('the team tags are the player’s to find: no result asks for them', () => {
  assert.match(completeCard(false), /<p>Next launch resumes aboard your vessel in orbit\./);
  assert.match(completeCard(true), /Practice complete\. Your campaign save is unchanged\./);
  assert.doesNotMatch(completeCard(false) + completeCard(true), /tags/i);
});

test('defeat names its checkpoint and offers the other damage than the settings have', () => {
  assert.match(defeatCard('breach', false), /<strong>The passage<\/strong>.*Retry: reduced damage/);
  assert.match(defeatCard('search', true), /<strong>Search party<\/strong>.*Retry: normal damage/);
});

test('the settings are read from the browser as the reference reads them, fresh where there are none to read', () => {
  assert.deepEqual(readPrefs(null, true), freshPrefs(true));
  assert.deepEqual(readPrefs('not json', false), freshPrefs(false));
  assert.deepEqual(readPrefs('{"sens":2}', false), freshPrefs(false), 'no volume: none kept');
  assert.deepEqual(readPrefs('{"volume":3,"sens":9,"assist":false,"story":1,"steady":0,"saver":true}', true), {
    steady: false,
    assist: false,
    story: true,
    volume: 1,
    keyPreset: 'standard',
    ordnanceMode: 'toggle',
    sens: 2,
    saver: true,
  });
  assert.equal(readPrefs('{"volume":0.4,"sens":"x"}', false).sens, 1);
});

const lead: Starfarer = {
  id: 's72-3',
  name: 'Ren Vale',
  call: 'Vesper',
  birthplace: 'Port <Dawn>',
  job: 'Surveyor',
  faction: 'Jovian',
  seed: 72,
  rank: 'Sergeant',
  points: 70,
  personality: 'Loyalist',
  traits: [
    { id: 'H2', name: 'Patient', text: 'Aimed spread narrows by 25%.' },
    { id: 'F3', name: 'Climber', text: 'Climb over ledges in 12% less time.' },
    { id: 'T2', name: 'Independent', text: 'Recover stamina faster when alone.' },
    { id: 'C1', name: 'Sturdy', text: 'Start with 10 extra HP and 5 less stamina.' },
  ],
  bionics: [],
  drills: [],
  effects: [],
  injuries: [],
  loan: false,
  missions: 8,
  kills: 52,
  rescues: 4,
  pack: '',
  utility: '',
  throwable: '',
};

function pauseView(card: string, index: number) {
  const start = card.indexOf('id="pauseView' + index + '"');
  assert.ok(start >= 0);
  return card.slice(start, card.indexOf('</section>', start));
}

test('field controls follow the issued pack, blade and active utility', () => {
  const mission = deployedAt('operation', { place: 'Defense', shared: true, brought: [1, 2, 5, 7] });
  const card = (change: Partial<Paused>) => pausedCard({ ...mission, ...change }, freshPrefs(false));
  const bindings = (change: Partial<Paused>) => pauseView(card(change), 3);
  assert.match(card({}), /data-live>Mission live<[\s\S]*pLocation">Defense</);
  assert.match(card({}), /id="return" data-leave>Leave mission/);
  assert.match(card({ place: '<b>Defense</b>' }), /pLocation">&lt;b&gt;Defense&lt;\/b&gt;/);
  assert.doesNotMatch(bindings({}), /west relay|Boost pack|Boost in air/);
  assert.match(bindings({}), /scope="rowgroup".*Movement.*Navigation.*Combat.*Ordnance.*Menu/);
  assert.match(bindings({ brought: [4] }), /Call the boost pack from Orbitals and pick it up at the beacon/);
  assert.doesNotMatch(bindings({ brought: [4], boost: 0 }), /Call the boost pack/);
  assert.match(bindings({ boost: 0, touch: true }), /Boost in air.*Draw \/ Sheathe blade.*Hold B.*Strike \/ Chain/);
  assert.match(bindings({ tool: true }), /Repair Tool in hand \/ Put away/);
  assert.doesNotMatch(bindings({ tool: true }), /Use Medpatch/);
  assert.doesNotMatch(bindings({ utilityEmpty: true }), /Use Medpatch|Repair Tool/);
});

test('deployment pause starts with Starfarer and a practice run goes back to the title unsaved', () => {
  const shown = pausedCard(deployedAt('boss'), freshPrefs(false));
  assert.match(shown, /aria-controls="pauseView0">.* Starfarer<\/button>/);
  assert.doesNotMatch(shown, /Inventory/);
  for (let i = 0; i < 4; i++) assert.match(shown, new RegExp(`id="pauseTab${i}"`));
  assert.match(shown, />Back to title</);
  assert.match(pausedCard(pausedAt('boss', { practice: true }), freshPrefs(false)), /Back to title/);
  assert.deepEqual(
    (['survey', 'wake', 'boss'] as const).map((step) => stageOf(step).faceless),
    [true, true, false],
  );
});

test('intro, city and vessel ignore stale loadouts and expose only the available pause tabs', () => {
  const primary = { name: 'Rifle', icon: 3, mag: 20, feed: 'Rounds', ammo: 11, active: true, action: 'idle' };
  for (const state of [
    ...['survey', 'wake', 'search', 'boss', 'chase', 'meeting', 'transit', 'orbit'].map((step) => pausedAt(step)),
    pausedAt('orbit', { context: 'vessel' }),
    pausedAt('boss', { context: 'intro' }),
    pausedAt('boss', { practice: true }),
    pausedAt('throw', { drill: true }),
    pausedAt('meeting', { context: 'city' }),
    pausedAt('orbit', { context: 'city' }),
  ]) {
    const run = { ...state, primary, tags: 5, canOperate: true, openSocial: true, inspectBuffs: true };
    const hub = run.context === 'city' || run.context === 'vessel';
    assert.deepEqual(packItems(run), [], run.step);
    const html = pausedCard(run, freshPrefs(false), false, lead);
    assert.doesNotMatch(
      html,
      /Starfarer|sfCard|sfItemCard|sfGunCard|Vesper|packGrid|packAction|Inspect Utility/,
      run.step,
    );
    assert.deepEqual(
      [...html.matchAll(/id="pauseTab(\d)"/g)].map((match) => match[1]),
      hub ? ['1', '2', '3'] : ['3'],
    );
    if (!hub) {
      assert.doesNotMatch(html, /pauseView[012]|Commander|Social|<nav[^>]*><kbd/);
      assert.deepEqual(
        [...html.matchAll(/<dialog\b[^>]*id="([^"]+)"/g)].map((match) => match[1]),
        ['bindCard'],
      );
    }
    assert.match(html, /id="continue"/);
  }
});

test('a shared orbit checkpoint names the right hub and shows the current controls without a social roster', () => {
  for (const context of ['city', 'vessel'] as const) {
    const city = context === 'city';
    const page = (touch: boolean) => pausedCard(pausedAt('orbit', { context, touch }), freshPrefs(touch), touch);
    const html = page(false);
    assert.match(pauseView(html, 1), city ? /<h2>Sol Court<\/h2>/ : /<h2>Iron Vow<\/h2>/);
    const bindings = pauseView(html, 3);
    assert.match(bindings, /Commander camera<\/th><td>V<\/td><td>R3/);
    assert.match(bindings, /Pause \/ Resume<\/th><td>P \/ Esc<\/td><td>Start<\/td>/);
    assert.match(bindings, city ? /Board vessel<\/th><td>Hold N/ : /Sol Court, at Raum<\/th><td>Hold N/);
    assert.doesNotMatch(bindings, /Social<\/th>|Starfarer|Inspect Utility/);
    const touch = pauseView(page(true), 3);
    assert.match(touch, /Commander camera<\/th><td>View<\/td><td>R3/);
    assert.match(touch, /Pause \/ Resume<\/th><td>Pause \/ Resume<\/td><td>Start/);
    if (city) {
      assert.match(bindings, /City directory<\/th><td>Tab<\/td><td>View/);
      assert.match(touch, /City directory<\/th><td>Tap location<\/td><td>View/);
    } else {
      assert.doesNotMatch(bindings, /City directory/);
      assert.match(bindings, /Crew \/ Operations<\/th><td>E<\/td><td>A/);
      assert.match(touch, /Crew \/ Operations<\/th><td>Tap the screen/);
      assert.match(bindings, /Galaxy map at the table<\/th><td>E \/ M<\/td><td>A/);
      assert.match(bindings, /Choose a planet.*Open Intel<\/th><td>I<\/td><td>Point and press A/);
      assert.match(touch, /Tap planet.*Tap Intel.*Tap System.*Tap Warp/);
      assert.match(
        bindings,
        /Warp to planet<\/th><td>Enter in system.*Choose a region.*Plan mission<\/th><td>Enter at site/,
      );
      assert.match(bindings, /Mission planning.*Choose landing<\/th><td>WASD<\/td><td>Left stick/);
      assert.match(bindings, /Transmat pad · Ready \/ Stop<\/th><td>E<\/td><td>A/);
      assert.match(touch, /Plan mission.*Tap map.*Ready \/ Stop/);
    }
  }
});

test('Starfarer and Commander are adjacent in the pause menu and each tab owns one page', () => {
  const names = ['Starfarer', 'Commander', 'Social', 'Settings'];
  const html = pausedCard(deployedAt('pad'), freshPrefs(false));
  const nav = html.match(/<nav[\s\S]*?<\/nav>/)?.[0] ?? '';
  const tabs = Array.from(nav.matchAll(/<button [^>]*aria-controls="pauseView(\d+)"[^>]*>.*?<\/i> ([^<]+)<\/button>/g));
  assert.deepEqual(
    tabs.map((match) => match[2]),
    names,
  );
  assert.deepEqual(
    tabs.map((match) => Number(match[1])),
    names.map((_name, i) => i),
  );
  assert.equal(html.match(/role="tabpanel"/g)?.length, names.length);
  assert.doesNotMatch(html, /sfOrders|id="sfKit"|Field kit|under Squad|aria-label="Squad"/);
});

test('the 30 FPS cap shares one preference across desktop and touch settings', () => {
  assert.doesNotMatch(pausedCard(pausedAt('boss'), freshPrefs(false)), /Battery saver/);
  assert.match(pausedCard(pausedAt('boss'), freshPrefs(false)), /Frame limit/);
  assert.match(pausedCard(pausedAt('boss'), freshPrefs(true)), /id="pause"[^>]* data-reduced-motion/);
  assert.doesNotMatch(pausedCard(pausedAt('boss'), freshPrefs(false)), /id="pause"[^>]* data-reduced-motion/);
  assert.match(pausedCard(pausedAt('boss'), freshPrefs(false), true), /Battery saver/);
  assert.doesNotMatch(pausedCard(pausedAt('boss'), freshPrefs(false), true), /id="saver"[^>]* checked/);
  assert.match(pausedCard(pausedAt('boss'), { ...freshPrefs(false), saver: true }, true), /id="saver"[^>]* checked/);
});

test('a deployment without a crew record keeps live equipment and never substitutes the commander', () => {
  const shown = packItems(deployedAt('search', { frags: 0 }));
  assert.ok(shown.every((item) => !item.available));
  assert.match(
    pausedCard(deployedAt('search'), freshPrefs(false)),
    /aria-label="Primary Empty, [^"]*"[^>]*>[\s\S]*?<strong>Empty<\/strong>/,
  );
  const card = pausedCard(deployedAt('search', { alias: '<injected>' }), freshPrefs(false));
  assert.doesNotMatch(card, /injected|helmet|Mara Voss|Repair kit|id="pauseActor"|sfCard|sfOpen/i);
  const field = pauseView(card, 0);
  assert.doesNotMatch(field, /commanderActor|data-alias|data-star/);
  assert.match(field, /id="packGrid"/);
  assert.match(field, /id="equipFrag"/);
  assert.match(pauseView(card, 1), /id="commanderActor"/);
});

test('the pack offers a reload or draw only when a carried gun can be used on resume', () => {
  const primary = { name: 'Rifle', icon: 3, mag: 20, feed: 'Rounds', ammo: 11, active: true, action: 'idle' };
  const support = { ...primary, name: 'Gatling', active: false };
  const run = deployedAt('boss', { primary, support, canOperate: true });
  assert.equal(packItems(run)[0]?.action, 'reload');
  assert.equal(packItems({ ...run, primary: { ...primary, active: false } })[0]?.action, 'primary');
  assert.equal(packItems({ ...run, primary: { ...primary, ammo: 20 } })[0]?.action, undefined);
  assert.ok(packItems({ ...run, canOperate: false }).every((item) => !item.action));
  assert.deepEqual(packItems({ ...run, step: 'orbit' }), []);
  const rescue = { order: 'Revive Hale', action: 'Hold E for 3 seconds.', hint: '' };
  const [order] = packItems({ ...run, rescue });
  assert.equal(order?.name, 'Revive Hale');
  const card = pausedCard({ ...run, rescue }, freshPrefs(false));
  assert.match(card, /Carry \/ Set down.*Revive.*Hold E/);
  assert.doesNotMatch(card, /id="sfGunOpen"|id="sfGunCard"|id="sfItemCard"|Fire \/ Aim|Call orbital/);
  assert.doesNotMatch(order?.art ?? '', /pGun/, 'no rifle beside the order');
});

test('only the in-hand gun with a field snapshot offers weapon inspection', () => {
  const effects = [{ name: 'Focus', icon: 'focus', value: 'Steady aim', tag: 'Ready' }] as const;
  const primary = { name: 'Rifle', icon: 3, mag: 20, feed: 'Rounds', ammo: 11, active: true, action: 'idle', effects };
  const support = { ...primary, name: 'Gatling', active: false };
  const run = deployedAt('boss', { primary, support, canOperate: true });
  const items = packItems(run);
  assert.equal(items[0]?.effects, effects);
  assert.equal(items[0]?.action, 'reload');
  assert.match(pausedCard(run, freshPrefs(false)), /id="inspectBuffs" aria-controls="packBuffs"/);
  const swapped = packItems({ ...run, primary: { ...primary, active: false }, support: { ...support, active: true } });
  assert.equal(swapped[0]?.effects, undefined);
  const carried = pausedCard(
    { ...run, primary: { ...primary, active: false }, support: { ...support, active: true }, inspectBuffs: true },
    freshPrefs(false),
  );
  assert.match(carried, /id="packBuffs"[^>]*>[\s\S]*Steady aim/);
  assert.doesNotMatch(pauseView(carried, 0), /Gatling|equipSupport/);
  assert.match(pauseStyle, /pPack:has\(#packBuffs:not\(\[hidden\]\)\).*display:none/);
  for (const hidden of [
    deployedAt('boss'),
    { ...run, primary: null },
    { ...run, step: 'orbit' },
    { ...run, step: 'wake' },
    { ...run, rescue: { order: 'Revive Hale', action: 'Hold E', hint: '' } },
  ])
    assert.doesNotMatch(pausedCard(hidden, freshPrefs(false)), /inspectBuffs|packBuffs/);
});

test('weapon inspection preserves the paused timer, stack, cooldown and dormant effects', () => {
  assert.equal(effectDetails(), '');
  assert.match(effectDetails([]), /No active weapon buffs/);
  const details = effectDetails([
    { name: 'Cycle', icon: 'cycle', value: 'Cooling', tag: 'Cooldown', ms: 14501, ratio: 0.8, cooldown: true },
    { name: 'Focus', icon: 'focus', value: 'Steady aim', tag: '×3', ms: 3000 },
    { name: '<Guard>', icon: 'guard', value: 'A & B', tag: 'Passive' },
  ]);
  assert.match(details, /sfBuff cooling/);
  assert.match(details, /14\.6s/);
  assert.match(details, /width:80\.00%/);
  assert.match(details, /×3 · 3\.0s/);
  assert.match(details, /&lt;Guard&gt;.*A &amp; B.*Passive/);
});

test('Starfarer shows the primary with Inspect, carried utility and throw while orbital gear stays off the tab', () => {
  const primary = { name: 'Sentry', icon: 12, mag: 24, feed: 'magazine', ammo: 14, active: false, action: 'idle' };
  const support = { ...primary, name: 'Gatling', active: true };
  const field = { credits: 0, alloy: 0, plate: [17], medkit: [2, 0, 0, 0, 3] };
  const bank = { ...field, medkit: [99] };
  const run = deployedAt('pad', { primary, support, boost: 60, frags: 2, haul: { bank, field }, canOperate: true });
  const show = (snapshot: Paused) => pauseView(pausedCard(snapshot, freshPrefs(false), false, lead), 0);
  const tab = show(run);
  assert.deepEqual(
    [...tab.matchAll(/id="equip(\w+)"/g)].map((match) => match[1]),
    ['Primary', 'Utility', 'Frag'],
  );
  assert.match(tab, /id="equipPrimary"[^>]+Sentry/);
  assert.match(tab, /<\/button><button id="sfGunOpen"[^>]*aria-controls="sfGunCard">Inspect<\/button>/);
  assert.match(tab, /id="equipUtility"[^>]+Utility, Medpatch, 5"/);
  assert.match(tab, /id="equipFrag"[^>]+Throw, Frag grenade, 2"/);
  assert.doesNotMatch(tab, /Gatling|Beacon|Boost|Orbital|Ordnance|>Back</i);
  assert.equal(tab.match(/id="equip(?:Utility|Frag)"[^>]+aria-controls="sfItemCard"/g)?.length, 2);
  const { equipment } = fieldInventory(run);
  const aid = equipment[1]!.inspection!;
  assert.deepEqual(aid.grades, [2, 0, 3]);
  assert.deepEqual(field.medkit, [2, 0, 0, 0, 3]);
  const details = itemContents(aid);
  assert.match(details, /Common<\/small><b>2.*Uncommon<\/small><b>0.*Rare<\/small><b>3/);
  assert.doesNotMatch(details, /Legendary|Isotope/);
  assert.equal(equipment[1]?.inspection?.count, 5);
  assert.equal(equipment[2]?.inspection?.count, 2);
  assert.equal(fieldInventory(run).equipment[0]?.action, 'primary');
  const bare = { ...run, haul: { bank, field: { ...field, medkit: [] } } };
  assert.match(show(bare), /Utility, empty, 0"/);
  assert.match(show({ ...bare, tool: true }), /id="equipUtility"[^>]+Utility, Repair Tool, 1"/);
  assert.doesNotMatch(show({ ...run, primary: null }), /sfGunOpen/);
  assert.deepEqual(fieldInventory({ ...run, practice: true }), { equipment: [], bag: [] });
});

test('a deployment has the approved panels, focus cues and accessible inspection controls', () => {
  const primary = { name: 'Sentry', icon: 12, mag: 24, feed: 'magazine', ammo: 14, active: true, action: 'idle' };
  assert.ok(STYLE.includes(pauseStyle));
  for (const finish of [starfarerSurface, weaponLook]) {
    assert.ok(pauseStyle.includes(finish) && finish.includes('prefers-reduced-motion'));
  }
  assert.ok(pauseStyle.includes(':focus-visible'));
  for (const touch of [false, true]) {
    const html = pausedCard(deployedAt('pad', { primary, touch }), freshPrefs(false), false, lead);
    for (const prefix of ['sf', 'sfGun']) {
      const dialog = html.split(`<dialog id="${prefix}Card"`)[1]?.split('</dialog>')[0];
      assert.ok(html.includes(`aria-controls="${prefix}Card"`));
      assert.ok(dialog, prefix + ' inspection must open a labelled dialog');
      assert.ok(dialog.includes(`aria-labelledby="${prefix}Title"`));
      assert.ok(dialog.includes(`class="sfTop"><h2 id="${prefix}Title"`));
      assert.ok(dialog.includes(`id="${prefix}Close" type="button" autofocus aria-label="Close `));
    }
  }
});

test('the 54 memories stay distinct and short across all backgrounds', () => {
  const seen = new Set<string>();
  for (let origin = 0; origin < 9; origin++)
    for (let path = 0; path < 6; path++) {
      const line = memoryOf({ origin, path });
      assert.ok(line.length <= 126);
      assert.doesNotMatch(line, /undefined|pledge/);
      seen.add(line);
    }
  assert.equal(seen.size, 54);
});

test('speech has its own gain and defaults to full level on an older save', () => {
  const old = readPrefs('{"volume":0.47}', false);
  const muted = readPrefs('{"volume":0.47,"speech":0}', false);
  assert.equal(muted.speech, 0);
  assert.equal(muted.volume, 0.47);
  assert.equal(readPrefs('{"volume":1,"speech":8}', false).speech, 1);
  assert.equal(readPrefs('{"volume":0.47,"speech":-8}', false).speech, 0);
  assert.match(pausedCard(pausedAt('breach'), old), /id="speech"[^>]* value="1"/);
  assert.match(pausedCard(pausedAt('breach'), muted), /id="speech"[^>]* value="0"/);
});

test('the field pack and debrief ignore retired stock without converting it to medical supplies', () => {
  const primary = { name: 'Rifle', icon: 3, mag: 20, feed: 'Rounds', ammo: 11, active: true, action: 'idle' };
  const support = { ...primary, name: 'Gatling', active: false };
  const bank = { credits: 12135, alloy: 87, plate: [0, 2, 0, 0, 1], medkit: [2, 0, 1, 0, 0] };
  const field = { credits: 317, alloy: 38, plate: [2, 1, 2, 1, 2], medkit: [1, 2, 1, 0, 0] };
  const run = deployedAt('boss', { primary, support, haul: { bank, field } });
  const items = packItems(run).filter((item) => item.available);
  assert.equal(items.length, 7);
  assert.equal(new Set(items.map((item) => item.id)).size, 7);
  const loot = items.filter((item) => item.id.startsWith('Loot'));
  assert.equal(loot.length, 5);
  assert.ok(loot.every((item) => !item.action && item.detail.includes('Carried')));
  const menu = pausedCard(run, freshPrefs(false));
  assert.doesNotMatch(menu, /Extract to secure/);
  assert.match(menu, /5 stacks/);
  assert.match(pauseView(menu, 1), /Credits <b>12,135<\/b>.*Alloy <b>87<\/b>.*Shards <b>0<\/b>/);
  assert.doesNotMatch(pauseView(menu, 0), /Wallet/, 'the Commander tab holds the wallet');
  assert.deepEqual(
    loot.slice(0, 4).map((item) => [item.name, item.count]),
    [
      ['Credits', '317'],
      ['Alloy', '38'],
      ['Rare Medpatch', '1'],
      ['Uncommon Medpatch', '2'],
    ],
  );
  assert.equal(loot.at(-1)?.name, 'Common Medpatch');
  assert.deepEqual(packItems({ ...run, step: 'orbit' }), []);
  const debrief = completeCard(false, bank);
  assert.match(debrief, /Credits <strong>12,135<\/strong>.*Alloy <strong>87<\/strong>.*Medpatch <strong>3<\/strong>/);
  assert.doesNotMatch(debrief, /plate/i);
  assert.doesNotMatch(completeCard(true, bank), /pRecovered/);
  assert.deepEqual(packItems({ ...run, drill: true }), []);
});

test('Starfarer shows the deployed member, birthplace and live meters, with traits in their ID', () => {
  const run = deployedAt('pad', { hp: -1, stamina: 105.7, time: 127.9 });
  const deployed = pausedCard(run, freshPrefs(false), false, lead);
  const field = pauseView(deployed, 0);
  assert.match(field, /data-star="portrait"/);
  assert.match(field, /Sergeant.*Vesper/);
  assert.match(field, /data-star="body"[^>]*Ren Vale/);
  assert.match(field, /Birthplace.*Port &lt;Dawn&gt;/);
  assert.doesNotMatch(field, /commanderActor|data-alias|outfit|<Dawn>|Climber/i);
  assert.match(field, /aria-label="Health".*aria-valuenow="0".*aria-label="Stamina".*aria-valuenow="100"/);
  assert.match(deployed, />02:07<\/time>/);
  assert.match(field, /id="sfOpen".*aria-controls="sfCard"/);
  const dialog = deployed.match(/<dialog id="sfCard"[\s\S]*?<\/dialog>/)?.[0];
  assert.ok(dialog);
  const mark = factionGlyph(lead.faction);
  assert.ok(mark && field.includes(mark));
  assert.equal(dialog.split(mark).length - 1, 2, 'the seal and watermark use the deployed faction');
  for (const entry of [lead.name, lead.call, lead.job, lead.personality, lead.faction])
    assert.ok(dialog.includes(entry));
  for (const trait of lead.traits) {
    assert.ok(dialog.includes(trait.name));
    assert.ok(dialog.includes(trait.text));
  }
  assert.equal(deployed.match(/id="commanderActor"/g)?.length, 1);
  const command = pauseView(deployed, 1);
  assert.match(command, /id="commanderActor"/);
  assert.doesNotMatch(command, /data-star|Vesper|outfit/i);
});

test('equipped items stay out of the field pack and stats follow each weapon definition', () => {
  const primary = {
    name: 'Sentry',
    icon: 12,
    mag: 24,
    ammo: 15,
    interval: 0.32,
    reload: 1.56,
    feed: 'magazine',
    active: true,
    action: 'idle',
  };
  const support = {
    ...primary,
    name: 'Gatling',
    icon: 16,
    mag: 72,
    ammo: 72,
    active: false,
    interval: 0.12,
    reload: 2.72,
  };
  const field = { credits: 37, alloy: 5, plate: [], medkit: [1, 1, 1, 1, 1] };
  const bank = { credits: 9, alloy: 0, plate: [], medkit: [] };
  const run = deployedAt('pad', { primary, support, boost: 60, frags: 3, haul: { bank, field } });
  const items = packItems(run);
  const bag = fieldPack(items);
  assert.deepEqual(
    bag.map((i) => i.id),
    ['Lootcredits0', 'Lootalloy0', 'Lootmedkit2', 'Lootmedkit1', 'Lootmedkit0'],
  );
  assert.match(inspectItem(items[0]!), /Magazine.*188 RPM.*1.56 s/);
  assert.match(inspectItem(packItems({ ...run, primary: support })[0]!), /500 RPM.*2.72 s/);
  assert.match(inspectItem(bag[2]!), /Rare Medpatch.*Utility × 3\/3 · 75% max HP/);
  assert.equal(bag.find((i) => i.id === 'Lootcredits0')?.count, '37');
  assert.equal(field.credits, 37);
});

test('The Starfarer panel and ID agree on service progress, history and active field effects', () => {
  const soldier: Starfarer = {
    ...lead,
    injuries: [
      { name: 'Shoulder wound', count: 2 },
      { name: 'Bionic fitting, left arm', count: 1 },
    ],
    bionics: ['left arm'],
    drills: [{ id: 'Movement', name: 'Movement', text: 'Recover from a hard landing 10% sooner.' }],
    effects: [{ id: 'B7', name: 'Guarded', text: 'After a sprint, readying a firearm takes 8% longer.', remaining: 1 }],
  };
  const html = pausedCard(deployedAt('pad', { hp: 83 }), freshPrefs(false), false, soldier);
  const bars = [
    ...html.matchAll(/<div class="sfProgress" role="progressbar" aria-label="Rank experience".*?<\/div>/g),
  ].map((match) => match[0]);
  assert.equal(bars.length, 2);
  assert.equal(bars[0], bars[1]);
  assert.equal(bars[0]!.match(/class="filled"/g)?.length, 2);
  assert.match(bars[0]!, /aria-valuemax="40" aria-valuenow="10"/);
  assert.equal(html.match(/70 SP<\/b>/g)?.length, 2);
  assert.match(html, /30 SP to Veteran/);
  assert.match(html, /83 \/ 100 HP/);
  assert.match(html, /Shoulder wound ×2/);
  assert.match(html, /Bionics.*Left arm/);
  assert.doesNotMatch(html, /Bionic fitting,|data-star="body".*sfPhoto/);
  assert.match(html, /Movement<\/b>/);
  assert.match(html, /Guarded<\/b><small>1 deployment left/);
  assert.equal(html.match(/data-star="portrait"/g)?.length, 2);
});
test('Veteran caps both bars, loans have no persistent promotion and legacy injury data remains escaped', () => {
  const run = deployedAt('pad');
  const html = pausedCard(run, freshPrefs(false), false, {
    ...lead,
    rank: 'Veteran',
    points: 125,
    injuries: [{ name: '<wound>', count: 1 }],
  });
  assert.equal(html.match(/Highest rank<\/span>/g)?.length, 2);
  assert.match(html, /125 SP/);
  assert.doesNotMatch(html, /<wound>|undefined SP|NaN/);
  assert.match(html, /&lt;wound&gt;/);
  const loan = pausedCard(run, freshPrefs(false), false, { ...lead, loan: true });
  assert.match(loan, /Faction loan/);
  assert.doesNotMatch(loan, /aria-label="Rank experience"/);
});

test('a deployment shows the Commander record and keeps the field loadout off it', () => {
  const record = {
    faction: 'Dorset',
    ...{ credits: 1000, shards: 18 },
    active: 3,
    berths: 8,
    kills: 12,
    rescues: 1,
    wins: 1,
    missions: 1,
    reports: [
      {
        objective: 'Retrieve <station>',
        place: 'Raum relay',
        success: true,
        primary: true,
        credits: 100,
        results: [{ call: 'Vesper', status: 'standing', kills: 12, rescues: 1 }],
      },
    ],
  };
  const look = { face: 0, skin: 2, hair: 1, color: 1, beard: 1, headset: 0, outfit: 4 };
  const bank = { credits: 94, alloy: 32 };
  const run = deployedAt('pad', { commanderLook: look, origin: 3, path: 1, alias: 'Kestrel', commandBank: bank });
  const html = pausedCard(run, freshPrefs(false), false, lead, record);
  assert.doesNotMatch(pauseView(html, 0), /Wallet/, 'the Commander tab holds the wallet');
  const view = pauseView(html, 1);
  assert.match(view, /data-command-face/);
  assert.match(view, /id="commanderActor"/);
  assert.match(view, /Dorset Consortium/);
  assert.match(view, /Starfarer roster[\s\S]*3 \/ 8/);
  assert.match(view, /Retrieve &lt;station&gt;/);
  assert.match(view, /Credits <b>1,000<\/b>.*Alloy <b>32<\/b>.*Shards <b>18<\/b>/);
  assert.doesNotMatch(view, /salvage|crew berths/i);
  assert.doesNotMatch(view, /Vesper|Gatling|Orbitals?|Sentry|Beacon|data-star|Rank experience|Weapon XP/);
  const card = html.split('<dialog id="ccCard"')[1]?.split('</dialog>')[0];
  assert.ok(card?.includes('Earth') && card.includes('Crimson Foundry') && card.includes('Dorset Consortium'));
  const reports = html.split('<dialog id="ccLogCard"')[1]?.split('</dialog>')[0];
  assert.ok(reports?.includes('Vesper') && reports.includes('+100 Credits') && !reports.includes('salvage'));
  for (const prefix of ['cc', 'ccLog']) {
    assert.ok(view.includes(`aria-controls="${prefix}Card"`));
    assert.ok(html.includes(`id="${prefix}Close" type="button" autofocus`));
  }
});

test('the command record never invents a campaign look, history, level or crew', () => {
  const hidden = pausedCard(pausedAt('wake'), freshPrefs(false));
  assert.doesNotMatch(hidden, /commanderActor|ccOpen|ccCard|data-command-face|ccLogCard/);
  const local = pausedCard(deployedAt('pad'), freshPrefs(false));
  assert.match(pauseView(local, 1), /Campaign record/);
  assert.doesNotMatch(local, /ccLogCard|Starfarer roster|Command XP/);
});

test('the Commander ID uses the authored wardrobe under the persistent header', () => {
  const look = { face: 0, skin: 2, hair: 1, color: 1, beard: 1, headset: 0, outfit: 4 };
  const html = pausedCard(deployedAt('pad', { commanderLook: look, canDress: true }), freshPrefs(false));
  assert.equal(html.match(/class="pHerald"/g)?.length, 1);
  assert.match(html, /Oathwing banner[\s\S]*<nav/);
  const credential = html.split('<dialog id="ccCard"')[1]?.split('</dialog>')[0] ?? '';
  assert.match(credential, /Militia fatigues[\s\S]*Headwear/);
  assert.equal(credential.match(/data-wear="outfit"/g)?.length, 8);
  assert.equal(credential.match(/data-glyph=/g)?.length, 16);
  assert.doesNotMatch(pauseView(html, 0), /ccDressing|ccGlyphs|data-wear/);
});

test('the grenade inspected in the pack keeps the size of its neighbours, never the panel width', () => {
  const frag = fieldInventory({ ...deployedAt('boss'), frags: 2 }).equipment.find((item) => item.id === 'Frag');
  assert.ok(inspectItem(frag!).includes(`class="pLoot" aria-hidden="true">${lootIcon({ kind: 'frag', tier: 0 })}`));
  assert.ok(pauseStyle.includes('#pause #itemInfo .pLoot{height:2.75em;aspect-ratio:1}'));
  // An svg with no height of its own fills its box across: 80% of the panel's undefined height gives it none.
});

test('an uncreated commander stays anonymous while the assigned survivor carries the active ID', () => {
  const run = pausedAt('search', { context: 'deployment', anonymous: true, soldier: lead, fieldTeam: 'Search Four' });
  const field = pausedCard(run, freshPrefs(false));
  assert.match(pauseView(field, 0), /Vesper[\s\S]*data-field-actor/);
  assert.match(pauseView(field, 1), /Commander silhouette/);
  assert.doesNotMatch(field, /commanderActor|data-command-face|ccOpen|ccCard|Unassigned|Jovian/);
});

test('a mission’s soldier shows their own faction, never the opening’s search team', () => {
  for (const place of Object.values(missionNames)) {
    const run = deployedAt('operation', { place, soldier: lead, fieldTeam: 'Search Four' });
    const card = pausedCard(run, freshPrefs(false));
    assert.match(card, /<small>Faction<\/small><strong>Jovian<\/strong>/, place);
    assert.doesNotMatch(card, /Search Four|Assignment/, place);
    assert.ok(card.includes(`<span class="sfPennant" aria-hidden="true">${factionGlyph('Jovian')}`), place);
    assert.match(pauseView(card, 0), /data-field-actor/, 'the live soldier still fills the panel');
  }
});

test('the chase and Meerkat fight show only the gunner’s controls', () => {
  for (const step of ['chase', 'tank']) {
    for (const touch of [false, true]) {
      const card = pausedCard(pausedAt(step, { touch }), freshPrefs(false));
      const keys = card.match(/<table id="controls".*?<\/table>/s)?.[0];
      assert.ok(keys);
      assert.match(keys, /Panther turret.*Right stick.*Hold RT.*Hold LT.*D-pad right.*Pause \/ Resume/);
      assert.match(keys, touch ? /Drag.*Hold Fire.*Hold Aim.*View/ : /Mouse.*left click or J.*right click or K/);
      assert.doesNotMatch(keys, /Codex|Jump \/ Climb|Throw grenade|Call orbital|Boost pack|Medpatch/);
    }
  }
  const onFoot = pausedCard(pausedAt('repair'), freshPrefs(false));
  assert.match(onFoot, /Jump \/ Climb.*Codex.*Throw grenade/);
  assert.doesNotMatch(onFoot, /Panther turret/);
});
