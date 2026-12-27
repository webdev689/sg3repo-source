// Only people speak. The terminal readouts and evidence in expeditionLog stay on the page.
import type { Site } from './expeditionPlan.ts';

type Take = readonly [seconds: number, speaker: string, words: string];
export const calls: Record<Site, Record<'entry' | 'opened' | 'leaving', Take>> = {
  wreck: {
    entry: [5.6, 'Dispatch', 'The hospital ship went down nose first. Who was still on board?'],
    opened: [5.4, 'S. Orr', 'I used my belt on the last stretcher. Tell the pilot to go.'],
    leaving: [5.2, 'Dispatch', 'The ward got all nine patients. I’ll give them Orr’s name.'],
  },
  cave: {
    entry: [5.4, 'Dispatch', 'The cage came up empty. All nine lamps were still burning.'],
    opened: [5.8, 'M. Saye', 'I took my brother’s shift. Put the hours on his pay slip.'],
    leaving: [5, 'Dispatch', 'I’ve put Saye on the crew roll. His brother keeps the hours.'],
  },
  derelict: {
    entry: [5.6, 'Dispatch', 'That freighter’s cold. Who keeps clocking in every morning?'],
    opened: [6, 'B. Ren', 'I wired her card to the defrost timer. Her boy still gets paid.'],
    leaving: [5, 'Dispatch', 'Leave the timer alone. Send me both names on a private channel.'],
  },
};
