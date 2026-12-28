import {
  commanderTitles,
  distinctions,
  firstCommanderLevel,
  lastCommanderLevel,
  levelReading,
  noTitle,
  titlesAt,
  titleWorn,
  type CommanderProgress,
  type TitleList,
} from '../../../shared/crew/commanderCareer.ts';

/** Only authored colors enter markup, even when the name came from another player. */
export function ribbon(name?: string) {
  const title = distinctions.find((entry) => entry.name === name);
  return title ? ` class="ccRibbon" style="--ribbon:${title.ink};--cloth:${title.field}"` : '';
}

export function titleCaption(list?: TitleList) {
  const id = list?.current ?? noTitle;
  const name = id === noTitle ? 'Commander' : commanderTitles[id];
  return `<span data-commander-title${ribbon(name)}>${name ?? 'Commander'}</span>`;
}

const shown = (x: number) => x.toLocaleString('en-US');
// The whole bar spans levels 1 through 100. A fractional level is read from
// the host's current XP threshold, never inferred from a squad or weapon.
export function commanderExperience(input?: CommanderProgress, paper = false) {
  const value = levelReading(input);
  const max = lastCommanderLevel;
  const first = firstCommanderLevel;
  const level = value?.level ?? first;
  const points = value?.points;
  const caption =
    level === max ? 'Max level' : points ? shown(points.current) + ' / ' + shown(points.required) + ' XP' : '';
  const reading = value
    ? `aria-valuenow="${value.position}" aria-valuetext="Level ${level} of ${max}${caption ? ', ' + caption : ''}"`
    : 'aria-disabled="true" aria-valuetext="Commander XP unavailable"';
  const slots = 20;
  const progress = (((value?.position ?? first) - first) / (max - first)) * slots;
  const bar = Array.from({ length: slots }, (_slot, i) =>
    progress >= i + 1
      ? '<i class="filled"></i>'
      : progress <= i
        ? '<i></i>'
        : `<i style="--partial:${(progress - i) * 100}%" class="partial"></i>`,
  ).join('');
  return `<div ${paper ? '' : 'id="ccXP" '}class="sfXP ccXP" data-state="${!value ? 'pending' : level === max ? 'max' : 'active'}">
 <div><small>Commander XP</small>${caption ? `<b>${caption}</b>` : ''}<span>${value ? 'Level ' + level + ' / ' + max : 'Levels ' + first + '–' + max}</span></div>
 <div class="sfProgress" role="progressbar" aria-label="Commander experience" aria-valuemin="${first}" aria-valuemax="${max}" ${reading}>${bar}</div></div>`;
}

/** The titles a commander of `level` may wear, `chosen` the one they do, and `wear` told of another. */
export function titleList(level = firstCommanderLevel, chosen?: number, wear?: (title: number) => void): TitleList {
  const list: TitleList = {
    ids: titlesAt(level),
    current: titleWorn(chosen, level),
    select: (id) => {
      if (id === list.current || !list.ids.includes(id)) return;
      list.current = id;
      wear?.(id);
    },
  };
  return list;
}
