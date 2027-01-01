// Only a verified Company audience may consult its mission room. The sender's prompt
// never supplies a room name, account, objective, difficulty unlock or flight receipt.
import type { ChatChannel } from '../../shared/chat.ts';
import type { Lead, Pilot } from '../../shared/commanders.ts';
import { missionRoom, soloRoom } from '../../shared/rooms/roomNames.ts';
import type { RadioMission } from '../../shared/rooms/radioMission.ts';
import { validOrder, type MissionView } from './commandMission.ts';
import type { Db } from './database.ts';
import { currentFronts } from './war.ts';

export type ReadMission = (room: string, account: string) => Promise<RadioMission | null>;

async function readOrder(lookup: ReadMission, audience: string, account: string) {
  let target: unknown;
  try {
    target = JSON.parse(audience);
  } catch {
    return;
  }
  if (!Array.isArray(target) || typeof target[1] !== 'string') return;
  const [kind, id] = target as string[];
  const room =
    kind === 'company' && id
      ? missionRoom(id)
      : kind === 'attachment' && id === account
        ? soloRoom(account)
        : undefined;
  if (!room) return;
  // A room can be asleep, or running a version without the read method. Keep chat usable.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const order = await Promise.race([
      lookup(room, account),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), 600);
      }),
    ]);
    if (order === null) return null;
    if (!validOrder(order)) return;
    const { at, stage, kind: mode, level } = order;
    return { at, stage, kind: mode, level };
  } catch {
    return;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** What the squad may be told of its mission. Until the room has orders, those are what the commander who leads the
 *  party planned (`lead`). A read that failed may hide another the player locked in, so nothing is said of either. */
export async function missionView(
  database: Db,
  now: number,
  channel: ChatChannel,
  room: string,
  account: string,
  deployed: boolean,
  privateCrew: Pilot[] | undefined,
  lookup?: ReadMission,
  lead?: Lead,
): Promise<MissionView> {
  const company = channel === 'company';
  const order = company && lookup ? await readOrder(lookup, room, account) : undefined;
  const planned = company && !deployed && (order === null || !lookup) ? lead : undefined;
  const assignment = planned
    ? { stage: 'selected' as const, at: planned.at, kind: planned.kind, level: planned.level }
    : order;
  const view: MissionView = {
    assignment: assignment ?? null,
    ...(company && assignment === undefined && { unavailable: true, checkingOrder: !!lead }),
    deployed: company && deployed,
    ...(company && privateCrew && { crew: privateCrew }),
  };
  if (!assignment && !view.deployed) view.fronts = await currentFronts(database, now);
  return view;
}
