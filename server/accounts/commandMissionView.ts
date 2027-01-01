// Only a verified Company audience may consult its mission room. The sender's prompt
// never supplies a room name, account, objective, difficulty unlock or flight receipt.
import type { ChatChannel } from '../../shared/chat.ts';
import type { Pilot } from '../../shared/commanders.ts';
import { missionRoom, soloRoom } from '../../shared/rooms/roomNames.ts';
import type { RadioMission } from '../../shared/rooms/radioMission.ts';
import type { MissionView } from './commandMission.ts';
import type { Db } from './database.ts';
import { currentFronts } from './war.ts';

export type ReadMission = (room: string, account: string) => Promise<RadioMission | null>;

async function readOrder(lookup: ReadMission, audience: string, account: string) {
  const [kind, id] = JSON.parse(audience) as string[];
  const room =
    kind === 'company' && id
      ? missionRoom(id)
      : kind === 'attachment' && id === account
        ? soloRoom(account)
        : undefined;
  if (!room) return null;
  // A room can be asleep, or running a version without the read method. Keep chat usable.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lookup(room, account),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 600);
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
export async function missionView(
  database: Db,
  now: number,
  channel: ChatChannel,
  room: string,
  account: string,
  deployed: boolean,
  privateCrew: Pilot[] | undefined,
  lookup?: ReadMission,
): Promise<MissionView> {
  const company = channel === 'company';
  const assignment = company && lookup ? await readOrder(lookup, room, account) : null;
  const view: MissionView = {
    assignment,
    deployed: company && deployed,
    ...(company && privateCrew && { crew: privateCrew }),
  };
  if (!assignment && !view.deployed) view.fronts = await currentFronts(database, now);
  return view;
}
