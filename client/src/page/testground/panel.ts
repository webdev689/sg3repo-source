// The testground's panel, over the view's top left, clear of the first person's right hand: a list for each of the
// figure's choices, a list of every move the forge draws for its body with a button that plays the one chosen, and the
// controls' list, which folds away. A choice asks the figure's thread; what the thread says the figure is sets the
// lists back, so a key that changed it shows here too. Focus goes back to the canvas after each choice, so the keys
// move the figure again at once.
import type { Ask, Said } from '../../platform/testground.ts';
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
