import {
  commanderTitles,
  firstCommanderLevel,
  lastCommanderLevel,
  levelReading,
  noTitle,
  type CommanderProgress,
  type TitleList,
} from '../platform/commanderCareer.ts';

export function titleCaption(list?: TitleList) {
  const id = list?.current ?? noTitle;
  return `<span data-commander-title>${id === noTitle ? 'Commander' : commanderTitles[id]}</span>`;
}
export function titlePicker(list?: TitleList) {
  const more = (list?.ids.length ?? 0) > 1;
  const arrow = (step: -1 | 1) =>
    `<button type="button" data-title-step="${step}" data-step="${step}" aria-label="${step === -1 ? 'Previous' : 'Next'} title"${more ? '' : ' disabled'}></button>`;
  return `<div class="ccChoice ccTitleChoice"><small>Title</small>${arrow(-1)}<output id="ccTitleValue" aria-live="polite">${commanderTitles[list?.current ?? noTitle]}</output>${arrow(1)}</div>`;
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

/** Where a commander's title is kept. */
export const titleKey = (owner: string): string => 'stargrim.title.v2.' + encodeURIComponent(owner);

// A local preference never confers ownership. Recheck against the host's list
// before restoring or displaying a selection, including on a shared device.
export function titleList(
  owner: string,
  earned?: readonly number[],
  storage: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage,
): TitleList {
  const ids = [noTitle];
  if (owner && Array.isArray(earned)) for (let id = 0; id < noTitle; id++) if (earned.includes(id)) ids.push(id);
  const key = titleKey(owner);
  let selected = noTitle;
  if (ids.length > 1)
    try {
      const item = storage().getItem(key);
      if (item && ids.includes(Number(item)) && String(Number(item)) === item) selected = Number(item);
    } catch {
      /* Private mode may disallow preferences. */
    }
  const list: TitleList = {
    ids,
    current: selected,
    select: (id) => {
      if (!ids.includes(id)) return;
      list.current = id;
      try {
        storage().setItem(key, String(id));
      } catch {
        /* Keep it for this menu. */
      }
    },
  };
  return list;
}
