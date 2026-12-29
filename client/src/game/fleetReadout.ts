// Compare the same pair of returns on the map and in the briefing. The bars show efficiency, not the ground bar.
import type { Foundry } from '../../../shared/armory.ts';
import { RELAY_POST } from '../../../shared/rooms/rally.ts';
import { MARKS, type Orbit, victor } from '../../../shared/war/fleet.ts';
import { nextFlight, relayRecord } from '../platform/relayWords.ts';
import { emblem } from './conquestFronts.ts';
import { kit } from './conquestSurface.ts';
import type { Bounds, Paint } from './conquestTypes.ts';
import { holderColor } from './frontWords.ts';

const post = String.fromCharCode(65 + RELAY_POST);

export function watchLines(battle: Orbit, faction: Foundry, hour: number, escorted: boolean) {
  const { attacker, defender, raid, guard, ends, winner, until } = battle;
  if (hour >= (winner === undefined ? ends : until)) return ['Awaiting report', 'The last watch has ended.'];
  const a = relayRecord(raid, battle.raidRuns);
  const b = relayRecord(guard, battle.guardRuns);
  if (winner === null) {
    if (!!a.runs !== !!b.runs) return ['Unopposed', 'Only the ships took damage. No flank is blocked.'];
    return [a.runs ? 'Orbit tied' : 'No extractions', 'Neither side secured a blockade.'];
  }
  if (winner)
    return [
      winner + ' controls orbit',
      winner === defender && escorted
        ? 'The other side’s flank is blocked. The post is safe.'
        : 'The other side’s flank is blocked.',
    ];
  const ours = faction === attacker;
  const [local, rival] = ours ? [a, b] : [b, a];
  const job = ours ? 'Raid' : 'Guard';
  const lead = victor(battle);
  if (raid === MARKS && guard === MARKS)
    return [
      'Both fleets have all their marks',
      lead ? lead + ' leads. It took fewer runs.' : 'Same number of runs. Neither side leads.',
    ];
  return [
    local.marks === MARKS ? job + ' complete / Awaiting result' : job + ' / Hold post ' + post + ', win and extract.',
    nextFlight(local, rival, post),
  ];
}

export function drawRates(ui: Paint, battle: Orbit, { x, y, w, h }: Bounds) {
  const compact = w < 480 || h < 54;
  const gap = compact ? 14 : 28;
  const span = (w - gap) / 2;
  const size = compact ? 11 : 16;
  const badge = Math.min(h * 0.45, span * 0.16);
  const lead = victor(battle);
  function side(faction: Foundry, first: boolean) {
    const record = first ? relayRecord(battle.raid, battle.raidRuns) : relayRecord(battle.guard, battle.guardRuns);
    const color = holderColor(faction);
    const left = first ? x : x + span + gap;
    const pad = badge + (compact ? 3 : 7);
    const mid = y + h * 0.24;
    const width = span - pad;
    const leading = lead === faction;
    emblem(ui, faction, left + badge / 2, mid, badge);
    ui.text(faction.toUpperCase(), left + pad, mid, size + 3, kit.text, 'display', 'left', width * 0.52);
    ui.text(record.rate, left + span, mid, size + 1, leading ? kit.gold : kit.text, 'mono', 'right', width * 0.46);
    ui.rect(left, y + h * 0.5, span, compact ? 3 : 5, kit.line);
    if (record.ratio) ui.rect(left, y + h * 0.5, span * record.ratio, compact ? 3 : 5, color);
    const bottom = y + h * 0.8;
    const tally = record.marks + '/' + MARKS + ' · ' + record.count;
    ui.text(tally, left, bottom, size, kit.muted, 'signal', 'left', span * (leading ? 0.69 : 1));
    if (leading)
      ui.text(battle.winner ? 'WON' : 'LEADS', left + span, bottom, size, kit.gold, 'signal', 'right', span * 0.29);
  }
  side(battle.attacker, true);
  side(battle.defender, false);
}
