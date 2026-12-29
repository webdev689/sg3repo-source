// Every title a commander can earn, and the tasks that earn it: all of a title's tasks done, it is theirs for good.
// The numbers here are the whole tuning. A task counts what a mission's room tells the accounts (`titleTasks.ts`).

export const noTitle = 0;

/** What a task counts: each mission won, each of a mission's special jobs done, or how many enemies the commander's own
 *  soldiers killed, squadmates they rescued and last stands they came home from. */
export type Moment = 'win' | 'job' | 'kill' | 'rescue' | 'stand';
/** What is known of a moment: the mission's kind, difficulty and region, whether everyone came home, and which job. */
export type Field = 'kind' | 'level' | 'region' | 'home' | 'job';

export interface Task {
  /** Its name in the accounts' record. Never change one: what players have done is kept under it. */
  readonly id: string;
  readonly name: string;
  readonly words: string;
  readonly moment: Moment;
  /** Only moments whose every field here is one of these count. */
  readonly when?: Readonly<Partial<Record<Field, readonly string[]>>>;
  readonly target: number;
  /** Count each different one of these once, not every moment. */
  readonly distinct?: Field;
}

export interface Title {
  /** Its number in every save and message. A retired one never becomes another title. */
  readonly id: number;
  readonly name: string;
  /** What it is earned through. */
  readonly through: string;
  /** Its band's lettering, and the cloth under it. */
  readonly ink: string;
  readonly field: string;
  readonly tasks: readonly Task[];
}

const HARDEST = ['3', '4'];
const GRIM = ['4'];

export const titles: readonly Title[] = [
  {
    ...{ id: 12, name: 'Pathfinder', through: 'Operations', ink: '#91ccff', field: '#223f63' },
    tasks: [
      {
        ...{ id: 'operations', name: 'Open Country', words: 'Win 100 Operations.' },
        ...{ moment: 'win', when: { kind: ['open'] }, target: 100 },
      },
      {
        ...{ id: 'operation-regions', name: 'New Ground', words: 'Win Operations in 25 different regions.' },
        ...{ moment: 'win', when: { kind: ['open'] }, target: 25, distinct: 'region' },
      },
      {
        ...{ id: 'targets', name: 'Marked', words: 'Kill the marked creature on 10 Operations.' },
        ...{ moment: 'job', when: { job: ['target'] }, target: 10 },
      },
      {
        ...{ id: 'engineers', name: 'Safe Passage', words: 'Bring the engineers out on 5 Operations.' },
        ...{ moment: 'job', when: { job: ['engineers'] }, target: 5 },
      },
      {
        ...{ id: 'operations-hard', name: 'Deep Country', words: 'Win 25 Operations on Brutal or Grim.' },
        ...{ moment: 'win', when: { kind: ['open'], level: HARDEST }, target: 25 },
      },
    ],
  },
  {
    ...{ id: 9, name: 'Signal Keeper', through: 'Defense', ink: '#84e2d2', field: '#21504d' },
    tasks: [
      {
        ...{ id: 'defenses', name: 'Still Transmitting', words: 'Win 100 Defenses.' },
        ...{ moment: 'win', when: { kind: ['hold'] }, target: 100 },
      },
      {
        ...{ id: 'defense-regions', name: 'Every Station', words: 'Win Defenses in 15 different regions.' },
        ...{ moment: 'win', when: { kind: ['hold'] }, target: 15, distinct: 'region' },
      },
      {
        ...{ id: 'reclaimed', name: 'Clear Channel', words: 'Take back 5 infested regions.' },
        ...{ moment: 'job', when: { job: ['reclaimed'] }, target: 5 },
      },
      {
        ...{ id: 'defense-kills', name: 'Dead Air', words: 'Kill 2,500 enemies on Defenses.' },
        ...{ moment: 'kill', when: { kind: ['hold'] }, target: 2500 },
      },
      {
        ...{ id: 'defenses-hard', name: 'Last Frequency', words: 'Win 25 Defenses on Brutal or Grim.' },
        ...{ moment: 'win', when: { kind: ['hold'], level: HARDEST }, target: 25 },
      },
    ],
  },
  {
    ...{ id: 15, name: 'Dust Walker', through: 'Expeditions', ink: '#ffc592', field: '#60412e' },
    tasks: [
      {
        ...{ id: 'expeditions', name: 'The Long Shift', words: 'Win 100 Expeditions.' },
        ...{ moment: 'win', when: { kind: ['expedition'] }, target: 100 },
      },
      {
        ...{ id: 'expedition-regions', name: 'Far Doors', words: 'Win Expeditions in 15 different regions.' },
        ...{ moment: 'win', when: { kind: ['expedition'] }, target: 15, distinct: 'region' },
      },
      {
        ...{ id: 'recorders', name: 'Their Last Words', words: 'Play the recording and extract on 25 Expeditions.' },
        ...{ moment: 'job', when: { job: ['recorder'] }, target: 25 },
      },
      {
        ...{
          id: 'powered',
          name: 'Lights On',
          words: 'Power the pad or isolate the line, and extract, on 40 Expeditions.',
        },
        ...{ moment: 'job', when: { job: ['power'] }, target: 40 },
      },
      {
        ...{ id: 'expeditions-hard', name: 'Below the Dust', words: 'Win 25 Expeditions on Brutal or Grim.' },
        ...{ moment: 'win', when: { kind: ['expedition'], level: HARDEST }, target: 25 },
      },
    ],
  },
  {
    ...{ id: 18, name: 'Iron Commodore', through: 'Conquest', ink: '#d3b6ff', field: '#483761' },
    tasks: [
      {
        ...{ id: 'conquests', name: 'Line of Battle', words: 'Win 100 Conquests.' },
        ...{ moment: 'win', when: { kind: ['conquest'] }, target: 100 },
      },
      {
        ...{ id: 'relays', name: 'Fleet Relay', words: 'Win 10 Conquests holding the fleet relay at the end.' },
        ...{ moment: 'job', when: { job: ['relay'] }, target: 10 },
      },
      {
        ...{ id: 'all-posts', name: 'Clean Sweep', words: 'Win 10 Conquests holding all five posts at the end.' },
        ...{ moment: 'job', when: { job: ['posts'] }, target: 10 },
      },
      {
        ...{ id: 'conquest-kills', name: 'Broadside', words: 'Kill 2,500 enemies in Conquest.' },
        ...{ moment: 'kill', when: { kind: ['conquest'] }, target: 2500 },
      },
      {
        ...{ id: 'conquests-hard', name: 'Iron Discipline', words: 'Win 25 Conquests on Brutal or Grim.' },
        ...{ moment: 'win', when: { kind: ['conquest'], level: HARDEST }, target: 25 },
      },
    ],
  },
  {
    ...{ id: 21, name: 'Last One Out', through: 'Saving people', ink: '#ff9e93', field: '#622e35' },
    tasks: [
      {
        ...{ id: 'rescues', name: 'On Your Feet', words: 'Revive or carry out 250 squadmates.' },
        ...{ moment: 'rescue', target: 250 },
      },
      {
        ...{ id: 'rescues-hard', name: 'Under Fire', words: 'Revive or carry out 50 squadmates on Brutal or Grim.' },
        ...{ moment: 'rescue', when: { level: HARDEST }, target: 50 },
      },
      {
        ...{ id: 'stands', name: 'Last Stand', words: 'Be the last one standing and still extract, 25 times.' },
        ...{ moment: 'stand', target: 25 },
      },
      {
        ...{ id: 'everyone', name: 'Everyone Home', words: 'Win 100 missions with nobody left behind.' },
        ...{ moment: 'win', when: { home: ['all'] }, target: 100 },
      },
    ],
  },
  {
    ...{ id: 24, name: 'Warden of Raum', through: 'Grim', ink: '#ffdb82', field: '#554323' },
    tasks: [
      {
        ...{ id: 'grim-operations', name: 'Grim Country', words: 'Win 50 Operations on Grim.' },
        ...{ moment: 'win', when: { kind: ['open'], level: GRIM }, target: 50 },
      },
      {
        ...{ id: 'grim-defenses', name: 'Grim Watch', words: 'Win 50 Defenses on Grim.' },
        ...{ moment: 'win', when: { kind: ['hold'], level: GRIM }, target: 50 },
      },
      {
        ...{ id: 'grim-expeditions', name: 'Grim Descent', words: 'Win 50 Expeditions on Grim.' },
        ...{ moment: 'win', when: { kind: ['expedition'], level: GRIM }, target: 50 },
      },
      {
        ...{ id: 'grim-conquests', name: 'Grim Harvest', words: 'Win 50 Conquests on Grim.' },
        ...{ moment: 'win', when: { kind: ['conquest'], level: GRIM }, target: 50 },
      },
      {
        ...{ id: 'grim-regions', name: 'No Safe Harbor', words: 'Win on Grim in 25 different regions.' },
        ...{ moment: 'win', when: { level: GRIM }, target: 25, distinct: 'region' },
      },
    ],
  },
];

export const titleOf = (id: number | undefined): Title | undefined => titles.find((title) => title.id === id);
