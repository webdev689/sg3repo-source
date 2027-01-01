import { style, type Config } from '../../shared/crew/look.ts';
import { commanderLook } from '../../shared/crew/portrait.ts';
import { commanderPaint } from '../../shared/crew/vesselPaint.ts';
import { careerOf } from '../../shared/crew/commanderCareer.ts';
import type { UnionView, Person } from '../../shared/union/types.ts';
import { regalia } from './commandGoals.ts';
import { identity, vesselName } from './commandNames.ts';
import type { RecordOfService } from './commandPopulation.ts';
import type { Db } from './database.ts';
import { blocked, reserved } from './names.ts';

interface Hull {
  actor: string;
  name: string | null;
  look: string | null;
  modules: number | null;
  livery: number | null;
  earned: number;
}
export async function manifest(database: Db, view: UnionView, records: RecordOfService[]) {
  const roster = view.formations
    .flatMap((row) => row.aboard)
    .concat(view.visiting?.roster ?? [], view.union?.roster ?? []);
  const actors = roster.filter((one) => !one.ai).map((one) => one.id);
  const hulls = actors.length
    ? (
        await database
          .prepare(
            `SELECT h.actor,json_extract(s.body,'$.intro.vessel') AS name,
 CASE WHEN json_type(s.body,'$.look')='object' THEN json_extract(s.body,'$.look') END AS look,json_extract(s.body,'$.intro.modules') AS modules,
 json_extract(s.body,'$.intro.livery') AS livery,coalesce(json_extract(c.body,'$.banked'),0) AS earned
 FROM union_handles h JOIN saves s USING(account_id,game) JOIN crews c USING(account_id,game)
 WHERE actor IN (SELECT value FROM json_each(?1)) AND json_valid(s.body) AND json_valid(c.body)`,
          )
          .bind(JSON.stringify(actors))
          .all<Hull>()
      ).results
    : [];
  const ships = new Map(hulls.map((h) => [h.actor, h]));
  function dress(person: Person) {
    if (person.ai) {
      const index = Number(person.id.slice(1));
      // They can join the register after this page read the watch.
      const record = records[index];
      if (!record) return;
      const points = record.modules;
      person.modules = Math.floor((points + 2) / 3) + 4 * Math.floor((points + 1) / 3) + 16 * Math.floor(points / 3);
      person.vessel = vesselName(index);
      const { seed } = identity(index);
      const look = commanderLook(seed);
      const { outfit } = regalia(record);
      person.look = outfit === undefined ? look : style({ ...look, outfit });
      person.livery = commanderPaint(seed, person.foundry);
      person.level = careerOf(record.xp).level;
    } else {
      const hull = ships.get(person.id);
      if (!hull) return;
      person.modules = hull.modules ?? 0;
      person.vessel =
        typeof hull.name === 'string' && hull.name && !blocked(hull.name) && !reserved(hull.name)
          ? hull.name
          : 'Iron Vow';
      person.livery = hull.livery ?? -1;
      person.level = careerOf(hull.earned).level;
      if (hull.look) person.look = style(JSON.parse(hull.look) as Config);
    }
  }
  for (const person of roster) dress(person);
}
