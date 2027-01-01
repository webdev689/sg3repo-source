// Only the final report for an actual deployment can add evidence. A new piece of
// gear, repeated observation or another pilot's advice cannot create a specialist.
import { FOUNDRY_MODELS, type Foundry } from '../../shared/armory.ts';
import type { Pilot } from '../../shared/commanders.ts';
import type { Mustered } from '../../shared/crew/muster.ts';
import { utilityOf } from '../../shared/crew/supplies.ts';
import { trusts } from './commandDiscovery.ts';
import { foundryOf, nameOf } from './commandNames.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { roll } from './commandTemper.ts';
import { HOUR } from './limits.ts';

type Role = Pilot['role'];
export const usualFrame = { Medic: 1, Scout: 3, Gunner: 2, Engineer: 4 };
type Tip = [source: number, stamp: number, frame: number, utility: number];

export interface Loadouts {
  last: number;
  frame: number;
  trials: number;
  adopted: number;
  specialist: number;
  recent: number[];
  tip?: Tip;
  next?: [stamp: number, frame: number, source: number];
}

const fresh = (): Loadouts => ({ last: -1, frame: 0, trials: 0, adopted: 0, specialist: 0, recent: [] });
const week = 24 * 7;
const model = (code: number) => code & 7;
const success = (code: number) => !!(code & 32);
const distinguished = (code: number) => !!(code & 64);

function expertise(recent: number[]) {
  // Five wins in ten sorties using the same model, including at least two
  // with a rescue or three kills. Four subsequent failures can cost the reputation.
  for (let frame = 1; frame <= 5; frame++) {
    const uses = recent.filter((code) => model(code) === frame);
    const wins = uses.filter(success);
    if (wins.length >= 5 && wins.length * 3 >= uses.length * 2 && wins.filter(distinguished).length >= 2) return frame;
  }
  return 0;
}

function current(row: RecordOfService, hour: number) {
  const tip = row.scene?.meta?.tip;
  return tip && tip[1] <= hour && hour - tip[1] < week && trusts(row, tip[0], hour) ? tip : undefined;
}

export function rememberModel(row: RecordOfService, hour: number, issue: Mustered) {
  const report = row.hold?.crew.reports[0];
  if (!issue.gun || report?.at !== hour * HOUR || !report.id.startsWith('watch-')) return;
  const member = report.results.find((result) => result.id === issue.person.id);
  if (!member || row.acted !== hour) return;
  const scene = (row.scene ??= { seen: [] });
  const meta = (scene.meta ??= fresh());
  if (meta.last >= hour) return;
  const frame = 1 + (issue.gun.variant >> 1);
  const tool = utilityOf(issue.person);
  const utility = tool === 'medkit' ? 1 : tool === 'repairTool' ? 2 : 0;
  const merit = member.rescued.length > 0 || member.kills >= 3;
  const code = frame | (utility << 3) | (report.success ? 32 : 0) | (merit ? 64 : 0);
  const next = meta.next;
  if (next && next[0] <= hour && hour - next[0] < 24 && next[1] === frame && frame !== meta.frame) {
    if (next[2] === -1) meta.trials++;
    else if (current(row, hour)?.[0] === next[2]) meta.adopted++;
  }
  delete meta.next;
  if (hour - meta.last >= 3 * week) meta.recent = [];
  meta.recent.unshift(code);
  if (meta.recent.length > 10) meta.recent.pop();
  meta.last = hour;
  meta.frame = frame;
  meta.specialist = expertise(meta.recent);
}

// A recommendation carries only a frame and utility actually used on a successful
// flight by the specialist. Students have to earn their own record before teaching.
export function passModel(id: number, row: RecordOfService, source: number, teacher: RecordOfService, hour: number) {
  const meta = teacher.scene?.meta;
  if (
    !meta?.specialist ||
    id === source ||
    meta.last > hour ||
    hour - meta.last >= week ||
    row.retired !== undefined ||
    teacher.retired !== undefined ||
    !trusts(row, source, hour) ||
    !trusts(teacher, id, hour)
  )
    return;
  const code = meta.recent.find((value) => model(value) === meta.specialist && success(value) && distinguished(value));
  if (!code) return;
  const scene = (row.scene ??= { seen: [] });
  const student = (scene.meta ??= fresh());
  if (student.tip && student.tip[1] >= meta.last) return;
  student.tip = [source, meta.last, meta.specialist, (code >>> 3) & 3];
}

export function ageModels(row: RecordOfService, hour: number, active: (id: number) => boolean) {
  const meta = row.scene?.meta;
  if (!meta) return;
  if (meta.tip && (!active(meta.tip[0]) || !current(row, hour))) delete meta.tip;
  if (meta.next && hour - meta.next[0] >= 24) delete meta.next;
  if (meta.recent.length && hour - meta.last >= week * 3) {
    meta.recent = [];
    meta.specialist = 0;
  }
}

// Called at an actual outfit or market visit. Buyers never skip their reserve or buy a downgrade.
export function nextModel(row: RecordOfService, hour: number, role: Role) {
  const meta = row.scene?.meta;
  if (!meta || meta.last >= hour) return {};
  delete meta.next;
  const rejected = (frame: number) => {
    const attempts = meta.recent.filter((code) => model(code) === frame);
    return attempts.length >= 2 && attempts.slice(0, 2).every((code) => !success(code));
  };
  const tip = current(row, hour);
  if (tip && tip[2] !== meta.frame && !rejected(tip[2])) {
    meta.next = [hour, tip[2], tip[0]];
    return { alternative: tip[2], device: tip[3] };
  }
  const seed = roll(Math.floor(hour / 24) * 277 + (row.partner + 1) * 97);
  if (seed % 100 < 15 + (row.temper?.drive ?? 0) / 4 + 12 * Number(row.losses > 0)) {
    const equipped = new Set(row.hold?.crew.soldiers.flatMap((member) => [member.weapon, member.secondary]));
    const candidates = new Set<number>();
    for (const copy of row.hold?.crew.guns ?? []) {
      if (copy.loan || copy.locked || copy.lost || typeof copy.type !== 'number' || equipped.has(copy.id)) continue;
      const frame = 1 + (copy.type >> 1);
      if (frame !== meta.frame && frame !== usualFrame[role] && !rejected(frame)) candidates.add(frame);
    }
    if (candidates.size) {
      const uses = (frame: number) => meta.recent.filter((code) => model(code) === frame).length;
      const alternative = [...candidates].sort((a, b) => uses(a) - uses(b))[0]!;
      meta.next = [hour, alternative, -1];
      return { alternative };
    }
  }
  return { specialist: meta.specialist };
}

export function specialistNotes(row: RecordOfService, hour: number, pledge: Foundry) {
  const lines: string[] = [];
  const own = row.scene?.meta;
  if (own?.specialist && hour >= own.last && hour - own.last < week * 3)
    lines.push('I’ve won at least five recent missions with the ' + FOUNDRY_MODELS[pledge][own.specialist - 1] + '.');
  const tip = current(row, hour);
  if (tip)
    lines.push(
      nameOf(tip[0]) + ' has had good results with the ' + FOUNDRY_MODELS[foundryOf(tip[0])][tip[2] - 1] + '.',
    );
  return lines;
}
