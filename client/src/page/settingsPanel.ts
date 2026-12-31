// Presentation for the campaign and the portable field. Each supplies controls
// only when its own runtime supports them and owns the setting's effect and save.
import { bindingRows, keyPresets, ordnanceHint, ordnanceModes } from '../platform/keyBindings.ts';
import type { Prefs } from '../platform/messages.ts';
import { symbol } from './pauseInventory.ts';
import { plainText as text } from './starfarerService.ts';

const icons = { audio: 14, controls: 15, gameplay: 12, display: 16, access: 17, bindings: 11, account: 10, mission: 0 };
export interface SettingsSection {
  id: keyof typeof icons;
  title: string;
  summary: string;
  body: string;
}
export function reading(value: number, unit: string) {
  if (unit === '%') return Math.round(value * 100) + '%';
  return (unit === '×' ? value.toFixed(2) : String(Number(value.toFixed(2)))) + unit;
}
export function fill(value: number, min: number, max: number) {
  return 100 * Math.min(1, Math.max(0, (value - min) / (max - min))) + '%';
}
const caption = (id: string, label: string, hint: string) =>
  '<span class="stLabel"><strong id="label' +
  id +
  '">' +
  text(label) +
  '</strong><small id="hint' +
  id +
  '">' +
  text(hint) +
  '</small></span>';
export function settingSlider(
  id: string,
  label: string,
  hint: string,
  value: number,
  min: number,
  max: number,
  step: number,
  unit: '%' | '×' | '°' | '',
) {
  const amount = reading(value, unit);
  return `<label class="stRow stGauge" for="${id}">${caption(id, label, hint)}
  <span class="stScale"><input type="range" id="${id}" data-unit="${unit}" aria-labelledby="label${id}" aria-describedby="hint${id}" aria-valuetext="${amount}" min="${min}" max="${max}" step="${step}" value="${value}" style="--fill:${fill(value, min, max)}">
  <output id="val${id}" for="${id}">${amount}</output></span></label>`;
}
export function settingToggle(id: string, label: string, hint: string, checked: boolean) {
  return `<label class="stRow stCheck" for="${id}">${caption(id, label, hint)}
 <span class="stState"><input type="checkbox" id="${id}" aria-labelledby="label${id}" aria-describedby="hint${id}"${checked ? ' checked' : ''}><i aria-hidden="true"></i></span></label>`;
}
export function settingChoice(
  id: string,
  label: string,
  choices: readonly { id: string; name: string; hint: string }[],
  value?: string,
) {
  const picked = choices.find((choice) => choice.id === value) ?? choices[0]!;
  const options = choices
    .map(
      (choice) =>
        `<option value="${text(choice.id)}"${choice === picked ? ' selected' : ''}>${text(choice.name)}</option>`,
    )
    .join('');
  return `<label class="stRow stChoice" for="${id}">${caption(id, label, picked.hint)}
    <select id="${id}" aria-labelledby="label${id}" aria-describedby="hint${id}">${options}</select></label>`;
}
export function settingsPanel(sections: readonly SettingsSection[], footer: string, note: string) {
  const buttons = sections
    .map(
      ({ id, title }, index) =>
        `<button type="button" data-category="${id}" id="stPick-${id}" aria-controls="stGroup-${id}" aria-pressed="${index === 0}">${symbol(icons[id])}<span>${text(title)}</span><i></i></button>`,
    )
    .join('');
  const pages = sections
    .map(
      ({ id, title, summary, body }, index) =>
        `<article id="stGroup-${id}" data-settings="${id}" aria-labelledby="stPick-${id}"${index ? ' hidden' : ''}>
 <div class="stHead"><h2>${text(title)}</h2><p>${text(summary)}</p></div>
 <div class="stRows pScroll" tabindex="0" aria-label="${text(title)}">${body}</div></article>`,
    )
    .join('');
  return `<div class="stRail" role="group" aria-label="Settings categories">${buttons}</div>
 <div class="stMain">${pages}</div>
 <div class="stFoot"><span role="status">${symbol(3)}${text(note)}</span>${footer}</div>`;
}

export const selectedPreset = (prefs: Prefs) => keyPresets.find(({ id }) => id === prefs.keyPreset) ?? keyPresets[0];
export const presetHint = (hint: string) => 'Defaults · ' + hint;

export function keyEditor(prefs: Prefs) {
  const layouts = keyPresets.map((item) => ({ ...item, hint: presetHint(item.hint) }));
  const modes = ordnanceModes.map((item) => ({ ...item, hint: ordnanceHint(prefs, item.id) }));
  return (
    settingChoice('keyPreset', 'Keyboard preset', layouts, prefs.keyPreset) +
    settingChoice('ordnanceMode', 'Ordnance menu', modes, prefs.ordnanceMode) +
    `<div class="stRow stAct"><span class="stLabel"><strong>On foot <span id="keyCount"></span></strong>
    <small>Select an action and press a key. Each preset keeps its own changes.</small></span>
    <button type="button" id="restoreKeys" aria-haspopup="dialog" aria-controls="bindCard">Restore preset</button></div>
    <div id="keyRows"></div>
    <dialog id="bindCard" aria-labelledby="bindTitle" aria-describedby="bindPrompt">
    <div class="stHead"><h2 id="bindTitle">Key binding</h2></div>
    <div class="bindBody"><p id="bindPrompt" role="status"></p>
    <div class="row"><button type="button" id="bindCancel" data-do="cancel" autofocus>Cancel</button>
    <button type="button" id="bindConfirm" hidden disabled></button></div></div></dialog>`
  );
}

export function keyGrid() {
  const groups = new Set(bindingRows.map(({ group }) => group));
  return Array.from(groups, (group) => {
    const keys = bindingRows
      .filter((row) => row.group === group)
      .map(
        ({ id, name }) =>
          `<button type="button" data-bind="${id}" aria-haspopup="dialog" aria-controls="bindCard"><span>${text(name)}</span><kbd></kbd></button>`,
      );
    return `<h3>${text(group)}</h3><div role="group" aria-label="${text(group)}">${keys.join('')}</div>`;
  }).join('');
}
