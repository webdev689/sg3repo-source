// What a shared place's room says, written by a test in the room's stead.
import { Builder } from 'flatbuffers';
import { FromRoom, FromRoomBody, People, Person, Vessel, Welcome } from '../../../generated/messages/ts/from_room.ts';
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';

function sent(type: FromRoomBody, body: (builder: Builder) => number): Uint8Array {
  const builder = new Builder(256);
  FromRoom.finishFromRoomBuffer(builder, FromRoom.createFromRoom(builder, type, body(builder)));
  return builder.asUint8Array().slice();
}

export const welcome = (player: number) =>
  sent(FromRoomBody.Welcome, (builder) => Welcome.createWelcome(builder, PROTOCOL, player, 10, 0, 0));

/** The room's word that these are there, all at `when` by their own clocks, and whose `vessel` it is. */
export const people = (
  when: number,
  there: readonly {
    player: number;
    name: string;
    account?: string;
    pledge?: string;
    x: number;
    level?: number;
    title?: number;
    busy?: boolean;
    glyph?: number;
    gesture?: number;
    gestureAge?: number;
    sprint?: boolean;
  }[],
  vessel?: { name: string; livery: number; pledge?: string } & Partial<
    Record<'modules' | 'hangar' | 'interior', number> & { planet: string }
  >,
) =>
  sent(FromRoomBody.People, (builder) => {
    const each = there.map(
      ({
        player,
        name,
        account,
        pledge,
        x,
        level = 1,
        title = 0,
        busy = false,
        glyph = 0,
        gesture = 0,
        gestureAge = 0,
        sprint = false,
      }) => {
        const username = account ? builder.createString(account) : 0;
        const [called, pledged] = [builder.createString(name), pledge ? builder.createString(pledge) : 0];
        const look = Person.createLookVector(builder, [1, 0, 2, 0, 3, 1, 4]);
        return Person.createPerson(
          builder,
          player,
          called,
          pledged,
          when,
          x,
          5,
          0,
          true,
          look,
          username,
          level,
          title,
          busy,
          glyph,
          gesture,
          gestureAge,
          sprint,
        );
      },
    );
    const all = People.createPeopleVector(builder, each);
    const mark = vessel?.pledge ? builder.createString(vessel.pledge) : 0;
    const [ship, planet] = [vessel?.name ?? '', vessel?.planet ?? 'Raum'].map((text) => builder.createString(text));
    const { livery = 0, modules = 0, hangar = 0, interior = 0 } = vessel ?? {};
    const flown = vessel && Vessel.createVessel(builder, ship!, livery, mark, modules, planet!, hangar, interior);
    People.startPeople(builder);
    People.addPeople(builder, all);
    if (flown) People.addVessel(builder, flown);
    return People.endPeople(builder);
  });
