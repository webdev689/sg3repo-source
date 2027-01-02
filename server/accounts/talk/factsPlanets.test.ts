import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLANETS } from '../../../shared/war/galaxy.ts';
import { needed } from './factsPlanets.ts';
import { answers, offersTo } from './factsForTests.ts';

test('a planet and its regions are told as the map has them', () => {
  answers([
    ["who's got tern rn", 'planet_holder', /(3 of 5)/i],
    ['who holds kestrel these days', 'planet_holder', /all 5/i],
    ['whose is bastion', 'planet_holder', /Dorset has all 6/i],
    ["so who's in charge on juniper", 'planet_holder', /Collective has all 6/i],
    ['hows nacre looking', 'planet_holder', /Crimson|control|we/i],
    ['do we control tern', 'planet_control', /Yes. We have 3 of 5/i],
    ['is thorn contested', 'planet_control', /Yes/i],
    ['have we got control of rusk yet', 'planet_control', /No. We have 2 of 6.*4/i],
    ['how many regions do we have on vitria', 'planet_count', /^2 of 6|^we have 2/i],
    ['how many does dorset have on rusk', 'planet_count', /3 of 6/i],
    ['how many more do we need on rusk for control', 'control_need', /^2 more/i],
    ['how far off control are we on suture', 'control_need', /^2 more/i],
    [
      'quick math check, planet has 6 regions and we hold 3. thats not control yet right',
      'control_rule',
      /Not yet. 3 of 6/i,
    ],
    [
      'quick math check, planet has 6 regions and we hold 3. thats not control yet right // so one more and its ours',
      'control_rule',
      /Yes. 4 of 6/i,
    ],
    [
      'planet with 6 regions and we hold 3, control? // so 1 more and its ours // and say it works what are we at',
      'control_rule',
      /4 of 6/i,
    ],
    ["we've got 3 of 7, is that control", 'control_rule', /takes 4/i],
    ['what counts as control of a planet', 'control_rule', /half/i],
    ['how many regions do you need to control a planet', 'control_rule', /half/i],
    ['is half enough for control', 'control_rule', /half/i],
    ['who has cold harbor', 'planet_holder', /We have Cold Harbor, on Tern/i],
    ['whose is signal hill at the moment', 'planet_holder', /Dorset.*fought over/i],
    ['where is cold harbor', 'place_where', /Tern/i],
    ['what planet is steam bell on', 'place_where', /Spar/i],
    ['is nine islands on mire or cress', 'place_where', /Mire/i],
    ['wheres the old grave', 'place_where', /Cairn/i],
    ['how many regions are there on lark', 'planet_regions', /^7/i],
    ['what regions does tern have', 'planet_regions', /^5.*Cold Harbor/i],
    ['what kind of planet is calyx', 'planet_kind', /ocean/i],
    ['is flint an ice planet', 'planet_kind', /Yes/i],
    ['which planets are ice', 'planet_kind', /Tern.*Farwatch/i],
    ['is parch cold', 'planet_kind', /No.*desert/i],
    ['can you land on aurum', 'planet_land', /gas giant/i],
    ['can we land on tern', 'planet_land', /Yes/i],
    ['what borders tern', 'planet_near', /Juniper/i],
    ['which planets are next to sylva', 'planet_near', /Thorn and Cress/i],
    ['yo is ember still ours or did we lose it', 'planet_control'],
    ["who's holding thorn // and ember", 'planet_holder', /Ember/i],
    ["who's holding thorn // what about ember then", 'planet_holder', /Ember/i],
    ["who's holding thorn // how many regions do we have there", 'planet_count', /Thorn/i],
    ["who's holding rusk // how many more do we need", 'control_need', /2 more/i],
    ['hey which side has marl', 'planet_holder', /Marl/i],
    ['did dorset take suture', 'planet_holder', /Suture/i],
    ['anybody actually holding flint?', 'planet_holder', /Flint/i],
    ['can u tell me who owns Farwatch please', 'planet_holder', /Farwatch/i],
    ['is juniper fully theirs', 'planet_holder', /Collective/i],
    ["what's the split on vitria", 'planet_holder', /Vitria/i],
    ['so 4 of 7 would do it?', 'control_rule', /Yes. 4 of 7/i],
    ['we only need one more on suture right', 'control_need', /No|2 more/i],
    ['the saturnians have 2 of 6 and we have 3, is it ours', 'control_rule'],
    ['if a planet has 5 regions how many is control', 'control_rule', /3/i],
    ['whats the difference between controlled and dominated', 'control_rule', /all/i],
    ['how many regions is enough on a planet with 7', 'control_rule', /4/i],
    ['where do i find hush pass', 'place_where', /Cairn/i],
    ['coldharbor is on which planet again', 'place_where', /Tern/i],
    ['which planet has gate eleven', 'place_where', /Bastion/i],
    ['is there a place called split mirror? where', 'place_where', /Thorn/i],
    ['what places can you fight at on spar', 'planet_regions', /4/i],
    ['name the regions on briar', 'planet_regions', /5/i],
    ['somewhere warm, any desert planets?', 'planet_kind', /Parch/i],
    ['i like snow. which planets have snow', 'planet_kind', /Tern/i],
    ['can i land on ferro or not', 'planet_land', /No/i],
    ['whats near calyx', 'planet_near'],
  ]);
});

test('control is more than half, whatever the planet', () => {
  assert.deepEqual([4, 5, 6, 7].map(needed), [3, 3, 4, 4]);
  answers([
    ["we've got 3 of 7, is that control", 'control_rule', /^Not yet/],
    ['so 4 of 7 would do it?', 'control_rule', /^Yes/],
    [
      'planet has 6 regions and we hold 3, thats not control yet right // and one more and its ours',
      'control_rule',
      /^Yes. 4 of 6/,
    ],
  ]);
});

test('every planet has a kind, its neighbors and its regions', () => {
  for (const { id, terrain, regions } of PLANETS.values()) {
    if (id === 'raum') continue;
    answers([
      [`what kind of planet is ${id}`, 'planet_kind'],
      [`what borders ${id}`, 'planet_near'],
      [`can i land on ${id}`, 'planet_land', terrain === 'gas' ? /^No/ : /./],
    ]);
    if (terrain !== 'gas')
      answers([[`how many regions does ${id} have`, 'planet_regions', new RegExp(`^${regions.length} on`)]]);
  }
});

test('a planet nobody named is not guessed', () => {
  assert.deepEqual(offersTo(['is it contested']), []);
  assert.deepEqual(offersTo(['how many more do we need']), []);
});
