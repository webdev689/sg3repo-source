import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { stageOf } from '../platform/introStage.ts';
import { inMission, pauseContext } from '../platform/missionAccess.ts';
import type { MissionAct } from '../rules/mission.ts';
import { controls, hear } from './controls.ts';
import { fileOf, key, LOOK, padOf, painted, pointer, PREFS, runAt, scene, shellAt, VIEW } from './shellForTests.ts';

test('a scene cues the score, sets the skip button, the practice keys and the canvas, and opens its menu', () => {
  const { shell, said, score, asked, clear } = shellAt('crossing');
  clear();
  shell.stepped(runAt('title'), [scene('title', 'title')]);
  assert.deepEqual(score, [{ kind: 'cue', name: 'title' }]);
  assert.deepEqual(said, [
    { kind: 'skip', label: null },
    { kind: 'practice', shown: true, pad: false },
    { kind: 'playing', where: 'title' },
  ]);
  assert.deepEqual(asked, ['film true']);
  clear();
  shell.stepped(runAt('account'), [scene('account', 'crossing')]);
  assert.equal(shell.route, 'account');
  assert.deepEqual(said.at(-1), {
    kind: 'menu',
    menu: { kind: 'account', storable: true, online: true, discord: false },
    prefs: PREFS,
  });
  clear();
  shell.stepped(runAt('survey'), [scene('survey', 'account')]);
  assert.equal(shell.route, '', 'a new step closes the form');
  assert.deepEqual(said.slice(0, 2), [
    { kind: 'menu', menu: null, prefs: PREFS },
    { kind: 'skip', label: 'scene' },
  ]);
  assert.deepEqual(asked, ['film false'], 'the survey pauses the film');
  clear();
  shell.stepped(runAt('search'), [scene('search', 'radio')]);
  assert.deepEqual(asked, ['arms 2']);
  assert.deepEqual(said.at(-1), { kind: 'playing', where: 'raum' });
});

test("the run's hooks: a sound with a voice plays, the crossing's end pauses the film, the end and a defeat open their menus", () => {
  const { shell, said, score, asked, clear } = shellAt('search');
  clear();
  shell.stepped(runAt('search'), [
    { kind: 'fx', name: 'tag1', pan: -0.4, voice: 'tag1' },
    { kind: 'fx', name: 'silent', pan: 0, voice: null },
    { kind: 'announce', text: 'Tag recovered.' },
    { kind: 'save', profile: '{}' },
    { kind: 'cross' },
  ]);
  assert.deepEqual(score, [{ kind: 'fx', voice: 'tag1', pan: -0.4 }]);
  assert.deepEqual(said, [{ kind: 'announce', text: 'Tag recovered.' }]);
  assert.deepEqual(asked, ['film false']);
  clear();
  shell.stepped(runAt('search', { dead: true }), [{ kind: 'defeat' }]);
  assert.deepEqual(said, [{ kind: 'menu', menu: { kind: 'defeat', respawn: 'search' }, prefs: PREFS }]);
  clear();
  shell.stepped(runAt('meeting', { paused: true }), [{ kind: 'finish' }]);
  assert.equal(shell.route, 'complete');
  assert.deepEqual(said.at(-1), {
    kind: 'menu',
    menu: { kind: 'complete', tags: 0, vesselName: 'Iron Vow', practice: false },
    prefs: PREFS,
  });
});

test("keys between ticks are the next tick's acts, taken once; a key held repeats no act", () => {
  const { shell } = shellAt('search');
  hear(shell, [key('e'), key('e', true, true), key('R'), key('1'), key('Tab')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['use', 'reload', 'primary', 'switch'] });
  assert.deepEqual(shell.take(), {}, 'taken once');
  hear(shell, [{ kind: 'wheel', dx: 0, dy: 40 }], VIEW);
  assert.deepEqual(shell.take(), { acts: ['switch'] }, 'the wheel switches in play');
});

test("a trackpad's swipe, a turn each frame, switches the gun once; a sideways one never", () => {
  const { shell } = shellAt('search');
  const turn = (across: number, down: number, timeS: number) =>
    hear(shell, [{ kind: 'wheel', dx: across, dy: down }], VIEW, timeS);
  for (let frame = 0; frame < 30; frame++) turn(0, 3, 10 + frame / 60);
  assert.deepEqual(shell.take(), { acts: ['switch'] }, 'one switch for the swipe');
  for (let frame = 0; frame < 30; frame++) turn(12, 0, 11 + frame / 60);
  assert.deepEqual(shell.take(), {}, 'a sideways swipe switches nothing');
  turn(0, -1, 12);
  assert.deepEqual(shell.take(), {}, "a pixel's jitter switches nothing");
  turn(0, 40, 12.5);
  assert.deepEqual(shell.take(), { acts: ['switch'] }, 'after a quiet, the next gesture switches again');
});

test('acts past what the room takes in one tick, 256 bytes of JSON, wait for the next; one alone is taken', () => {
  const { shell } = shellAt('search');
  const asked = Array.from({ length: 60 }, (_unused, index): MissionAct => (index % 2 ? 'use' : 'reload'));
  for (const act of asked) shell.act(act);
  const first = shell.take().acts ?? [];
  assert.ok(JSON.stringify(first).length <= 256 && JSON.stringify([...first, 'use']).length > 256);
  assert.deepEqual([...first, ...(shell.take().acts ?? [])], asked, 'the rest, in order, the tick after');
  shell.act({ account: 'x'.repeat(300) });
  assert.equal(shell.take().acts?.length, 1);
});

test('Meta coming up lets every key go, as macOS sends no keyup for a key let go while Cmd is down', () => {
  const { shell } = shellAt('search');
  hear(shell, [key('w'), key('d')], VIEW);
  assert.equal(controls(shell, null).z, 1);
  hear(shell, [key('Meta', false)], VIEW);
  assert.deepEqual([controls(shell, null).x, controls(shell, null).z], [0, 0]);
});

test("the title's keys: Enter opens the commander screen, V and B the practices, Escape nothing", () => {
  const { shell, score, asked, said, clear } = shellAt('title');
  clear();
  hear(shell, [key('Escape'), key('Enter')], VIEW);
  assert.equal(shell.route, 'commanders');
  assert.deepEqual(shell.take(), {}, 'nothing begins until a commander is chosen');
  assert.deepEqual(score, [{ kind: 'volume', level: 0.78 }]);
  shell.toTitle();
  hear(shell, [key('v')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['practiceVault'] });
  assert.deepEqual(asked, ['film false']);
  clear();
  hear(shell, [key('b')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['throwDrill'] });
  assert.deepEqual(asked, ['film false', 'arms 2']);
  assert.deepEqual(said, [
    {
      kind: 'announce',
      text: 'Throw drill. Hold Q and press 1 to call the Gatling. G throws a frag grenade.',
    },
  ]);
  hear(shell, [pointer('down', 'touch', 300, 200)], VIEW);
  assert.equal(shell.route, 'commanders', 'a press on the title starts it');
});

test('a run joined again goes on through the crossing only from the campaign, never from the title or practice', () => {
  assert.equal(shellAt('title').shell.next, null);
  assert.equal(shellAt('search').shell.next, 'go');
  assert.equal(shellAt('vault', { profile: fileOf({ practice: true, save: 'vault' }) }).shell.next, null);
  const drill = fileOf({ practice: true, drill: true });
  assert.equal(shellAt('search', { profile: drill }).shell.next, null, 'the throw drill');
});

test('Escape pauses at once, lets the pointer go and opens the pause menu; Escape again resumes', () => {
  const { shell, said, score, asked, clear } = shellAt('search');
  hear(shell, [{ kind: 'lock', held: true }], VIEW);
  clear();
  hear(shell, [key('Escape')], VIEW);
  assert.equal(shell.paused, true, 'paused before the tick that applies it');
  assert.equal(shell.playable(), false);
  assert.deepEqual(asked, ['lock false']);
  assert.equal(said.at(-1)?.kind, 'menu');
  assert.equal(shell.route, 'paused');
  assert.deepEqual(score, [{ kind: 'pause', paused: true }]);
  shell.action('p');
  assert.equal(shell.paused, false);
  assert.equal(shell.route, '');
  assert.deepEqual(shell.take(), { acts: ['pause', 'pause'] }, 'the two pauses cancel on the one tick');
  hear(shell, [key('Escape')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['pause'] });
  shell.stepped(runAt('search', { paused: true }), []);
  assert.equal(shell.paused, true, 'the run took the pause');
});

test('a screen shut over play hands the pointer back to the view, with no press, for the mouse alone', () => {
  const { shell, asked, clear } = shellAt('search');
  const free = () => hear(shell, [{ kind: 'lock', held: false }], VIEW);
  const shut = (open: () => void, close: () => void) => {
    hear(shell, [{ kind: 'lock', held: true }], VIEW);
    open();
    assert.equal(asked.at(-1), 'lock false', 'let go for the screen');
    free();
    clear();
    close();
    return asked.filter((ask) => ask.startsWith('lock'));
  };
  const pause = () => shell.action('p');
  assert.deepEqual(shut(pause, pause), ['lock true'], 'a key');
  assert.deepEqual(
    shut(pause, () => shell.choose({ kind: 'resume' })),
    ['lock true'],
    'the button',
  );
  const wrist = () => shell.action('m');
  assert.deepEqual(shut(wrist, wrist), ['lock true'], 'the wrist lowered');
  shell.wrist.reset();
  const byPad = () => {
    shell.padMode = true;
    pause();
  };
  assert.deepEqual(shut(pause, byPad), [], 'a pad needs no pointer');
  const byTouch = () => {
    shell.choose({ kind: 'pointer', touch: true });
    shell.choose({ kind: 'resume' });
  };
  assert.deepEqual(shut(pause, byTouch), [], 'nor a finger');
  shell.choose({ kind: 'pointer', touch: false });
  const title = () => shell.stepped(runAt('title'), [{ kind: 'scene', step: 'title', prev: 'search' }]);
  assert(!shut(pause, title).includes('lock true'), 'the title keeps it free');
});

test('field pause cannot edit an unrevealed commander, commission early or replace the deployed soldier', () => {
  const intro = { seed: 742, vessel: '', livery: 0, commander: false };
  const profile = fileOf({ intro });
  const deployed = shellAt('breach', { profile, context: 'deployment' }, false);
  deployed.shell.togglePause();
  const team = deployed.said.at(-1);
  assert.ok(team?.kind === 'menu' && team.menu?.kind === 'paused');
  assert.equal(team.menu.soldier, fieldIdentity(profile).soldier);
  assert.equal(team.menu.commanderLook, undefined);
  const { shell, said, asked } = shellAt('breach', { profile }, false);
  shell.togglePause();
  const view = said.at(-1);
  assert.ok(view?.kind === 'menu' && view.menu?.kind === 'paused');
  assert.equal(view.menu.anonymous, true);
  assert.ok(!view.menu.canDress);
  assert.equal(view.menu.soldier, undefined, 'the intro pauses on Settings alone');
  assert.equal(view.menu.commanderLook, undefined);
  const frames = asked.length;
  shell.choose({ kind: 'turnCommander', direction: 1 });
  shell.choose({ kind: 'look', look: { ...LOOK, hair: 0 } });
  shell.choose({ kind: 'wardrobe', outfit: 2, headset: 3 });
  shell.choose({ kind: 'history', origin: 0, path: 0 });
  shell.choose({ kind: 'editLook' });
  shell.choose({ kind: 'confirmLook' });
  shell.choose({ kind: 'confirmHistory' });
  shell.choose({ kind: 'commission', name: 'Early', livery: 0 });
  assert.equal(asked.length, frames);
  assert.deepEqual(shell.profile, profile);
  assert.deepEqual(shell.take(), { acts: ['pause'] });
});

/** Every hat bought, and the flight jacket. */
const bought = { headset: 0b1110, outfit: 0b10 };

test('the paused Commander changes among the clothes they have without changing the identity or deployment', () => {
  const { shell, said, asked } = shellAt('breach', { context: 'deployment', profile: fileOf({ wardrobe: bought }) });
  const edit = { kind: 'wardrobe', outfit: LOOK.outfit, headset: 3 } as const;
  shell.choose(edit);
  assert.deepEqual(shell.take(), {});
  shell.togglePause();
  const last = said.at(-1);
  assert.ok(last?.kind === 'menu' && last.menu?.kind === 'paused' && last.menu.canDress);
  assert.deepEqual(last.menu.wardrobe, { outfit: [1, 4], headset: [0, 1, 2, 3] });
  for (const outfit of [-1, 0, 2, 3, 1.2, 5]) shell.choose({ ...edit, outfit });
  shell.choose({ ...edit, headset: 4 });
  assert.deepEqual(shell.profile?.look, LOOK);
  shell.choose({ ...edit, headset: 2 });
  shell.choose(edit);
  assert.equal(asked.at(-1), 'actor');
  assert.deepEqual(shell.profile?.look, { ...LOOK, headset: 3 });
  const drawn = asked.length;
  shell.choose({ ...edit, outfit: 2, trying: true });
  assert.equal(asked.length, drawn + 1, 'the figure shows a locked outfit');
  assert.deepEqual(shell.profile?.look, { ...LOOK, headset: 3 }, 'and the commander does not wear it');
  assert.deepEqual(shell.run?.profile.look, LOOK);
  shell.choose({ kind: 'turnCommander', direction: 1 });
  assert.deepEqual(shell.take(), { acts: ['pause', { wardrobe: { outfit: LOOK.outfit, headset: 3 } }] });
  const profile = fileOf({ look: { ...LOOK, headset: 3 }, wardrobe: bought });
  shell.stepped(runAt('breach', { context: 'deployment', profile, paused: true }), []);
  shell.choose(edit);
  assert.equal(shell.route, 'paused');
  assert.deepEqual(shell.profile, profile);
  assert.deepEqual(shell.take(), {});
});

test('only the matching local crew can relay wardrobe changes to a cleared campaign', () => {
  const edit = { kind: 'wardrobe', owner: 'Kestrel', outfit: LOOK.outfit, headset: 0 } as const;
  const profile = fileOf({ cleared: true, save: 'orbit', wardrobe: bought });
  for (const step of ['orbit', 'meeting'] as const) {
    const state = { profile, paused: step === 'meeting', age: 10 };
    const { shell } = shellAt(step, state, false);
    shell.choose({ ...edit, owner: 'Another' });
    assert.deepEqual(shell.take(), {});
    shell.choose(edit);
    assert.deepEqual(shell.take(), { acts: [{ wardrobe: { outfit: LOOK.outfit, headset: 0 } }] });
    const hosted = shellAt(step, state).shell;
    hosted.choose(edit);
    assert.deepEqual(hosted.take(), {});
  }
  for (const { shell } of [
    shellAt('meeting', { profile, age: 4, paused: true }, false),
    shellAt('orbit', {}, false),
    shellAt('search', { profile: fileOf({ practice: true }) }, false),
    shellAt('create', {}, false),
  ]) {
    shell.choose(edit);
    assert.deepEqual(shell.take(), {});
  }
});

test('the commander profile cannot supply a Starfarer role or origin to a deployment', () => {
  const { shell, said } = shellAt('pad', { context: 'deployment', profile: fileOf({ soldierServicePoints: 12 }) });
  hear(shell, [key('Escape')], VIEW);
  const last = said.at(-1);
  assert.ok(last?.kind === 'menu' && last.menu?.kind === 'paused');
  assert.equal('soldierRank' in last.menu, false);
  assert.equal('outfit' in last.menu, false);
});

const healthy = { ...runAt('pad').p, hp: 100 };

test('wounded in the field, F, D-pad left and the slot raise a Medpatch, which the room picks', () => {
  const field = { credits: 2, alloy: 0, plate: [], medkit: [1, 0, 2, 0, 0] };
  const still = { action: 'idle', p: 0, linkIn: false, linkOut: false, connected: false } as const;
  for (const more of [{}, { context: 'deployment' }, { blade: { ...still, drawn: true, ready: true } }] as const) {
    const { shell } = shellAt('pad', {
      ...more,
      profile: fileOf({ haul: { bank: field, field } }),
    });
    painted(shell);
    hear(shell, [key('f')], VIEW);
    controls(shell, padOf([14]));
    hear(shell, [pointer('down', 'touch', 195, 352), pointer('up', 'touch', 195, 352)], VIEW);
    assert.equal(shell.route, '');
    assert.deepEqual(shell.take(), { acts: ['utility', 'utility', 'utility'] });
  }
});

test('at full health, F and D-pad left inspect the carried utility once, without spending it or firing', () => {
  const field = { credits: 2, alloy: 0, plate: [], medkit: [1, 0, 2, 0, 0] };
  const bank = { ...field, medkit: [0, 0, 0, 0, 4] };
  for (const pad of [false, true]) {
    const { shell, said } = shellAt('pad', {
      context: 'deployment',
      p: healthy,
      profile: fileOf({ haul: { bank, field } }),
    });
    if (pad) {
      assert.equal(controls(shell, padOf([14, 7])).fire, false);
      controls(shell, padOf([14]));
    } else hear(shell, [key('F'), key('F', true, true)], VIEW);
    const result = said.at(-1);
    assert.ok(result?.kind === 'menu' && result.menu?.kind === 'paused');
    assert.equal(result.menu.focus, 'utility');
    assert.equal(result.menu.pad, pad);
    assert.deepEqual(result.menu.haul?.field.medkit, [1, 0, 2, 0, 0]);
    assert.deepEqual(shell.take(), { acts: ['pause'] });
  }
});

test('Starfarer opens for the field mission and stays available through the encounter transitions', () => {
  for (const step of [
    'search',
    'breach',
    'survivors',
    'throw',
    'inbound',
    'heavy',
    'vault',
    'awaken',
    'boss',
    'exit',
    'emerge',
    'pad',
    'siege',
    'strafe',
    'extract',
  ]) {
    assert.ok(inMission(step), step);
    assert.equal(pauseContext({ step }), 'intro', step);
    assert.equal(pauseContext({ step, context: 'deployment' }), 'deployment', step);
    assert.equal(pauseContext({ step, context: 'deployment', practice: true }), 'intro', step);
    assert.equal(pauseContext({ step, context: 'deployment', drill: true }), 'intro', step);
    assert.ok(!inMission(step, true), step);
    assert.ok(!inMission(step, false, true), step);
  }
  for (const step of [
    'title',
    'crossing',
    'survey',
    'descent',
    'account',
    'wake',
    'create',
    'history',
    'eyes',
    'radio',
    'transit',
    'meeting',
    'orbit',
    'court',
    'unknown',
  ]) {
    assert.ok(!inMission(step), step);
    assert.notEqual(pauseContext({ step, context: 'deployment' }), 'deployment', step);
  }
});

test('intro combat pauses for settings and ignores stale roster, equipment and wardrobe actions', () => {
  const field = { credits: 40, alloy: 1, plate: [], medkit: [2] };
  const profile = fileOf({ cleared: true, save: 'orbit', soldierServicePoints: 23, haul: { bank: field, field } });
  for (const step of ['radio', 'search', 'breach', 'awaken', 'boss', 'pad', 'extract', 'meeting'] as const) {
    const { shell, said, asked, clear } = shellAt(step, { profile }, false);
    clear();
    hear(shell, [key('i'), key('F')], VIEW);
    shell.togglePause('utility');
    shell.togglePause('buffs');
    assert.equal(shell.route, '', step);
    // A wounded soldier's F raises a Medpatch wherever the field allows the slot.
    const raised = stageOf(step).frags && inMission(step);
    assert.deepEqual(shell.take(), raised ? { acts: ['utility'] } : {}, step);
    hear(shell, [key('P')], VIEW);
    const result = said.at(-1);
    assert.ok(result?.kind === 'menu' && result.menu?.kind === 'paused', step);
    const menu = result.menu;
    assert.equal(menu.context, 'intro', step);
    assert.equal(menu.primary, null);
    assert.equal(menu.support, null);
    assert.equal(menu.canOperate, false);
    for (const field of [
      'localCrew',
      'commanderLook',
      'canDress',
      'social',
      'commandBank',
      'haul',
      'focus',
      'inspectBuffs',
    ])
      assert.equal(field in menu, false, field);
    shell.choose({ kind: 'packAction', action: 'reload' });
    shell.choose({ kind: 'armory', selection: { foundry: 'Dorset', variant: 0, sight: 0 } });
    shell.choose({ kind: 'wardrobe', outfit: 2, headset: 3 });
    shell.choose({ kind: 'turnCommander', direction: 1 });
    assert.ok(!asked.includes('actor'));
    assert.equal(shell.route, 'paused');
    assert.deepEqual(shell.take(), { acts: ['pause'] });
    assert.deepEqual(shell.profile, profile);
    shell.stepped(runAt(step, { profile, paused: true }), []);
    shell.choose({ kind: 'resume' });
    assert.equal(shell.route, '');
    assert.deepEqual(shell.take(), { acts: ['pause'] });
  }
});

test('practice, drill and out-of-mission shortcuts cannot open Starfarer or act on equipment', () => {
  const field = { credits: 40, alloy: 1, plate: [], medkit: [1] };
  for (const [step, flags] of [
    ['pad', {}],
    ['boss', { practice: true }],
    ['throw', { drill: true }],
    ['orbit', { cleared: true }],
  ] as const) {
    const profile = fileOf({ ...flags, haul: { bank: field, field } });
    const { shell } = shellAt(step, { profile });
    painted(shell);
    hear(shell, [key('i'), key('f')], VIEW);
    controls(shell, padOf([14]));
    shell.togglePause('utility');
    assert.equal(shell.route, '');
    // Only the intro's field raises a Medpatch, through F and D-pad left; nothing opens Starfarer.
    assert.deepEqual(shell.take(), step === 'pad' ? { acts: ['utility', 'utility'] } : {});
    controls(shell, padOf([9]));
    assert.equal(shell.route, 'paused');
    shell.choose({ kind: 'packAction', action: 'reload' });
    assert.deepEqual(shell.take(), { acts: ['pause'] });
    assert.equal(shell.route, 'paused');
  }
});

test('intro and drill keep throw and normal pause on touch without exposing Starfarer', () => {
  const field = { credits: 40, alloy: 1, plate: [], medkit: [1] };
  for (const profile of [fileOf({ drill: true, practice: true }), fileOf({ haul: { bank: field, field } })]) {
    const { shell, said } = shellAt(profile.drill ? 'throw' : 'pad', { profile });
    painted(shell);
    const tap = (x: number, y: number) =>
      hear(shell, [pointer('down', 'touch', x, y), pointer('up', 'touch', x, y)], VIEW);
    tap(195, 352);
    assert.equal(shell.route, '');
    assert.deepEqual(shell.take(), profile.drill ? {} : { acts: ['utility'] });
    tap(212, 399);
    assert.deepEqual(shell.take(), { acts: ['frag'] });
    tap(...spot(touchButtons().find((button) => button[4] === 'pause')!));
    assert.equal(shell.route, 'paused');
    const result = said.at(-1);
    assert.ok(result?.kind === 'menu' && result.menu?.kind === 'paused');
    assert.equal(result.menu.context, 'intro');
  }
});

test('utility inspection ignores bank loot, practice and the open wrist', () => {
  const bank = { credits: 0, alloy: 0, plate: [], medkit: [1, 0, 0, 0, 0] };
  const haul = { bank, field: bank };
  for (const profile of [
    fileOf({ haul: { bank, field: { ...bank, medkit: [0] } } }),
    fileOf({ haul, practice: true }),
  ]) {
    const { shell } = shellAt('pad', { context: 'deployment', profile });
    hear(shell, [key('f')], VIEW);
    controls(shell, padOf([14]));
    assert.equal(shell.paused, false);
    assert.deepEqual(shell.take(), {});
  }
  const { shell } = shellAt('pad', { context: 'deployment', profile: fileOf({ haul }) });
  hear(shell, [key('m'), key('f')], VIEW);
  controls(shell, padOf([14]));
  assert.equal(shell.wrist.active, true);
  assert.equal(shell.paused, false);
  assert.deepEqual(shell.take(), {});
});

test('the page hidden pauses a step in play, but not the orbit', () => {
  const { shell, score } = shellAt('search');
  shell.shown(true);
  assert.equal(shell.paused, true);
  assert.deepEqual(score.at(-1), { kind: 'pause', paused: true });
  const orbit = shellAt('orbit');
  orbit.shell.shown(true);
  assert.equal(orbit.shell.paused, false);
});

test('a solo campaign names its pilot in the current room without requesting credentials or rejoining', async () => {
  const { shell, said, asked, clear } = shellAt('crossing', {}, false);
  shell.stepped(runAt('account'), [scene('account', 'crossing')]);
  assert.deepEqual(said.at(-1), {
    kind: 'menu',
    menu: { kind: 'account', storable: true, online: false, discord: false },
    prefs: PREFS,
  });
  clear();
  shell.choose({ kind: 'signIn', alias: 'Orion', password: 'ignored1' });
  shell.choose({ kind: 'register', alias: 'Orion', password: 'ignored1' });
  await Promise.resolve();
  assert.deepEqual(shell.take(), {});
  shell.choose({ kind: 'localPilot', alias: 'Orion_17' });
  assert.deepEqual(shell.take(), { acts: [{ account: 'Orion_17' }] });
  assert.deepEqual(asked, []);
});

test('a solo callsign cannot be submitted online or outside registration', () => {
  for (const { shell, clear, asked } of [shellAt('account'), shellAt('search', {}, false)]) {
    clear();
    shell.choose({ kind: 'localPilot', alias: 'Orion_17' });
    assert.deepEqual(shell.take(), {});
    assert.deepEqual(asked, []);
  }
});

test("the account form's entry: refused, the accounts' words go back; taken, the alias is the run's; signed in, the room is joined again for that account's commanders", async () => {
  const { shell, said, asked, answers, clear } = shellAt('account');
  clear();
  answers.push('That callsign is taken.');
  shell.choose({ kind: 'register', alias: 'Kestrel', password: 'hunter22' });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(said, [{ kind: 'accountRefused', why: 'That callsign is taken.' }]);
  assert.deepEqual(shell.take(), {});
  shell.choose({ kind: 'signIn', alias: 'Kestrel', password: 'hunter22' });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(shell.take(), {}, "the guest's own run takes nothing of the account's");
  assert.deepEqual(asked, ['register Kestrel', 'signIn Kestrel', 'rejoin']);
  assert.equal(shell.next, 'choose');
  const fresh = shellAt('account');
  fresh.shell.choose({ kind: 'register', alias: 'Kestrel', password: 'hunter22' });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(fresh.shell.take(), { acts: [{ account: 'Kestrel' }] });
});

test('a room joined again while the accounts answer still plays as the account signed in to, or takes the name', async () => {
  for (const kind of ['signIn', 'register'] as const) {
    const { shell, asked } = shellAt('account');
    shell.choose({ kind, alias: 'Kestrel', password: 'hunter22' });
    shell.made(runAt('title'), []);
    shell.goOn();
    shell.take();
    await Promise.resolve();
    await Promise.resolve();
    if (kind === 'signIn') {
      assert.equal(asked.at(-1), 'rejoin');
      assert.equal(shell.next, 'choose');
      continue;
    }
    shell.stepped(runAt('account'), [scene('account', 'crossing')]);
    assert.deepEqual(shell.take(), { acts: [{ account: 'Kestrel' }] }, 'the form is not asked again');
  }
});

test('only the commissioning form previews hull colors and commits a single valid registry entry', () => {
  const intro = { seed: 742, vessel: '', livery: 0, commander: false };
  const profile = fileOf({ intro });
  const { shell, said } = shellAt('transit', { profile });
  shell.choose({ kind: 'commission', name: 'Early', livery: 1 });
  shell.stepped(runAt('commission', { profile }), [scene('commission', 'transit')]);
  assert.deepEqual(said.at(-1), {
    kind: 'menu',
    menu: { kind: 'commission', recruit: fieldIdentity(profile).name, name: 'Iron Vow', livery: 0 },
    prefs: PREFS,
  });
  for (let livery = 0; livery < 48; livery++) {
    shell.choose({ kind: 'livery', vessel: 'Night Watch', livery });
    assert.equal(shell.profile?.intro?.livery, livery);
  }
  for (const livery of [-1, 3.5, 48, NaN]) {
    shell.choose({ kind: 'livery', vessel: 'Wrong Ship', livery });
    shell.choose({ kind: 'commission', name: 'Wrong Ship', livery });
  }
  assert.equal(shell.profile?.intro?.livery, 47);
  assert.equal(shell.profile?.intro?.vessel, 'Night Watch');
  assert.deepEqual(shell.run?.profile.intro, intro);
  shell.choose({ kind: 'commission', name: '<script>', livery: 2 });
  shell.choose({ kind: 'commission', name: 'Night Watch', livery: 47 });
  assert.deepEqual(shell.take(), { acts: [{ commission: { name: 'Night Watch', livery: 47 } }] });
  assert.equal(shell.run?.profile.intro?.vessel, '');
  const home = fileOf({ intro: { ...intro, vessel: 'Night Watch', livery: 47 } });
  shell.stepped(runAt('boarding', { profile: home }), [scene('boarding', 'commission')]);
  assert.equal(shell.route, '');
  shell.choose({ kind: 'livery', vessel: 'Night Watch', livery: 1 });
  assert.equal(shell.profile?.intro?.livery, 47);
  shell.stepped(runAt('create', { profile: home }), [scene('create', 'boarding')]);
  const appearance = said.at(-1);
  assert.ok(appearance?.kind === 'menu' && appearance.menu?.kind === 'create');
  assert.equal(appearance.menu.alias, profile.alias);
  assert.equal(appearance.menu.vesselName, 'Night Watch');
  shell.stepped(runAt('history', { profile: home }), [scene('history', 'create')]);
  assert.deepEqual(said.at(-1), {
    kind: 'menu',
    menu: { kind: 'history', alias: profile.alias, origin: 4, path: 1, vesselName: 'Night Watch' },
    prefs: PREFS,
  });
  shell.choose({ kind: 'history', origin: 8, path: 5 });
  shell.choose({ kind: 'editLook' });
  assert.deepEqual(shell.take(), { acts: [{ editLook: { origin: 8, path: 5 } }] });
  assert.equal(shell.profile?.starter, 'Crimson');
});

test('a vessel in service is renamed and painted from its deck, or left as it was', () => {
  const intro = { seed: 742, vessel: 'Night Watch', livery: 5, commander: true };
  const profile = fileOf({ intro, cleared: true, save: 'orbit', pledge: 'Dorset' });
  const { shell, asked } = shellAt('orbit', { profile });
  shell.choose({ kind: 'commission', name: 'Early', livery: 1 });
  assert.deepEqual([shell.take(), shell.registry.age], [{}, undefined], 'the deck alone takes no registry');
  shell.registry.open();
  shell.stepped(runAt('orbit', { profile, t: 5 }), []);
  assert.equal(shell.registry.age, 2);
  shell.choose({ kind: 'livery', vessel: 'Far Meridian', livery: 30 });
  assert.deepEqual(shell.profile?.intro, { ...intro, vessel: 'Far Meridian', livery: 30 });
  shell.choose({ kind: 'resume' });
  assert.equal(asked.at(-1), 'lock true', 'the pointer is the deck’s again');
  assert.deepEqual([shell.route, shell.registry.age, shell.profile?.intro], ['', undefined, intro]);
  assert.deepEqual(shell.take(), {});
  shell.registry.open();
  shell.choose({ kind: 'livery', vessel: 'Far Meridian', livery: 30 });
  shell.choose({ kind: 'commission', name: 'Ab', livery: 30 });
  assert.equal(shell.route, 'commission', 'a refused name keeps the registry open');
  shell.choose({ kind: 'commission', name: 'Far Meridian', livery: 30 });
  assert.equal(shell.route, '');
  assert.equal(shell.profile?.intro?.vessel, 'Far Meridian', 'the old name never shows again before the room has it');
  assert.deepEqual(shell.take(), { acts: [{ commission: { name: 'Far Meridian', livery: 30 } }] });
  const kept = { ...profile, intro: { ...intro, vessel: 'Far Meridian', livery: 30 } };
  shell.stepped(runAt('orbit', { profile: kept }), []);
  assert.deepEqual(shell.profile, kept);
});

test('the old wreck record keeps its weapon issue for a campaign predating the registry', () => {
  const { shell, said } = shellAt('eyes');
  shell.stepped(runAt('history'), [scene('history', 'eyes')]);
  const view = said.at(-1);
  assert.ok(view?.kind === 'menu' && view.menu?.kind === 'history');
  assert.equal(view.menu.vesselName, undefined);
  assert.equal(view.menu.issue?.[1]?.name, 'Claret');
});

test("the forms' changes are kept until they are confirmed, and confirmed as acts", () => {
  const { shell } = shellAt('history');
  shell.choose({ kind: 'history', origin: 2, path: 3 });
  assert.equal(shell.profile?.origin, 2);
  shell.choose({ kind: 'confirmHistory' });
  assert.deepEqual(shell.take(), { acts: [{ history: { origin: 2, path: 3 } }] });
  const create = shellAt('create');
  create.shell.choose({ kind: 'look', look: { ...LOOK, hair: 4 } });
  create.shell.choose({ kind: 'confirmLook' });
  assert.deepEqual(create.shell.take(), { acts: [{ look: { ...LOOK, hair: 4 } }] });
});

test("a change of the run's settings is an act; the volume only the score's", () => {
  const { shell, score, clear } = shellAt('search');
  clear();
  shell.heardPrefs({ ...PREFS, volume: 0.5 });
  assert.deepEqual(shell.take(), {});
  shell.heardPrefs({ ...PREFS, volume: 0.5, story: true });
  assert.deepEqual(shell.take(), { acts: [{ options: { assist: true, story: true, steady: false } }] });
  assert.deepEqual(score, [
    { kind: 'volume', level: 0.5 },
    { kind: 'volume', level: 0.5 },
  ]);
});

test('speech volume stays on the page, even when muted or set to zero at startup', () => {
  const { shell, score } = shellAt('title');
  shell.heardPrefs({ ...PREFS, speech: 0 });
  shell.goOn();
  assert.deepEqual(shell.take(), { acts: ['begin'] });
  shell.heardPrefs({ ...PREFS, speech: 0.3 });
  shell.action('u');
  shell.action('u');
  assert.deepEqual(shell.take(), {});
  assert.deepEqual(score, [
    { kind: 'volume', level: 0.78, speech: 0 },
    { kind: 'volume', level: 0.78, speech: 0 },
    { kind: 'volume', level: 0.78, speech: 0.3 },
    { kind: 'volume', level: 0, speech: 0.3 },
    { kind: 'volume', level: 0.78, speech: 0.3 },
  ]);
});

test('only the resolved caption speaks, once through pause and once again on a new run', () => {
  const { shell, score } = shellAt('radio', { age: 1, t: 4 });
  const calls = () => score.filter((cmd) => cmd.kind === 'blurb');
  const first = calls()[0]!;
  assert.equal(first.line?.speaker, 'Venn');
  assert.equal(first.line?.text, 'Search Four, come in. Kestrel, do you read?');
  assert.equal(first.line.text, shell.run?.note?.text);
  assert.ok(Math.abs(first.offset - 0.35) < 1e-6);
  shell.stepped(runAt('radio', { age: 1, t: 4, paused: true }), []);
  shell.stepped(runAt('radio', { age: 1.1, t: 4.1 }), [{ kind: 'announce', text: 'Venn · Old radio' }]);
  assert.deepEqual(calls(), [first]);
  const stop = { kind: 'blurb', line: null, offset: 0 };
  shell.made(runAt('radio', { age: 1, t: 4 }), []);
  assert.deepEqual(calls(), [first, stop, first]);
  shell.stepped(runAt('wake'), [scene('wake', 'radio')]);
  shell.stepped(runAt('wake'), []);
  assert.deepEqual(calls(), [first, stop, first, stop]);
});

test('raising the wrist interrupts the caption, lowering it rejoins at its current position', () => {
  const { shell, score } = shellAt('siege', { age: 1, t: 21 });
  shell.action('m');
  shell.stepped(runAt('siege', { age: 2, t: 22 }), []);
  shell.action('m');
  shell.stepped(runAt('siege', { age: 3, t: 23 }), []);
  shell.stepped(runAt('siege', { age: 4, t: 24, dead: true }), []);
  const voices = score.filter((cmd) => cmd.kind === 'blurb');
  assert.deepEqual(
    voices.map(({ line, offset }) => [line?.speaker, offset]),
    [
      ['Venn', 1],
      [undefined, 0],
      ['Venn', 3],
      [undefined, 0],
    ],
  );
});

test('Court boarding asks the room for the deck only from the finished meeting', () => {
  const meeting = { age: 10, paused: true, profile: fileOf({ save: 'orbit', cleared: true }) };
  const { shell } = shellAt('meeting', meeting);
  shell.act({ account: 'x'.repeat(240) });
  assert.equal(shell.boardVessel(), true);
  assert.equal(shell.boardVessel(), true);
  assert.ok(!shell.take().acts?.includes('boardVessel'));
  assert.equal(shell.boarding, true);
  assert.deepEqual(shell.take().acts, ['boardVessel']);
  assert.equal(shell.boarding, false);
  shell.boardVessel();
  shell.made(runAt('title'), []);
  assert.equal(shell.boarding, false);
  for (const fields of [
    { paused: false },
    { age: 7 },
    { dead: true },
    { profile: fileOf() },
    { profile: fileOf({ ...meeting.profile, save: 'search' }) },
    { profile: fileOf({ ...meeting.profile, practice: true }) },
  ]) {
    const denied = shellAt('meeting', { ...meeting, ...fields }).shell;
    assert.equal(denied.boardVessel(), false);
    assert.equal(denied.take().acts, undefined);
  }
  const deck = shellAt('orbit', { ...meeting, paused: false }).shell;
  assert.equal(deck.boardVessel(), true);
  assert.equal(deck.take().acts, undefined);
});

test("an enemy's sound is sent with its place, and the ear follows the player only while it may still play", () => {
  const { shell, score, clear } = shellAt('search');
  const tick = (t: number, yaw: number) => {
    const run = runAt('search');
    return { ...run, t, p: { ...run.p, x: 1, z: 2, yaw } };
  };
  shell.stepped(tick(10, 0), []);
  clear();
  shell.stepped(tick(10.1, 0), [{ kind: 'fx', name: 'husk', pan: 0.3, voice: 'husk', at: [5, 6] }]);
  assert.deepEqual(score, [
    { kind: 'ear', ear: { x: 1, z: 2, yaw: 0 } },
    { kind: 'fx', voice: 'husk', pan: 0.3, at: [5, 6] },
  ]);
  clear();
  shell.stepped(tick(10.2, 0), []);
  assert.deepEqual(score, [], 'standing still says nothing');
  shell.stepped(tick(10.3, 1), []);
  assert.deepEqual(score, [{ kind: 'ear', ear: { x: 1, z: 2, yaw: 1 } }]);
  clear();
  shell.stepped(tick(18.2, 2), []);
  assert.deepEqual(score, []);
});
