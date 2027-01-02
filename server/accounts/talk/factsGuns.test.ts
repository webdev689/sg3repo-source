import { test } from 'node:test';
import { archetypesFor, type Foundry, FOUNDRY_MODELS, weaponStats } from '../../../shared/armory.ts';
import { answers } from './factsForTests.ts';

test('guns, blades, armor and parts are told from the armory', () => {
  answers([
    ['how much damage does the claret do', 'gun_damage'],
    ['whats the dmg on a longwatch', 'gun_damage'],
    ['how hard does a sniper hit', 'gun_damage'],
    ['damage on burst for the thresher? how much', 'gun_damage'],
    ['how fast does the barrage fire', 'gun_rate'],
    ['how many rounds in a sentry mag', 'gun_mag'],
    ['how big is the claret mag', 'gun_mag'],
    ['what range is the breacher good to', 'gun_range'],
    ['how far does a shotgun reach', 'gun_range'],
    ['how long to reload the oracle', 'gun_reload'],
    ['what is the undertow', 'gun_about'],
    ['is the marshal any good', 'gun_about'],
    ['which faction makes the sickle', 'gun_about'],
    ['claret or sentry, which is better', 'gun_compare'],
    ['rouge vs insurgent', 'gun_compare'],
    ['does the sniper hit harder than the shotgun', 'gun_compare'],
    ['which has more range, claret or barrage', 'gun_compare'],
    ['what gun should i bring for armor', 'gun_armor'],
    ['best weapon against bulwarks', 'gun_armor'],
    ['best weapon against bulwarks // why', 'gun_armor'],
    ['which gun for crowds', 'gun_crowd'],
    ['whats good against swarms, which gun', 'gun_crowd'],
    ['which gun has the longest range', 'gun_most'],
    ['what gun hits the hardest', 'gun_most'],
    ['which gun fires fastest', 'gun_most'],
    ['how much damage does the honorblade do', 'blade_damage'],
    ['which blade hits hardest', 'blade_damage'],
    ['how much health does a siege vest give', 'armor_worth'],
    ['what does a field helm do', 'armor_worth'],
    ['what does a laser sight do', 'part_worth'],
    ['claret damage?', 'gun_damage'],
    ['how much dmg does claret do // and the sentry', 'gun_damage'],
    ['how much dmg does claret do // range?', 'gun_range'],
    ['how much dmg does claret do // on burst?', 'gun_damage'],
    ['hows the rogue compare to the oracle', 'gun_compare'],
    ['whats better for me, firmament or horizon', 'gun_compare'],
    ['difference between low and high fire rate on the sickle', 'gun_damage'],
    ['does burst do more damage than high on the horizon', 'gun_damage'],
    ['what should i use on a bulwark, sniper or shotgun', 'gun_armor'],
    ['i keep getting swarmed by skitters. what gun', 'gun_crowd'],
    ['what reaches furthest out of all the guns', 'gun_most'],
    ['strongest gun in the game?', 'gun_most'],
    ['is the cleaver better than the honorblade', 'blade_damage'],
    ['whats a siege vest good for', 'armor_worth'],
    ['is armor worth it', 'armor_worth'],
  ]);
});

test('every gun has the damage, rate and range the armory gives it', () => {
  for (const foundry of Object.keys(FOUNDRY_MODELS) as Foundry[])
    for (const [model, name] of FOUNDRY_MODELS[foundry].entries()) {
      const { damage, rpm, range } = weaponStats(model * 2, archetypesFor(model * 2)[0]);
      answers([
        [`how much damage does the ${name} do`, 'gun_damage', new RegExp(`\\b${damage} a round`)],
        [`how fast does the ${name} fire`, 'gun_rate', new RegExp(`\\b${rpm} a minute`)],
        [`how far does the ${name} reach`, 'gun_range', new RegExp(`\\b${range} m`)],
      ]);
    }
});

test('a follow-up asks the same of another gun, or more of the same one', () => {
  const { range } = weaponStats(0, archetypesFor(0)[0]);
  answers([
    ['how much damage does the claret do // what about the breacher', 'gun_damage', /100 a round/],
    ['how much damage does the claret do // and its range', 'gun_range', new RegExp(`\\b${range} m`)],
    ['which gun for armor // why', 'gun_armor', /shoulders/],
  ]);
});

test('a question of what a gun is gets a yes or a no', () => {
  answers([
    ['is the breacher a shotgun', 'gun_about', /^Yes/],
    ['is the carmine a sniper', 'gun_about', /^No/],
    ['is claret crimson', 'gun_about', /^Yes/],
  ]);
});
