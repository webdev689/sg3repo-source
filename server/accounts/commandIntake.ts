import { PILOT_LIMIT, POPULATION } from '../../shared/commanders.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { disposition, roll } from './commandTemper.ts';

const arrivalsPerDay = 20;

function enlisted(index: number): RecordOfService {
  const seed = roll(index + 809);
  const sorties = index < POPULATION ? roll(seed) % 242 : 0;
  return {
    xp: sorties * (72 + (seed % 170)),
    bank: index < POPULATION ? seed % 970 : 0,
    kit: 0,
    modules: Math.min(9, Math.floor(sorties / 29)),
    sorties,
    wins: Math.floor(sorties * (0.41 + (seed % 41) / 100)),
    crew: Array.from({ length: 4 }, (_unused, slot) => [0, Math.floor(sorties / (slot + 3)), slot]),
    partner: index ^ 1,
    trust: 0,
    front: '',
    order: 'In reserve',
    acted: -1,
    losses: 0,
    patrol: '',
  };
}

export const startWatch = () =>
  Array.from({ length: POPULATION }, (_unused, index) => {
    const record = enlisted(index);
    disposition(index, record);
    return record;
  });

// The first successful watch after upgrade starts the clock. Append entire wings,
// leaving every existing reference (including retired accounts) at the same index.
export function introduce(records: RecordOfService[], founded: number, hour: number) {
  const target = Math.min(PILOT_LIMIT, POPULATION + arrivalsPerDay * Math.floor((hour - founded) / 24));
  while (records.length < target) {
    const index = records.length;
    const person = enlisted(index);
    person.joined = founded + 24 * (1 + Math.floor((index - POPULATION) / arrivalsPerDay));
    disposition(index, person);
    records.push(person);
  }
}
