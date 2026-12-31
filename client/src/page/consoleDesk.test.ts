// The crew console with the storage and the workshop it opens, on a stand-in page with the desks' own rules behind it:
// an order done, one refused, one answered late, and the pad.
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { FOUNDRY_MODELS, type Foundry } from '../../../shared/armory.ts';
import { addCargo } from '../../../shared/crew/cargo.ts';
import { now } from '../../../shared/crew/crewForTests.ts';
import { boardOf, gearDesk } from '../../../shared/crew/gearDesk.ts';
import { keepManned, type Roster } from '../../../shared/crew/recruitRoster.ts';
import { awardGun } from '../../../shared/crew/workshop.ts';
import { artAtOnce } from '../platform/fetchArt.ts';
import { openDesk, settled } from './deskPageForTests.ts';
import { type Catalog, fetchCatalog } from './fieldArmory.ts';
import { workshopStyle } from './workshopStyle.ts';

const waiting = 'Waiting for the previous order.';
const down = 'The accounts did not answer. Try again.';
const maker = (name: Foundry) => ({ arms: [...FOUNDRY_MODELS[name]], intrinsic: '', rule: '', tech: '' });
const type = { name: 'Auto', family: 'Carbine', note: '', mag: 40, damage: 20, rpm: 600, range: 60, capacity: 400 };
const book: Catalog = {
  founders: {
    ...{ Crimson: maker('Crimson'), Jovian: maker('Jovian') },
    ...{ Saturnian: maker('Saturnian'), Dorset: maker('Dorset') },
  },
  types: Array.from({ length: 10 }, () => ({ ...type, reload: 2 })),
  icons: {},
};
before(async () => {
  globalThis.fetch = () => Promise.resolve(Response.json(book));
  await fetchCatalog();
  // The portraits wait for a turn that does not come.
  artAtOnce(0);
});

/** The console, over a crew with a spare sniper and a grip in the hold. */
async function station(change: (crew: Roster) => void = () => undefined) {
  let spare = '';
  const desk = await openDesk({ console: {} }, (crew) => {
    spare = awardGun(crew, 4, 3, 'spare', 'Field recovery.', 'burst');
    addCargo(crew, 'grip', 2, 1);
    change(crew);
  });
  const { page, crew, press } = desk;
  const said = (selector: string) => page.find(selector).textContent.trim();
  return {
    ...desk,
    ...{ spare, said, storage: '#cgCard .cgBar [role=status]', workshop: '#wk footer' },
    board: () => gearDesk(crew.open, crew.owner.alias)!,
    chosen: () => page.find('[data-who][aria-pressed=true]').getAttribute('data-who'),
    /** Hands the spare to who is chosen. */
    equip: async () => {
      await press(`[data-gun=${spare}]`);
      await press('#cnEquip');
    },
    /** Picks the grip in the workshop and fits it. */
    fit: async () => {
      await press('#wk [data-hold=vessel] [data-cell="0"]');
      await press('#wk .wkStock [data-wk=fit]');
    },
  };
}

test('an order at the storage says it is out, then shows what it left where the player was', async () => {
  const { page, crew, spare, press, late, said, storage } = await station();
  await press(`[data-gun=${spare}]`);
  await press('#cgOpen');
  const answer = late();
  await press('#cgCard [data-do=lock]');
  assert.equal(said(storage), 'Updating storage…');
  await answer();
  assert.equal(crew.crew().guns.find(({ id }) => id === spare)!.locked, true, 'the weapon chosen');
  assert.equal(said('#cgCard [data-do=lock]'), 'Unlock');
  assert.ok(page.activeElement.matches('#cgCard [data-do=lock]'));
  page.press('Escape');
  await settled();
  assert.ok(page.activeElement.matches('#cgOpen'), 'closed, it hands the focus back');
});

test('a part fitted in the workshop stays on the gun chosen, and closing it goes on with that gun', async () => {
  const { page, board, press, fit, said, workshop, spare } = await station();
  await press('#cnWorkshop');
  await press(`#wk [data-serial=${spare}]`);
  await fit();
  assert.match(said(workshop), /^Part fitted\./);
  assert.deepEqual(board().guns.find(({ id }) => id === spare)!.weapon!.attachments, {
    under: { item: 'grip', tier: 2 },
  });
  await press('#wk [data-wk=close]');
  assert.equal(page.find('[data-gun][aria-pressed=true]').getAttribute('data-gun'), spare);
  assert.ok(page.activeElement.matches('#cnWorkshop'));
});

test('a refused order says why in the dialog the player is in, and leaves it open', async () => {
  const { page, press, late, fit, said, storage, workshop } = await station();
  await press('#cgOpen');
  let answer = late();
  await press('#cgCard [data-do=lock]');
  await answer(down);
  assert.equal(said(storage), down);
  await press('#cgClose');
  await press('#cnWorkshop');
  answer = late();
  await fit();
  await answer(down);
  assert.equal(said(workshop), down);
  assert.ok(page.find('#wk').open);
});

test('an order on a crew changed elsewhere says so where the player is, over the crew as it is now', async () => {
  const { page, crew, press, fit, said, storage, workshop } = await station();
  const more = () => crew.have((roster) => addCargo(roster, 'dot', 1, 1));
  await press('#cgOpen');
  more();
  await press('#cgCard [data-do=lock]');
  assert.match(said(storage), /^The crew’s gear changed\./);
  assert.equal(page.querySelectorAll('#cgCard [data-grid="0"] .cgSlot').length, 3, 'the new part is there');
  await press('#cgClose');
  await press('#cnWorkshop');
  more();
  await fit();
  assert.match(said(workshop), /^The crew’s gear changed\./);
});

test('an order pressed while another is out is not sent, and says so where the player is', async () => {
  const { page, press, late, equip, fit, said, orders, storage, workshop } = await station();
  const answer = late();
  await equip();
  await press('#cnEquip');
  assert.equal(said('#evNotice'), waiting);
  await press('#cgOpen');
  await press('#cgCard [data-do=lock]');
  assert.equal(said(storage), waiting);
  await press('#cgClose');
  await press('#cnWorkshop');
  await fit();
  assert.equal(said(workshop), waiting);
  assert.equal(orders.length, 1);
  await answer();
  assert.ok(page.find('#wk').open);
});

for (const [name, opener, card] of [
  ['the storage', '#cgOpen', '#cgCard'],
  ['the workshop', '#cnWorkshop', '#wk'],
  ['a Starfarer’s ID', '#sfOpen', '#sfCard'],
  ['a weapon’s card', '#sfGunOpen', '#sfGunCard'],
] as const)
  test(`an answer that comes late leaves ${name} open, and what it changed is there once it closes`, async () => {
    const { page, press, late, equip, board, chosen, spare } = await station();
    const answer = late();
    await equip();
    await press(opener);
    await answer();
    const open = page.querySelector(card);
    assert.ok(open?.open, 'it is still open');
    assert.match(open.textContent, / carries the /, 'the player reads it where they look');
    assert.equal(board().guns.find(({ id }) => id === spare)!.carrier, chosen());
    open.close();
    await settled();
    assert.equal(page.querySelectorAll('#cnEquip').length, 0, 'the weapon is theirs on the board behind');
    assert.ok(page.activeElement.matches(opener));
  });

test('the workshop goes on with the crew as a late answer leaves it', async () => {
  const { page, press, late, equip, spare } = await station();
  const answer = late();
  await equip();
  await press('#cnWorkshop');
  await press('#wk [data-mount=under]');
  assert.equal(page.find('#wk [data-wk=dismantle]').disabled, false);
  await answer();
  assert.equal(page.find('#wk [data-serial][aria-pressed=true]').getAttribute('data-serial'), spare);
  assert.equal(page.find('#wk [data-mount=under]').getAttribute('aria-pressed'), 'true');
  assert.ok(page.activeElement.matches('#wk [data-mount=under]'));
  assert.equal(page.find('#wk [data-wk=dismantle]').disabled, true, 'it is carried now');
});

test('a crew changed on another device goes on in the desk that is open', async () => {
  const { page, press, elsewhere, said, storage, workshop, spare } = await station();
  await press('#cgOpen');
  await elsewhere((crew) => addCargo(crew, 'dot', 1, 1));
  assert.equal(said(storage), 'Crew records updated.');
  assert.equal(page.querySelectorAll('#cgCard [data-grid="0"] .cgSlot').length, 3);
  await press('#cgClose');
  await press('#cnWorkshop');
  await press(`#wk [data-serial=${spare}]`);
  await elsewhere((crew) => (crew.guns = crew.guns.filter(({ id }) => id !== spare)));
  assert.equal(said(workshop), 'Crew records updated.');
  assert.equal(page.querySelectorAll(`#wk [data-serial=${spare}]`).length, 0);
  assert.ok(page.find('#wk [data-serial][aria-pressed=true]'));
});

test('a stack dragged to a pack without room stays and says why, and one whose hold changed under it is let go', async () => {
  const { page, press, elsewhere, orders, said, workshop } = await station((crew) => {
    const [{ id: where }] = crew.soldiers as [Roster['soldiers'][number]];
    const { width, height } = boardOf(crew).storage[where]!;
    for (let cell = 0; cell < width * height; cell++) {
      crew.itemSerial = (crew.itemSerial ?? 0) + 1;
      const place = { where, x: cell % width, y: Math.floor(cell / width) };
      crew.goods!.push({ id: 'i' + crew.itemSerial.toString(36), kind: 'frag', tier: 0, count: 1, ...place });
    }
  });
  await press('#cnWorkshop');
  const cell = (hold: number) => page.querySelectorAll('#wk [data-hold]')[hold]!.querySelector('[data-cell]')!;
  const lift = () => cell(0).dispatchEvent(new Event('dragstart', { bubbles: true }));
  const drop = async () => {
    cell(1).dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await settled();
  };
  lift();
  await drop();
  assert.equal(said(workshop), 'No room in this pack. Free some space first.');
  lift();
  await elsewhere((crew) => (crew.goods = crew.goods!.filter(({ kind }) => kind !== 'frag')));
  await drop();
  assert.equal(orders.length, 0);
  lift();
  await drop();
  assert.equal(said(workshop), 'Cargo transferred.');
});

test('closing the workshop keeps who was chosen, a loan too, or whose pack the player turned to', async () => {
  const { page, crew, press, board, chosen } = await station((roster) => {
    roster.credits = 0;
    for (const own of roster.soldiers) Object.assign(own, { recoveryUntil: now + 3_600_000, injury: 'Broken arm' });
    assert.ok(keepManned(roster, now));
  });
  const [loan, own, other] = [board().crew.find((each) => each.loan)!, ...board().crew.filter((each) => !each.loan)];
  assert.ok(crew.crew().squad.includes(loan.id));
  await press(`[data-who=${loan.id}]`);
  await press('#cnWorkshop');
  await press('#wk [data-wk=close]');
  assert.equal(chosen(), loan.id);
  await press('#cnWorkshop');
  const packs = page.find('#wk [data-pack]');
  assert.equal(packs.value, own!.id);
  packs.value = other!.id;
  packs.dispatchEvent(new Event('change', { bubbles: true }));
  await press('#wk [data-wk=close]');
  assert.equal(chosen(), other!.id);
});

test('B and Escape answer the question before either closes the storage, and the bumpers scroll what is read', async () => {
  const { page, press, tap } = await station();
  await press('#cgOpen');
  const [cancel, left, right, above, below] = [1, 4, 5, 12, 13];
  const aboard = page.querySelectorAll('#cgCard [data-grid="0"] .cgSlot');
  const gun = aboard.find((slot) => slot.getAttribute('aria-label')!.includes('level'))!;
  gun.click();
  for (const answer of [() => page.press('Escape'), () => tap(cancel)]) {
    await press('#cgCard [data-do=dismantle]');
    assert.ok(page.activeElement.matches('[data-do=cancel]'));
    await answer();
    assert.ok(page.find('#cgCard').open, 'the question alone is answered');
    assert.ok(page.activeElement.matches('#cgCard [data-do=dismantle]'));
  }
  const reading = page.find('.cgReading');
  await tap(right);
  assert.ok(reading.scrollTop > 0);
  await tap(left);
  assert.equal(reading.scrollTop, 0);
  page.find('#cgClose').focus();
  const reached = new Set<unknown>();
  for (let step = 0; step < 40; step++) {
    await tap(below);
    reached.add(page.activeElement);
  }
  const [perk] = page.find('.cgReading').querySelectorAll('summary');
  assert.ok(perk && reached.has(perk), 'a perk is reached');
  perk.focus();
  const { open } = perk.closest('details')!;
  await tap(0);
  assert.equal(perk.closest('details')!.open, !open);
  await tap(above);
  assert.ok(page.activeElement !== perk);
  await tap(cancel);
  assert.equal(page.find('#cgCard').open, false);
});

test('on a pad the bumpers scroll the weapon read in the workshop and an open card', async () => {
  const { page, press, tap } = await station();
  await press('#cnWorkshop');
  await tap(5);
  assert.ok(page.find('#wk main').scrollTop > 0);
  await press('#wk [data-wk=close]');
  await press('#sfOpen');
  await tap(5);
  assert.ok(page.find('#sfCard').scrollTop > 0);
  await tap(1);
  assert.equal(page.find('#sfCard').open, false);
});

test('a press in the workshop while its own order is out is said there, and a mouse can make it', async () => {
  const { page, press, late, fit, said, orders, workshop } = await station();
  await press('#cnWorkshop');
  const answer = late();
  await fit();
  await press('#wk [data-wk=close]');
  assert.equal(said(workshop), waiting);
  assert.ok(page.find('#wk').open);
  await answer();
  assert.match(said(workshop), /^Part fitted\./);
  assert.equal(orders.length, 1);
  // The page of these tests knows no style, and this one would keep the press from the workshop.
  assert.doesNotMatch(workshopStyle, /aria-busy=true\]\{[^}]*pointer-events/);
});

test('what an answer says while a question is open is read in the question, or beside it', async () => {
  let second = '';
  const { page, press, late, equip, said } = await station((crew) => {
    second = awardGun(crew, 0, 1, 'second', 'Field recovery.');
  });
  const heard = '#wk [role=status]:not([inert] *)';
  const answer = late();
  await equip();
  await press('#cnWorkshop');
  await press(`#wk [data-serial=${second}]`);
  await press('#wk [data-wk=dismantle]');
  await answer(down);
  assert.ok(page.querySelector('#wk [data-wk=confirm]'));
  assert.equal(said(heard), down);
  const own = late();
  await press('#wk [data-wk=confirm]');
  await press('#wk [data-wk=confirm]');
  assert.equal(said(heard), waiting);
  await own();
  assert.match(said(heard), /^Weapon dismantled\./);
});

test('the storage’s question stays over a late answer and a refusal, and Confirm and Escape still answer it', async () => {
  let second = '';
  const { page, press, late, equip, said, orders, storage } = await station((crew) => {
    second = awardGun(crew, 0, 1, 'second', 'Field recovery.');
  });
  const asked = () => !!page.querySelector('#cgCard [data-do=confirm]');
  const answer = late();
  await equip();
  await press(`[data-gun=${second}]`);
  await press('#cgOpen');
  await press('#cgCard [data-do=dismantle]');
  await answer();
  assert.ok(asked(), 'another order leaves it');
  const own = late();
  await press('#cgCard [data-do=confirm]');
  await press('#cgCard [data-do=confirm]');
  assert.equal(said(storage), waiting);
  await own(down);
  assert.equal(said(storage), down);
  assert.ok(asked(), 'and so does a refusal');
  late();
  await press('#cgCard [data-do=confirm]');
  assert.equal(orders.length, 3);
  page.press('Escape');
  await settled();
  assert.ok(!asked() && page.find('#cgCard').open, 'the question alone is answered');
});

test('on a pad the one pack there is turns to nobody, and the bumpers leave what lies behind a question', async () => {
  const { page, press, tap, spare, board, chosen } = await station((roster) => {
    roster.credits = 0;
    const gone = roster.soldiers.pop()!;
    if (roster.goods) roster.goods = roster.goods.filter((item) => item.where !== 'armor-' + gone.id);
    roster.guns = roster.guns.filter((gun) => gun['issuedTo'] !== gone.id);
    roster.squad = [roster.soldiers[0]!.id];
    Object.assign(roster.soldiers[0]!, { recoveryUntil: now + 3_600_000, injury: 'Broken arm' });
    assert.ok(keepManned(roster, now));
  });
  const loan = board().crew.find((each) => each.loan)!;
  await press(`[data-who=${loan.id}]`);
  await press('#cnWorkshop');
  page.find('#wk [data-pack]').focus();
  await tap(15);
  await press(`#wk [data-serial=${spare}]`);
  await press('#wk [data-wk=dismantle]');
  await tap(5);
  assert.equal(page.find('#wk main').scrollTop, 0);
  assert.ok(page.find('#wk .wkVeil section').scrollTop > 0);
  await tap(1);
  await press('#wk [data-wk=close]');
  assert.equal(chosen(), loan.id);
});

test('Storage equips both serials outside the pack and swaps or stows without a spare cell', async () => {
  const { board, page, spare, chosen, press } = await station((crew) => {
    crew.soldiers[0]!.handling = 'H7';
  });
  const id = chosen()!;
  const original = board().guns.find((copy) => copy.carrier === id)!.id;
  const weapon = (slot: string) => board().guns.find((copy) => copy.carrier === id && copy.slot === slot)?.id;
  const before = board().storage[id]!;
  await press(`[data-gun=${spare}]`);
  await press('#cgOpen');
  assert.equal(page.querySelectorAll('#cgCard .cgGrid').length, 2);
  assert.ok(page.find('[data-mount=secondary]').hasAttribute('data-vacant'));
  await press('[data-fit=secondary]');
  assert.deepEqual([weapon('primary'), weapon('secondary')], [original, spare]);
  assert.match(page.find('.cgTrade').textContent, /−25%/);
  await press('[data-fit=primary]');
  assert.deepEqual([weapon('primary'), weapon('secondary')], [spare, original]);
  await press('[data-mount=secondary]');
  await press('[data-fit=stow]');
  assert.equal(weapon('secondary'), undefined);
  assert.ok(board().storage['vessel']!.items.some((item) => item.id === original));
  assert.deepEqual(board().storage[id], before);
  assert.ok(!page.find('.cgTrade').hasAttribute('data-paired'));
});

test('changing Utility and Throw inside Storage issues the chosen gear and preserves reserves', async () => {
  const { page, board, press } = await station((crew) => {
    Object.assign(crew.soldiers[0]!, {
      handling: 'H1',
      utility: 'Medical cartridge',
      throwable: 'Frag',
      brought: { kind: 'vortex', tier: 2 },
    });
    crew.goods!.push({ id: 'i' + (++crew.itemSerial!).toString(36), kind: 'repairTool', tier: 0, count: 1 });
  });
  const reserves = board().storage['vessel'];
  await press('#cgOpen');
  assert.equal(page.querySelector('[data-mount=secondary]'), null);
  await press('#cgCard [data-kind=repairTool]');
  await press('[data-fit=utility]');
  assert.equal(board().crew[0]!.utility, 'Repair Tool');
  await press('[data-mount=utility]');
  await press('[data-issue=medkit]');
  assert.equal(board().crew[0]!.utility, 'Medical cartridge');
  assert.equal(page.find('[data-issue=medkit]').getAttribute('aria-pressed'), 'true');
  await press('[data-mount=throwable]');
  assert.equal(page.querySelector('[data-issue=inferno]'), null);
  await press('[data-issue=vortex]');
  assert.equal(board().crew[0]!.throwable, 'Vortex');
  assert.deepEqual(board().storage['vessel'], reserves);
});

test('a returning soldier without a weapon needs a primary before Storage offers a secondary', async () => {
  const { board, page, press, spare, storage, said, chosen } = await station((crew) => {
    Object.assign(crew.soldiers[0]!, { handling: 'H7', weapon: '' });
  });
  await press(`[data-gun=${spare}]`);
  assert.equal(page.querySelector('#cnSecondary'), null);
  await press('#cgOpen');
  assert.equal(page.querySelector('[data-fit=secondary]'), null);
  await press('[data-mount=secondary]');
  assert.match(said(storage), /Equip primary/);
  await press('[data-fit=primary]');
  assert.equal(board().guns.find(({ id }) => id === spare)?.carrier, chosen());
  await press('[data-grid="0"] [data-kind=weapon]');
  assert.ok(page.find('[data-fit=secondary]'));
});

test('a reserve of the utility already issued opens the alternatives without a redundant order', async () => {
  const { page, orders, press } = await station((crew) => {
    crew.soldiers[0]!.utility = 'Repair Tool';
    crew.goods!.push({ id: 'i' + (++crew.itemSerial!).toString(36), kind: 'repairTool', tier: 0, count: 1 });
  });
  await press('#cgOpen');
  await press('.cgGrid [data-kind=repairTool]');
  await press('[data-mount=utility]');
  assert.ok(page.find('[data-issue=medkit]'));
  assert.equal(orders.length, 0);
  assert.equal(page.find('[data-issue=repairTool]').getAttribute('aria-pressed'), 'true');
});

test('a departed soldier cannot leave their storage confirmation attached to the next pack', async () => {
  const { page, press, chosen, spare, elsewhere, orders } = await station();
  const owner = chosen()!;
  await press(`[data-gun=${spare}]`);
  await press('#cgOpen');
  await press('[data-do=dismantle]');
  assert.ok(page.find('[data-do=confirm]'));
  await elsewhere((crew) => {
    Object.assign(
      crew.soldiers.find(({ id }) => id === owner)!,
      { status: 'retired', weapon: '' },
    );
    crew.squad = crew.squad.filter((id) => id !== owner);
  });
  assert.notEqual(chosen(), owner);
  assert.ok(!page.find('#cgCard').open);
  assert.equal(page.querySelector('[data-do=confirm]'), null);
  assert.equal(orders.length, 0);
});

test('Storage, crew inspection and the workshop agree on the paired capacity of each serial', async () => {
  const { page, press, spare } = await station((crew) => {
    crew.soldiers[0]!.handling = 'H7';
  });
  await press(`[data-gun=${spare}]`);
  await press('#cgOpen');
  await press('[data-fit=secondary]');
  for (const mount of ['primary', 'secondary']) {
    await press(`[data-mount=${mount}]`);
    const capacity = page.querySelectorAll('#cgCard .cgAmmo b')[1]!.textContent;
    await press('#cgClose');
    if (mount === 'primary') await press('[data-who][aria-pressed=true]');
    else await press(`[data-gun=${spare}]`);
    assert.equal(page.querySelectorAll('#sfGunCard .sfAmmo b')[1]!.textContent, capacity);
    await press('#cnWorkshop');
    assert.equal(page.querySelectorAll('#wk .wkData strong')[5]!.textContent, capacity);
    await press('#wk [data-wk=close]');
    await press('#cgOpen');
  }
});

test('equip a vest and a helm, confirm material spend, compare a spare and return the original to storage', async () => {
  const { board, page, press, said, chosen, orders } = await station((crew) => {
    addCargo(crew, 'siegeVest', 3, 1);
    addCargo(crew, 'fieldHelm', 1, 1);
    addCargo(crew, 'scoutVest', 2, 1);
    addCargo(crew, 'material', 0, 6);
  });
  const who = chosen();
  const vest = () => board().storage['armor-' + who]!.items[0];
  await press('#cgOpen');
  await press('[data-mount=armor]');
  assert.match(said('.cgArmor thead'), /Bonus\s*HP\s*Stamina/);
  assert.match(said('.cgArmor tbody'), /This piece\s*\+18\s*−8\s*Worn now\s*0\s*0\s*If fitted\s*\+18\s*−8/);
  assert.doesNotMatch(said('.cgReading'), /XP/);
  await press('[data-fit=armor]');
  assert.equal(vest()?.kind, 'siegeVest');
  const original = vest()!.id;
  await press('[data-fit=upgrade]');
  assert.match(said('.cgActions'), /Spend 6 .*for \+1/);
  assert.ok(page.activeElement.matches('[data-do=cancel]'));
  page.press('Escape');
  await settled();
  assert.equal(orders.length, 1);
  assert.equal(vest()?.plus, undefined);
  await press('[data-fit=upgrade]');
  await press('[data-do=spend]');
  assert.equal(vest()?.plus, 1);
  assert.ok(page.find('[data-fit=upgrade]').disabled);
  assert.equal(
    board().storage.vessel!.items.some(({ kind }) => kind === 'material'),
    false,
  );
  await press('.cgSlot[data-kind=fieldHelm]');
  await press('[data-fit=headgear]');
  assert.equal(board().storage['headgear-' + who]!.items[0]?.kind, 'fieldHelm');
  await press('.cgSlot[data-kind=scoutVest]');
  // The upgraded vest and the helm give +22 HP and −7 stamina. Only the vest changes.
  assert.match(said('.cgArmor tbody'), /This piece\s*−3\s*\+12\s*Worn now\s*\+22\s*−7\s*If fitted\s*0\s*\+13/);
  assert.match(said('.cgArmor small'), /Swap Siege vest \+1 · −22 HP · \+20 stamina/);
  await press('#cgClose');
  assert.match(said('[data-gear=armor]'), /Siege vest \+1.*\+19 HP/s);
  await press('#cgOpen');
  await press('[data-mount=armor]');
  await press('[data-fit=remove]');
  assert.equal(vest(), undefined);
  assert.equal(board().storage.vessel!.items.find(({ id }) => id === original)?.plus, 1);
});

test('the melee slot and its button open the blade in hand, and only the chosen recruit gets a new one', async () => {
  const { board, page, press, tap, said, orders, chosen, late } = await station((crew) => {
    crew.soldiers[0]!.handling = 'H7';
    addCargo(crew, 'cleaver', 0, 1);
    addCargo(crew, 'estoc', 4, 1);
  });
  const id = chosen();
  const before = board();
  await press('#cgOpen');
  assert.match(said('[data-mount=melee]'), /Honorblade/);
  for (const slot of ['primary', 'secondary', 'utility', 'throwable', 'armor', 'headgear'])
    assert.ok(page.find('[data-mount=' + slot + ']'));
  await press('[data-mount=melee]');
  assert.match(said('.cgInfo h3'), /Honorblade/);
  assert.equal(orders.length, 0);
  await press('.cgSlot[data-kind=cleaver]');
  assert.match(said('.mlStats'), /Quick cut.*52.*2.8 m.*700 ms.*Heavy.*118.*3.3 m.*1250 ms/s);
  assert.doesNotMatch(said('.cgInfo'), /level|XP|overcharge/i);
  await press('[data-fit=melee]');
  const after = board();
  assert.equal(after.crew.find((person) => person.id === id)!.melee, 'cleaver');
  assert.equal(after.crew[1]!.melee, before.crew[1]!.melee);
  assert.equal(after.storage['melee-' + id]!.items[0]!.kind, 'cleaver');
  assert.deepEqual(after.guns, before.guns);
  await press('#cgClose');
  assert.match(said('[data-gear=melee]'), /Cleaver/);
  await press('[data-gear=melee]');
  assert.ok(page.activeElement.matches('[data-mount=melee]'));
  assert.match(said('.cgInfo h3'), /Cleaver/);
  // The player looks at the gun while the order for the Estoc is out: the answer leaves them there.
  await press('.cgSlot[data-kind=estoc]');
  const answer = late();
  await press('[data-fit=melee]');
  await press('[data-mount=primary]');
  await answer();
  assert.match(said('[data-mount=melee]'), /Estoc/);
  assert.ok(page.activeElement.matches('[data-mount=primary]'));
  await tap(1);
  assert.ok(page.activeElement.matches('[data-gear=melee]'));
});

test('each piece of the loadout opens the storage on its own slot, and closing it comes back to that piece', async () => {
  const { page, press, said, storage } = await station((crew) => {
    crew.soldiers[0]!.handling = 'H7';
    addCargo(crew, 'siegeVest', 2, 1);
  });
  const slots = ['primary', 'secondary', 'melee', 'armor', 'headgear'];
  assert.deepEqual(
    [...page.querySelectorAll('[data-gear]')].map((one) => one.getAttribute('data-gear')),
    slots,
  );
  for (const slot of slots) {
    await press(`[data-gear=${slot}]`);
    assert.ok(page.querySelector('#cgCard[open]'), slot);
    if (slot === 'primary' || slot === 'melee')
      assert.equal(page.find(`[data-mount=${slot}]`).getAttribute('aria-pressed'), 'true', slot);
    if (slot === 'armor') assert.match(said('.cgInfo'), /Siege vest/, 'the spare that fits');
    if (slot === 'headgear') assert.match(said(storage), /No spare headgear/);
    await press('#cgClose');
    assert.ok(page.activeElement.matches(`[data-gear=${slot}]`), slot);
  }
});

test('up and down follow the roster, and Tab reaches storage without changing the soldier', async () => {
  const { page, chosen, tap } = await station();
  const first = chosen();
  page.find('[data-who][aria-pressed=true]').focus();
  await tap(13);
  assert.notEqual(chosen(), first);
  await tap(12);
  assert.equal(chosen(), first);
  page.press('Tab');
  assert.ok(page.activeElement.matches('#cgOpen'));
  assert.equal(chosen(), first);
});

test('the selected soldier and section survive storage and workshop changes, including shortcut entry', async () => {
  const { page, press, chosen, tap, orders } = await station();
  const id = chosen();
  await press('[data-room=Training]');
  assert.equal(page.find('#cnLoadout').hidden, true);
  assert.ok(page.find('#cnTraining').offsetWidth);
  await tap(15);
  assert.equal(page.find('[data-room=Armory]').getAttribute('aria-pressed'), 'true');
  await tap(3);
  assert.ok(page.find('#cgCard').open);
  await tap(1);
  assert.ok(page.activeElement.matches('#cgOpen'));
  await tap(15);
  assert.ok(page.activeElement.matches('#cnWorkshop'));
  await tap(0);
  await press('#wk [data-wk=close]');
  assert.equal(chosen(), id);
  assert.ok(page.find('#cnArmory').offsetWidth);
  assert.equal(page.find('#cnLoadout').offsetWidth, 0);
  page.press('s');
  assert.ok(page.find('#cgCard').open);
  assert.equal(orders.length, 0);
});

test('pack access opens the selected pack, shows the resolved stack count and stows only loose unlocked cargo', async () => {
  const { page, press, chosen, board, storage, said, orders, late } = await station((crew) => {
    const where = crew.soldiers[0]!.id;
    for (let x = 0; x < 4; x++)
      crew.goods!.push({
        id: 'i' + (++crew.itemSerial!).toString(36),
        kind: 'frag',
        tier: 0,
        count: 2,
        x,
        y: 0,
        where,
        ...(x === 3 && { locked: true }),
      });
  });
  const pack = () => board().storage[chosen()!]!.items;
  await press('#cnPack');
  assert.ok(page.find('[data-grid="1"] [aria-pressed=true]'));
  const stack = '[data-cargo-tool=stack]';
  const stow = '[data-cargo-tool=stow]';
  assert.ok(!page.find(stack).disabled);
  const respond = late();
  await press(stack);
  await press(stow);
  assert.equal(orders.length, 1);
  assert.equal(said(storage), waiting);
  await respond();
  assert.deepEqual(
    pack().map((i) => i.count),
    [3, 3, 2],
  );
  assert.ok(page.find(stack).disabled);
  assert.equal(said(stow), 'Stow unlocked (2)');
  await press(stow);
  assert.equal(pack().length, 1);
  assert.equal(pack()[0]!.locked, true);
  assert.equal(board().storage.vessel!.items.find((item) => item.kind === 'frag')?.count, 6);
  assert.equal(page.find(stow).disabled, true);
  await press('#cgClose');
  assert.ok(page.activeElement.matches('#cnPack'));
  assert.match(said('#cnPack'), /1 \/ \d+ cells/);
});

test('storage starts aboard, empty packs have guidance and a side-scrolled roster stays in view', async () => {
  const { page, press, said, storage, chosen, orders } = await station();
  const roster = '.cnRoster .evStrip';
  const who = chosen();
  page.find(roster).scrollLeft = 164;
  await press('#cgOpen');
  assert.ok(page.activeElement.matches('[data-grid="0"] .cgSlot[aria-pressed=true]'));
  await press('#cgClose');
  assert.equal(page.find(roster).scrollLeft, 164);
  await press('#cnPack');
  assert.match(said(storage), /Pack empty/);
  await press('#cgClose');
  assert.equal(chosen(), who);
  assert.equal(orders.length, 0);
});

test('a dismantle question protects the pack against bulk actions until answered', async () => {
  const { page, press, spare, orders } = await station((crew) => {
    const where = crew.soldiers[0]!.id;
    for (let x = 0; x < 2; x++)
      crew.goods!.push({
        id: 'i' + (++crew.itemSerial!).toString(36),
        where,
        x,
        y: 0,
        count: 1,
        tier: 0,
        kind: 'frag',
      });
  });
  await press(`[data-gun=${spare}]`);
  await press('#cgOpen');
  const tools = () => page.querySelectorAll('[data-cargo-tool]');
  assert.equal(tools().length, 2);
  assert.ok(tools().every((button) => !button.disabled));
  await press('[data-do=dismantle]');
  assert.ok(tools().every((button) => button.disabled));
  for (const button of tools()) button.click();
  await press('[data-do=cancel]');
  assert.ok(tools().every((button) => !button.disabled));
  assert.equal(orders.length, 0);
});

test('the crew console and storage share drone unlocks, best grades and issued Ammo Boxes', async () => {
  const fresh = await station();
  assert.equal(fresh.page.querySelector('[data-utility=medDrone]'), null);
  assert.ok(fresh.page.find('[data-utility=ammoCrate]'));
  const { page, board, press } = await station((crew) => {
    crew.market = {
      version: 1,
      patches: 0,
      weapons: [],
      outfits: [],
      glyphs: [],
      lastPurchase: 0,
      ammoCrate: 2,
      medDrone: 0,
      supportDrone: 1,
    };
  });
  await press('[data-utility=medDrone]');
  assert.equal(board().crew[0]!.utility, 'Med Drone');
  assert.match(page.find('[data-utility=medDrone]').textContent, /Common.*50 HP/);
  await press('#cgOpen');
  await press('[data-mount=utility]');
  assert.equal(page.find('[data-issue=medDrone]').getAttribute('aria-pressed'), 'true');
  assert.match(page.find('[data-issue=supportDrone]').textContent, /Uncommon.*60 rounds/);
  await press('[data-issue=supportDrone]');
  assert.equal(board().crew[0]!.utility, 'Support Drone');
  await press('[data-issue=ammoCrate]');
  assert.equal(board().crew[0]!.utility, 'Ammo Box');
  assert.match(page.find('[data-issue=ammoCrate]').textContent, /Ammo Box ×3\s*Rare/);
});
