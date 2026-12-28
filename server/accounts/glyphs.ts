import { founderGlyph, marketGlyphs } from '../../shared/crew/marketBanners.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import type { Db } from './database.ts';

/** The Market can never confer Founder. Ignore unknown or malformed receipts. */
export function boughtGlyphs(raw: string | null) {
  if (!raw) return [];
  try {
    return marketGlyphs(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** Read the account grant independently of the current slot's purchases, even for an empty slot. */
export async function glyphsOf(database: Db, account: string, slot: number): Promise<number[]> {
  const grants = await database
    .prepare(
      `SELECT EXISTS(SELECT 1 FROM founders WHERE account_id = ?1) AS founder,
         (SELECT json_extract(body, '$.market.glyphs') FROM crews WHERE account_id = ?1 AND game = ?2) AS bought`,
    )
    .bind(account, savedGame(slot))
    .first<{ founder: number; bought: string | null }>();
  const glyphs = boughtGlyphs(grants?.bought ?? null);
  if (grants?.founder === 1) glyphs.push(founderGlyph);
  return glyphs;
}
