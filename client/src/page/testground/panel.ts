// The testground's panel, over the view's top left, clear of the first person's right hand: a list for each of the
// figure's choices, a list of every move the forge draws for its body with a button that plays the one chosen, the
// attack feel, third person's aim place, and the controls' list, each folding away. A choice asks the figure's
// thread; what the thread says the figure is sets the lists back, so a key that changed it shows here too. Focus goes
// back to the canvas after each choice, so the keys move the figure again at once.
import type { Ask, Said } from '../../platform/testground.ts';
import { AIM_PLACE, AIM_SLIDERS, type AimPlace, aimLine } from '../../platform/testgroundAim.ts';
import { type Effect, FEEL, type Feel, feelLine, GROUPS } from '../../platform/testgroundFeel.ts';
import { keep, keepAim, kept, keptAim } from './feelKept.ts';
import { askOf, CHOICES, controlLines, moveWords, valuesOf } from './panelAsks.ts';

/** The panel as the page talks to it: told what the figure's thread said. */
export interface Panel {
  heard(said: Said): void;
}

/** Builds the panel on `page`, each choice asked with `ask`, focus handed back to `canvas`. */
export function buildPanel(page: Document, canvas: HTMLCanvasElement, ask: (ask: Ask) => void): Panel {
  const panel = page.createElement('aside');
  panel.setAttribute('aria-label', 'Testground panel');
  // Plain and readable over the view, not art direction.
  Object.assign(panel.style, {
    position: 'fixed',
    top: '8px',
    left: '8px',
    width: '240px',
    maxHeight: 'calc(100% - 16px)',
    overflowY: 'auto',
    padding: '10px',
    background: 'rgba(0, 0, 0, 0.75)',
    color: '#fff',
    font: '13px system-ui, sans-serif',
    lineHeight: '1.4',
  });
  const labelled = (text: string, control: HTMLElement) => {
    const label = page.createElement('label');
    Object.assign(label.style, { display: 'block', margin: '0 0 6px' });
    label.append(`${text} `, control);
    panel.append(label);
  };
  const selects = new Map<string, HTMLSelectElement>();
  for (const choice of CHOICES) {
    const select = page.createElement('select');
    for (const option of choice.options) select.append(new Option(option.label, option.value));
    select.addEventListener('change', () => {
      const asked = askOf(choice.name, select.value);
      if (asked) ask(asked);
      canvas.focus();
    });
    selects.set(choice.name, select);
    labelled(choice.label, select);
  }
  const moves = page.createElement('select');
  const played = page.createElement('button');
  played.type = 'button';
  played.append('Play');
  played.addEventListener('click', () => {
    if (moves.value) ask({ kind: 'play', move: moves.value });
    canvas.focus();
  });
  labelled('Play a move', moves);
  panel.append(played);
  buildFeel(page, panel, ask);
  buildAim(page, panel, ask);
  const controls = page.createElement('details');
  controls.open = true;
  const summary = page.createElement('summary');
  Object.assign(summary.style, { margin: '10px 0 0', cursor: 'pointer' });
  summary.append('Controls');
  const list = page.createElement('ul');
  Object.assign(list.style, { margin: '4px 0 0', padding: '0 0 0 16px' });
  for (const line of controlLines()) {
    const item = page.createElement('li');
    item.append(line);
    list.append(item);
  }
  controls.append(summary, list);
  panel.append(controls);
  page.body.append(panel);
  return {
    heard: (said) => {
      if (said.kind === 'moves') {
        moves.replaceChildren(...said.moves.map((move) => new Option(moveWords(move), move)));
        return;
      }
      const values = valuesOf(said.shown);
      for (const [name, select] of selects) select.value = values[name as keyof typeof values];
    },
  };
}

/** A slider's number as shown beside it. */
const times = (value: number) => `×${value.toFixed(2)}`;

/** The attack feel's controls into `panel` on `page`, as No Shores' test ground has them: each effect a switch over
 *  its sliders, with its numbers shown to copy and a press back to the feel as made. Each change is kept and asked
 *  with `ask` at once, and the feel kept is asked for as the page opens. */
function buildFeel(page: Document, panel: HTMLElement, ask: (ask: Ask) => void): void {
  let feel = kept();
  const section = page.createElement('details');
  const summary = page.createElement('summary');
  Object.assign(summary.style, { margin: '10px 0 4px', cursor: 'pointer' });
  summary.append('Attack feel');
  section.append(summary);
  const line = page.createElement('input');
  Object.assign(line, { readOnly: true });
  line.setAttribute('aria-label', 'The attack feel’s numbers to copy');
  Object.assign(line.style, { width: '100%', boxSizing: 'border-box', margin: '6px 0' });
  const shows: (() => void)[] = [];
  const changed = (next: Feel) => {
    feel = next;
    keep(feel);
    ask({ kind: 'feel', feel });
    for (const show of shows) show();
  };
  const buildEffect = ([name, label, sliders]: Effect) => {
    const card = page.createElement('div');
    Object.assign(card.style, { border: '1px solid rgba(255,255,255,0.25)', padding: '4px 6px', margin: '0 0 4px' });
    const toggle = page.createElement('input');
    toggle.type = 'checkbox';
    toggle.addEventListener('change', () => changed({ ...feel, [name]: toggle.checked }));
    const head = page.createElement('label');
    head.append(toggle, ` ${label}`);
    card.append(head);
    shows.push(() => (toggle.checked = feel[name]));
    for (const [key, text, least, most] of sliders) {
      const slider = page.createElement('input');
      Object.assign(slider, { type: 'range', min: String(least), max: String(most), step: '0.05' });
      slider.setAttribute('aria-label', `${label}: ${text}`);
      const number = page.createElement('span');
      slider.addEventListener('input', () => changed({ ...feel, [key]: Number(slider.value) }));
      const row = page.createElement('label');
      Object.assign(row.style, { display: 'flex', gap: '6px', alignItems: 'center' });
      row.append(text, slider, number);
      card.append(row);
      shows.push(() => {
        [slider.value, slider.disabled] = [String(feel[key]), !feel[name]];
        number.textContent = times(feel[key]);
        row.style.opacity = feel[name] ? '1' : '0.4';
      });
    }
    section.append(card);
  };
  for (const [group, effects] of GROUPS) {
    const heading = page.createElement('div');
    Object.assign(heading.style, { margin: '6px 0 2px', fontWeight: 'bold' });
    heading.append(group);
    section.append(heading);
    for (const effect of effects) buildEffect(effect);
  }
  shows.push(() => (line.value = feelLine(feel)));
  const reset = page.createElement('button');
  reset.type = 'button';
  reset.append('Back to as made');
  reset.addEventListener('click', () => changed(FEEL));
  section.append(line, reset);
  panel.append(section);
  for (const show of shows) show();
  ask({ kind: 'feel', feel });
}

/** Third person's aim place into `panel` on `page`, as No Shores' test ground has it: a box that holds the camera in
 *  the aiming view while the place is set, a slider for each number, the numbers to copy and a press back to the
 *  place as made. Each change is kept and asked with `ask` at once, and the place kept is asked for as the page
 *  opens. */
function buildAim(page: Document, panel: HTMLElement, ask: (ask: Ask) => void): void {
  let [place, held] = [keptAim(), false];
  const section = page.createElement('details');
  const summary = page.createElement('summary');
  Object.assign(summary.style, { margin: '10px 0 4px', cursor: 'pointer' });
  summary.append('Third-person aim');
  const line = page.createElement('input');
  Object.assign(line, { readOnly: true });
  line.setAttribute('aria-label', 'The aim’s numbers to copy');
  Object.assign(line.style, { width: '100%', boxSizing: 'border-box', margin: '6px 0' });
  const hold = page.createElement('input');
  hold.type = 'checkbox';
  const holding = page.createElement('label');
  holding.append(hold, ' Hold the aiming view');
  section.append(summary, holding);
  const shows: (() => void)[] = [];
  const changed = (next: AimPlace) => {
    place = next;
    keepAim(place);
    ask({ kind: 'aim', place, held });
    for (const show of shows) show();
  };
  hold.addEventListener('change', () => {
    held = hold.checked;
    changed(place);
  });
  for (const [key, text, least, most] of AIM_SLIDERS) {
    const slider = page.createElement('input');
    Object.assign(slider, { type: 'range', min: String(least), max: String(most), step: '0.05' });
    slider.setAttribute('aria-label', text);
    const number = page.createElement('span');
    slider.addEventListener('input', () => changed({ ...place, [key]: Number(slider.value) }));
    const row = page.createElement('label');
    Object.assign(row.style, { display: 'flex', gap: '6px', alignItems: 'center' });
    row.append(text, slider, number);
    section.append(row);
    shows.push(() => ([slider.value, number.textContent] = [String(place[key]), String(place[key])]));
  }
  shows.push(() => (line.value = aimLine(place)));
  const reset = page.createElement('button');
  reset.type = 'button';
  reset.append('Back to as made');
  reset.addEventListener('click', () => changed(AIM_PLACE));
  section.append(line, reset);
  panel.append(section);
  for (const show of shows) show();
  ask({ kind: 'aim', place, held });
}
