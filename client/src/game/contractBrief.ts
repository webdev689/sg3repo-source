// A forecast, using the same action names as the live orders. Show each
// station just once. The room selects the reachable sample sites after
// descent, so those two positions cannot be drawn during planning.
import { contractAction, contractNames, contractOf } from '../mission/operations/shiftContract.ts';
import type { ExpeditionPlan } from '../mission/operations/expeditionPlan.ts';
import type { XZ } from '../mission/operations/land.ts';
import type { BriefJob } from '../platform/briefing.ts';

const notes: Record<number, readonly [string, string]> = {
  1: [
    'Start the winch and release the carriage. Walk beside it until it stops, then secure the freight.',
    'The intake can close behind the carriage. Use the freight door to get back.',
  ],
  2: [
    'Choose one drain. Reverse the pumps on the dry side, then seal the sump.',
    'Drain to the register and reverse at freight, or take the other route.',
  ],
  3: [
    'Sound the cave and cut through the roots. Bring back a core sample.',
    'The intake can close after the cut. Freight leads back to the pad.',
  ],
  4: [
    'Choose where to send power. Seal the hull and restart the air supply.',
    'The armory has extra supplies. Powering the pad speeds up extraction.',
  ],
  5: [
    'Tune all three aerials in any order. Trace the signal to its source.',
    'Check the circuit box for a survivor after tuning the aerials.',
  ],
  6: [
    'Read the patrol log. Take the field tag to the recorder and match the names.',
    'Look for a survivor at the register after reading the log.',
  ],
  7: [
    'Clear the three openings in any order. Start quarantine at the relay.',
    'Watch for growth at the openings you still need to clear.',
  ],
  8: [
    'Unlock the shaft. Follow the marker to the first sample to open the return route.',
    'You can leave after one sample or go deeper for more salvage.',
  ],
};

export function contractBrief(plan: ExpeditionPlan, label: (point: XZ) => string) {
  const kind = contractOf(plan.seed);
  if (!kind) return;
  const { relay, roll, release, box } = plan;
  const panel = plan.rooms[1]!;
  const jobs: BriefJob[] = [];
  const station = (action: number, { x, z }: XZ, mode?: 'choice' | 'extra') => {
    jobs.push({ x, z, name: label({ x, z }), task: 'contract', action: contractAction(action), ...(mode && { mode }) });
  };
  switch (kind) {
    case 1:
      station(1, relay);
      station(2, roll);
      station(4, release);
      break;
    case 2:
      station(5, relay, 'choice');
      station(6, panel, 'choice');
      station(7, release, 'choice');
      station(7, roll, 'choice');
      station(8, box);
      break;
    case 3:
      station(9, panel);
      station(10, roll);
      station(11, box);
      break;
    case 4:
      station(12, relay, 'choice');
      station(13, panel, 'choice');
      station(14, release);
      station(15, roll);
      break;
    case 5:
      station(16, relay);
      station(17, panel);
      station(18, roll);
      station(19, box);
      break;
    case 6:
      station(20, relay);
      station(21, release);
      station(22, box);
      station(32, roll, 'extra');
      break;
    case 7:
      station(23, roll);
      station(24, release);
      station(25, panel);
      station(26, relay);
      break;
    case 8:
      station(27, relay);
      station(30, box, 'extra');
      break;
  }
  if (!jobs.some((job) => job.x === box.x && job.z === box.z))
    jobs.push({ ...box, task: 'recorder', name: label(box) });
  const [summary, note] = notes[kind]!;
  return { jobs, contract: { title: contractNames[kind]!, summary, note } };
}
