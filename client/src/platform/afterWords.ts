// The briefing describes the actual room order. The debrief only announces changes accepted by the campaign.
import { After, type Change } from '../../../shared/war/aftermath.ts';
import type { BriefMap } from './briefing.ts';

export function inherited({ kind, field, after }: Pick<BriefMap, 'kind' | 'field' | 'after'>): string {
  const mask = field?.after ?? after ?? 0;
  const lines = [];
  if (mask & After.power)
    lines.push(kind === 'hold' ? 'Power restored. The shield and gates can both run' : 'Power restored');
  if (mask & After.engineers)
    lines.push(
      kind === 'hold'
        ? 'Engineers braced the inner gates'
        : kind === 'open'
          ? 'Engineers bring vehicle support sooner'
          : 'Engineers bring the transmat 6s sooner',
    );
  if (mask & After.infested)
    lines.push(
      kind === 'conquest'
        ? 'Settlement lost. Expect Lattice breaches'
        : kind === 'expedition'
          ? 'Outbreak near the side rooms'
          : 'Outbreak at the settlement',
    );
  if (mask & After.intel)
    lines.push(kind === 'hold' ? 'Early warnings from the recorder' : 'Recorder recovered. Target located');
  if (mask & After.crossing) lines.push('Watch for road repairs near crossings');
  return lines.join(' · ');
}

export function changedSite({ added, cleared }: Change) {
  const lines = [];
  if (added & After.power) lines.push('Regional power restored.');
  if (added & After.engineers) lines.push('Engineers will reinforce the gates.');
  if (added & After.infested) lines.push('The settlement is infested.');
  if (added & After.intel) lines.push('Recorder recovered. Hunt available here.');
  if (added & After.crossing) lines.push('Crossing damaged. Repairs underway.');
  if (cleared & After.infested) lines.push('Settlement secured.');
  if (cleared & After.intel) lines.push('Recorder target eliminated.');
  return lines.join(' ');
}
