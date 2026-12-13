// The testground's panel, on the page beside its canvas: a list for each of the figure's choices, a list of every move
// the forge draws for its body with a button that plays the one chosen, and the controls' list. A choice asks the
// figure's thread; what the thread says the figure is sets the lists back, so a key that changed it shows here too.
// Focus goes back to the canvas after each choice, so the keys move the figure again at once.
import type { Ask, Said, Shown } from '../../platform/testground.ts';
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
    right: '8px',
    width: '240px',
    maxHeight: 'calc(100% - 16px)',
    overflowY: 'auto',
    padding: '10px',
    background: 'rgba(0, 0, 0, 0.75)',
    color: '#fff',
    font: '13px system-ui, sans-serif',
    lineHeight: '1.4',
  });
  let shown: Shown | null = null;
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
      const asked = shown && askOf(choice.name, select.value, shown);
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
  const list = page.createElement('ul');
  Object.assign(list.style, { margin: '10px 0 0', padding: '0 0 0 16px' });
  for (const line of controlLines()) {
    const item = page.createElement('li');
    item.append(line);
    list.append(item);
  }
  panel.append(list);
  page.body.append(panel);
  return {
    heard: (said) => {
      if (said.kind === 'moves') {
        moves.replaceChildren(...said.moves.map((move) => new Option(moveWords(move), move)));
        return;
      }
      shown = said.shown;
      const values = valuesOf(said.shown);
      for (const [name, select] of selects) select.value = values[name as keyof typeof values];
    },
  };
}
