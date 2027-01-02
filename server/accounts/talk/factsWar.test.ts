import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin } from '../../../shared/war/war.ts';
import { HOUR_NOW } from '../../../shared/war/warForTests.ts';
import { answers, offersTo } from './factsForTests.ts';
import { listener } from './talkForTests.ts';

test('the war is told as it stands', () => {
  answers([
    ['any fronts open right now', 'front_list'],
    ['where is the fighting tonight', 'front_list'],
    ['what fights are open', 'front_list', /Signal Hill/i],
    ['how close is the fight on tern', 'front_here'],
    ['hows the front at south cut going', 'front_here'],
    ['is there a fight on moth', 'front_here', /No open fight/i],
    ['who is winning at signal hill', 'front_here'],
    ['which front is closest to done', 'front_close', /Signal Hill/i],
    ['which fight needs help most', 'front_close', /Signal Hill/i],
    ['who are we attacking', 'front_ours', /We are attacking the Collective/i],
    ['where is dorset fighting', 'front_ours', /Dorset/i],
    ['anyone attacking us at the moment', 'front_ours', /Nowhere/i],
    ['how long is left at south cut', 'time_left'],
    ['when does the fight on castor end', 'time_left'],
    ['who is winning the war', 'war_standing'],
    ['which faction has the most planets', 'war_standing', /of/i],
    ['whos losing overall', 'war_standing', /regions/i],
    ['how is the war going', 'war_standing', /regions/i],
    ['how many regions do we have in total', 'our_standing', /fac/i],
    ['how many planets does the syndicate have', 'our_standing', /control of/i],
    ['are we winning the war', 'our_standing', /of the four/i],
    ['how much does the lattice hold', 'our_standing', /regions/i],
    ['is the lattice winning', 'our_standing', /regions/i],
    ['what did we lose lately', 'war_news'],
    ['what regions did we win this week', 'war_news', /held Cold Harbor/i],
    ['any war news', 'war_news', /Dusk Shelf/i],
    ['what happened on orra', 'war_news', /Dusk Shelf/i],
    ['where is the axis now', 'axis_where', /Nowhere.*Ember/i],
    ["where should i fight tonight, what's open", 'front_list'],
    ['any active fronts?', 'front_list'],
    ['is anything about to fall', 'front_close', /Signal Hill/i],
    ["who's closest to losing a region right now", 'front_close', /Signal Hill/i],
    ['where are we defending', 'front_ours'],
    ['who is at war with us', 'front_ours'],
    ['is the lattice close to taking signal hill', 'front_here'],
    ['what percent is south cut at', 'front_here'],
    ['how are we doing at south cut', 'front_here'],
    ['time left on signal hill?', 'time_left'],
    ["so who's actually winning this thing, the war i mean", 'war_standing', /Dorset/i],
    ['is crimson doing well in the war', 'our_standing', /second/i],
    ['how big is dorset rn, like how many planets', 'our_standing'],
    ['what happened in the war while i was away', 'war_news', /Dusk Shelf/i],
    ['did we lose anything last night', 'war_news'],
    ['has crimson taken anything recently', 'war_news'],
    ['did the axis leave', 'axis_where'],
  ]);
});

test('the fights are told by how close they are and who is ahead', () => {
  answers([
    ['what percent is south cut at', 'front_here', /62 percent/],
    ['which front is closest to done', 'front_close', /Signal Hill.*91 percent/],
    ['how long is left at signal hill', 'time_left', /^30 hours/],
    ['is there a fight on moth', 'front_here', /^No open fight/],
  ]);
});

test('"we" is the side of whoever asks', () => {
  const [ours] = offersTo(['where are we attacking']);
  assert.match(ours!.say, /^We are attacking/);
  const [theirs] = offersTo(['where are we attacking'], { listener: { ...listener, faction: 'Dorset' } });
  assert.match(theirs!.say, /^You are attacking the Syndicate/);
});

test('a war with no fights says so, and never makes one up', () => {
  const quiet = { ...begin(HOUR_NOW), fronts: [], news: [] };
  assert.match(offersTo(['any fronts open right now'], { war: quiet })[0]?.say ?? 'None', /^(?:None|No)/);
  assert.match(offersTo(['any war news'], { war: quiet })[0]!.say, /^Nothing/);
});
