// The band a title is worn on, the same wherever a commander's name shows, and the titles of the commander the pause
// menu is open for.
import { noTitle, titleOf, titles } from '../../../shared/crew/titles.ts';
import type { TitleRecord } from '../../../shared/crew/titleTasks.ts';
import type { RecruitStore } from '../../../shared/crew/recruitSave.ts';
import { titlesKey } from './commanderStorage.ts';

export interface TitleList {
  /** How far each is, or null while the accounts have not said. */
  readonly record: TitleRecord | null;
  /** Whether the accounts keep this commander: alone, no mission counts. */
  readonly online: boolean;
  /** The one worn. */
  current: number;
  readonly select: (id: number) => void;
  /** Those earned whose page the player has not opened yet. */
  readonly fresh: ReadonlySet<number>;
  readonly open: (id: number) => void;
}

/** Only authored colors enter markup, even when the name came from another player. */
export function ribbon(name?: string) {
  const title = titles.find((entry) => entry.name === name);
  return title ? ` class="ccRibbon" style="--ribbon:${title.ink};--cloth:${title.field}"` : '';
}

export function titleCaption(worn: number = noTitle) {
  const name = titleOf(worn)?.name;
  return `<span data-commander-title${ribbon(name)}>${name ?? 'Commander'}</span>`;
}

/** The titles whose page was opened, or null where this browser never kept which. */
function openedIn(kept: () => RecruitStore, alias: string): number[] | null {
  try {
    const read: unknown = JSON.parse(kept().getItem(titlesKey(alias)) ?? 'null');
    return Array.isArray(read) ? read.filter((id) => titleOf(id as number)) : null;
  } catch {
    return null;
  }
}

/** The titles of the commander `alias`, who wears `worn`: `wear` hears of another, and `kept` is this browser's own. */
export function titleList(
  {
    alias = '',
    record = null,
    worn = noTitle,
    online = false,
  }: { alias?: string; record?: TitleRecord | null; worn?: number | undefined; online?: boolean },
  wear?: (title: number) => void,
  kept?: () => RecruitStore,
): TitleList {
  const earned = record?.earned ?? [];
  const opened = (kept && openedIn(kept, alias)) ?? null;
  const fresh = new Set(opened && earned.filter((id) => !opened.includes(id)));
  const keep = () => {
    try {
      kept?.().setItem(titlesKey(alias), JSON.stringify(earned.filter((id) => !fresh.has(id))));
    } catch {
      // A browser that keeps nothing marks none as new.
    }
  };
  // The first time here, what they have already is not new.
  if (record && !opened) keep();
  // Until the accounts say, the one worn is still shown. Alone, none was ever earned.
  const theirs = (id: number) => id === noTitle || (record ? earned.includes(id) : online && id === worn);
  const list: TitleList = {
    ...{ record, online, fresh },
    current: titleOf(worn) && theirs(worn) ? worn : noTitle,
    select: (id) => {
      if (id === list.current || !record || !theirs(id)) return;
      list.current = id;
      wear?.(id);
    },
    open: (id) => {
      if (fresh.delete(id)) keep();
    },
  };
  return list;
}
