import { test } from 'node:test';
import { capacity } from '../../../shared/union/catalog.ts';
import { difficultyLevels } from '../../../shared/crew/commanderCareer.ts';
import { HEALS } from '../../../shared/crew/medical.ts';
import { rankNames, serviceThresholds } from '../../../shared/crew/serviceRank.ts';
import { PADS } from '../../../shared/rooms/rally.ts';
import { answers } from './factsForTests.ts';

test('levels, ranks, wounds and squads are told from their own tables', () => {
  answers([
    ['when does hard unlock', 'level_open'],
    ['what level do i need for grim', 'level_open'],
    ['how much xp for level 5', 'level_need'],
    ['how many points until sergeant', 'rank_points'],
    ['how long do my soldiers take to heal', 'heal_time'],
    ['what are the odds a soldier dies if left behind', 'death_odds'],
    ['how many of us can go on a mission', 'squad_size'],
    ['how many medpatches do i carry', 'carry_count'],
    ['how many frags do we get', 'carry_count'],
    ['how many perks does a legendary gun have', 'perk_count'],
    ['how much damage does a gun level give', 'gun_level'],
    ['what level is brutal', 'level_open'],
    ['im level 4 can i do hard', 'level_open'],
    ['how long is my guy out for if hes injured', 'heal_time'],
    ['if i leave her behind does she die', 'death_odds'],
    ['whats the chance he makes it if i carry him out', 'death_odds'],
    ['can we bring 5 people', 'squad_size'],
    ['whats the max squad', 'squad_size'],
    ['how many grenades does each soldier get', 'carry_count'],
    ['what rank comes after trooper and how many points', 'rank_points'],
    ['when do the perks on my gun wake up', 'perk_count'],
  ]);
});

test('the numbers are those of the tables', () => {
  const hard = difficultyLevels[2];
  answers([
    [`im level ${hard} can i do hard`, 'level_open', /^Yes/],
    [`im level ${hard - 1} can i do hard`, 'level_open', /^Not yet/],
    ['how long do my soldiers take to heal', 'heal_time', new RegExp(`^(?:${HEALS / 60_000} minutes|An hour)`)],
    ['whats the max squad', 'squad_size', new RegExp(`^${PADS}`)],
    [`can we bring ${PADS + 1} people`, 'squad_size', /^No/],
    [`can we bring ${PADS} people`, 'squad_size', /^Yes/],
    ['whats the max size of a union', 'union_size', new RegExp(`\\b${capacity}\\b`)],
  ]);
  for (const rank of [1, 2, 3, 4])
    answers([[`how many points for ${rankNames[rank]}`, 'rank_points', new RegExp(`^${serviceThresholds[rank]} `)]]);
});
