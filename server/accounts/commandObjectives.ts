// The watch resolves activity in phases, without running terrain or a room. This
// file can report a terminal state. Only shared/crew/missionDeeds scores that state.
import type { PilotResult } from '../../shared/crew/commandPayment.ts';
import type { MissionResult } from '../../shared/crew/missionDeeds.ts';
import { roll } from '../../shared/crew/recruitIdentity.ts';
import { initialPosts } from '../../shared/rooms/conquestPosts.ts';
import { RELAY_POST, type Planned } from '../../shared/rooms/rally.ts';
import { After } from '../../shared/war/aftermath.ts';
import { fieldTasks } from './commandOrdersField.ts';

type Action = Pick<PilotResult, 'team' | 'primary' | 'won'>;

// A retreat, a broken gate and a wrecked machine are three different outcomes.
// Project the five-minute defense using the gate and core durability from hold.rs.
function defense(plan: Planned, seed: number, action: Action) {
  if (action.primary) return { machineLost: false };
  const fortified = ((plan.cause?.field?.after ?? 0) & After.power) !== 0;
  let gate = 420 + (fortified ? 126 : 0);
  let machine = 1500 + (fortified ? 450 : 0);
  const held = Math.floor(1 + roll(seed, 'retreat') * 10);
  for (let wave = 0; wave < held && machine > 0; wave++) {
    const pressure = (105 + wave * 20) * (1 + plan.level * 0.2) * (0.45 + roll(seed, 'wave', wave));
    const cover = action.team.length * (12 + roll(seed, 'screen', wave) * 24);
    const hit = Math.max(0, pressure - cover);
    if (gate > 0) gate -= hit;
    else machine -= hit;
  }
  return { machineLost: machine <= 0 };
}

// One shared battle for the whole squad. Start on the real side's flags.
// Neutralization precedes capture, and the other side can retake ground.
// A battle can end on reinforcements or an objective with flags still contested.
function conquest(plan: Planned, seed: number, action: Action) {
  const sides = plan.cause?.sides;
  if (!sides) return {};
  const posts: number[] = initialPosts[sides.attacks ? 'attacks' : 'defends'].map((owner) =>
    owner === 'ours' ? 1 : owner === 'theirs' ? -1 : 0,
  );
  const casualties = action.team.reduce((total, member) => total + member.downs, 0);
  const momentum =
    (action.primary ? 0.66 : 0.34) + (action.team.length - 1) * 0.025 - 0.015 * (plan.level + casualties);
  for (let push = 0; push < 8; push++) {
    // Both sides must move up from a held post or their home edge. A losing
    // roll on an unopposed rear post cannot hand it to a distant opponent.
    const line = posts.lastIndexOf(1);
    const enemy = posts.indexOf(-1);
    const reach = (enemy < 0 ? posts.length : enemy) - 1;
    for (const [post, held] of posts.entries()) {
      const near = post <= line + 1;
      const ordered = post === RELAY_POST && sides.fleet;
      const attack = roll(seed, 'assault', push, post) < momentum + (ordered ? 0.1 : 0);
      if (attack && near && held < 1) posts[post] = held + 1;
      if (!attack && post >= reach && held > -1) posts[post] = held - 1;
    }
  }
  return { heldPosts: posts.reduce((mask, held, index) => (held === 1 ? mask | (1 << index) : mask), 0) };
}

export function objectivesAt(
  plan: Planned,
  seed: number,
  action: Action,
): Partial<Pick<MissionResult, 'targetKilled' | 'engineers' | 'recorder' | 'powered' | 'heldPosts' | 'machineLost'>> {
  if (!plan.cause) return {};
  switch (plan.kind) {
    case 'hold':
      return defense(plan, seed, action);
    case 'conquest':
      return conquest(plan, seed, action);
    case 'open':
    case 'expedition':
      return fieldTasks(plan, seed, action);
  }
}
