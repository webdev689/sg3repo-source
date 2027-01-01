// One public checkpoint can span several D1 rows. Its generation is immutable even
// when a private vessel issue changes command_population.stamp during the hour.
import { PILOT_LIMIT, POPULATION } from '../../shared/commanders.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { type Incidents, validIncidents } from './commandFronts.ts';
import type { Db } from './database.ts';

const pageBytes = 720_000;
const encoder = new TextEncoder();
const whole = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const populationSize = (value: unknown): value is number =>
  whole(value) && value >= POPULATION && value <= PILOT_LIMIT && value % 4 === 0;
const generationKey = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 96;

interface Manifest {
  incidents?: Incidents;
  version: 1;
  generation: string;
  founded: number;
  count: number;
  pages: number;
}
interface Page {
  page: number;
  first_pilot: number;
  body: string;
}

function pilot(value: unknown): value is RecordOfService {
  return (
    !!value &&
    typeof value === 'object' &&
    'crew' in value &&
    Array.isArray(value.crew) &&
    'xp' in value &&
    whole(value.xp) &&
    'sorties' in value &&
    whole(value.sorties) &&
    'wins' in value &&
    whole(value.wins)
  );
}

function manifest(value: unknown, hour: number): value is Manifest {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<Manifest>;
  return (
    row.version === 1 &&
    generationKey(row.generation) &&
    whole(row.founded) &&
    row.founded <= hour &&
    populationSize(row.count) &&
    whole(row.pages) &&
    row.pages > 0 &&
    row.pages <= row.count
  );
}

// Add every statement immediately after the guarded checkpoint in the same batch
// as the other watch writes. Never replace even one page under a losing stamp.
export function packArchive(
  database: Db,
  records: readonly RecordOfService[],
  stamp: string,
  founded: number,
  incidents?: Incidents,
) {
  if (!generationKey(stamp) || !populationSize(records.length) || !whole(founded))
    throw Error('Invalid commander checkpoint.');
  const pages: Page[] = [];
  let first = 0;
  let bytes = 2;
  let rows: string[] = [];
  function flush() {
    pages.push({ page: pages.length, first_pilot: first, body: '[' + rows.join(',') + ']' });
    first += rows.length;
    bytes = 2;
    rows = [];
  }
  for (const record of records) {
    if (!pilot(record) || record.hold !== undefined) throw Error('Expected a public commander record.');
    const row = JSON.stringify(record);
    const size = encoder.encode(row).byteLength;
    if (size + 2 > pageBytes) throw Error('Commander record exceeds the page budget.');
    if (bytes + size + Number(rows.length > 0) > pageBytes) flush();
    bytes += size + Number(rows.length > 0);
    rows.push(row);
  }
  flush();
  const header: Manifest = {
    ...(incidents && { incidents }),
    version: 1,
    generation: stamp,
    founded,
    count: records.length,
    pages: pages.length,
  };
  const body = JSON.stringify(header);
  const guard = 'WHERE EXISTS (SELECT 1 FROM command_population WHERE id=1 AND stamp=?1 AND body=?2)';
  const writes = [database.prepare('DELETE FROM command_pages ' + guard).bind(stamp, body)];
  for (const page of pages)
    writes.push(
      database
        .prepare('INSERT INTO command_pages(page,generation,first_pilot,body) SELECT ?3,?1,?4,?5 ' + guard)
        .bind(stamp, body, page.page, page.first_pilot, page.body),
    );
  return { body, writes };
}

// Legacy arrays remain untouched during a same-hour read. The first successful
// new watch chooses their founding hour. Only a concurrent replacement asks for a retry.
interface Restored {
  records: RecordOfService[];
  founded: number | undefined;
  incidents?: Incidents;
}
export async function readArchive(database: Db, row: { body: string; hour: number }): Promise<Restored | undefined> {
  const header: unknown = JSON.parse(row.body);
  if (Array.isArray(header)) {
    if (!populationSize(header.length) || !header.every(pilot)) throw Error('Invalid legacy commander archive.');
    return { records: header, founded: undefined };
  }
  if (!manifest(header, row.hour)) throw Error('Invalid commander archive header.');
  const records: RecordOfService[] = [];
  const query = database.prepare(
    `SELECT page,first_pilot,body FROM command_pages WHERE generation=?1 AND page>=?2
      AND EXISTS (SELECT 1 FROM command_population WHERE id=1 AND body=?3)
      ORDER BY page LIMIT 2`,
  );
  let cursor = 0;
  while (cursor < header.pages) {
    const { results } = await query.bind(header.generation, cursor, row.body).all<Page>();
    if (!results.length) {
      const current = await database
        .prepare('SELECT 1 FROM command_population WHERE id=1 AND body=?1')
        .bind(row.body)
        .first();
      if (!current) return;
      throw Error('Missing commander archive page.');
    }
    for (const page of results) {
      if (page.page !== cursor || page.first_pilot !== records.length || cursor >= header.pages)
        throw Error('Commander archive pages out of sequence.');
      const members: unknown = JSON.parse(page.body);
      if (
        !Array.isArray(members) ||
        !members.length ||
        members.length > header.count - records.length ||
        !members.every(pilot) ||
        members.some((member) => member.hold !== undefined)
      )
        throw Error('Invalid commander archive page.');
      records.push(...members);
      cursor++;
    }
  }
  if (records.length !== header.count) throw Error('Incomplete commander archive.');
  // The outbreaks are only a memory of the watch. An unreadable one must not ground every pilot.
  const incidents = header.incidents && validIncidents(header.incidents, row.hour) ? header.incidents : undefined;
  return { records, founded: header.founded, ...(incidents && { incidents }) };
}
