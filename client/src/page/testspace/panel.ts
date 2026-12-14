// The testspace's panel, over the view's top left: a list of the colours for each of the ship's paint channels, the
// camera's distance and height on sliders, and the controls' list, folding away. The lists come once the ship's thread
// says what the ship can be painted with, the sliders once it says where the camera stands; a choice asks it at once,
// a slider as it moves. Focus goes back to the canvas after each choice, so the keys fly the ship again at once.
import {
  type Ask,
  BINDINGS,
  type Camera,
  CAMERA_REACH,
  type Paint,
  type Paintable,
  type Said,
} from '../../platform/testspace.ts';

/** The panel as the page talks to it: told what the ship's thread said. */
export interface Panel {
  heard(said: Said): void;
}

/** What each control does, in the order listed. */
const DOES: readonly [readonly (keyof typeof BINDINGS)[], string][] = [
  [['forward', 'back'], 'thrust ahead, retro back'],
  [['boost'], 'boost, held'],
  [['left', 'right'], 'strafe'],
  [['up', 'down'], 'lift up, down'],
  [['rollLeft', 'rollRight'], 'roll'],
  [['yawLeft', 'yawRight', 'noseUp', 'noseDown'], 'turn and pitch, as the mouse does'],
  [['gear'], 'landing gear down or up'],
  [['blaster'], 'blasters'],
  [['missile'], 'missile'],
  [['phaser'], 'phaser, held'],
];

const NAMED: Readonly<Record<string, string>> = {
  button0: 'Left click',
  button1: 'Middle click',
  button2: 'Right click',
  ShiftLeft: 'Shift',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};
const keyWords = (name: string) => NAMED[name] ?? name.replace(/^Key|^Digit/, '');

/** Builds the panel on `page`, each choice asked with `ask`, focus handed back to `canvas`. */
export function buildPanel(page: Document, canvas: HTMLCanvasElement, ask: (ask: Ask) => void): Panel {
  const panel = page.createElement('aside');
  panel.setAttribute('aria-label', 'Testspace panel');
  // Plain and readable over the view, not art direction.
  Object.assign(panel.style, {
    position: 'fixed',
    top: '8px',
    left: '8px',
    width: '220px',
    maxHeight: 'calc(100% - 16px)',
    overflowY: 'auto',
    padding: '10px',
    background: 'rgba(0, 0, 0, 0.75)',
    color: '#fff',
    font: '13px system-ui, sans-serif',
    lineHeight: '1.4',
  });
  const choices = page.createElement('div');
  const sliders = page.createElement('div');
  const controls = page.createElement('details');
  const summary = page.createElement('summary');
  Object.assign(summary.style, { margin: '10px 0 0', cursor: 'pointer' });
  summary.append('Controls');
  const list = page.createElement('ul');
  Object.assign(list.style, { margin: '4px 0 0', padding: '0 0 0 16px' });
  const lines = [
    'Click the view, then the mouse turns and pitches',
    ...DOES.map(([actions, does]) => {
      const keys = actions.flatMap((action) => BINDINGS[action].filter((name) => name !== 'ShiftRight'));
      return `${keys.map(keyWords).join(', ')}: ${does}`;
    }),
  ];
  for (const line of lines) {
    const item = page.createElement('li');
    item.append(line);
    list.append(item);
  }
  controls.append(summary, list);
  panel.append(choices, sliders, controls);
  page.body.append(panel);

  const labelled = (text: string, ...parts: (HTMLElement | string)[]) => {
    const label = page.createElement('label');
    Object.assign(label.style, { display: 'block', margin: '0 0 6px' });
    label.append(`${text} `, ...parts);
    return label;
  };

  /** The lists for what the ship can be painted with, each starting as the forge drew it. */
  const build = (paintable: Paintable) => {
    let paint: Paint = {
      colours: Object.fromEntries(paintable.channels.flatMap(({ name, colour }) => (colour ? [[name, colour]] : []))),
    };
    const chosen = (next: Paint) => {
      paint = next;
      ask({ kind: 'paint', paint });
      canvas.focus();
    };
    const rows = paintable.channels.map((channel) => {
      const select = page.createElement('select');
      for (const colour of paintable.colours) select.append(new Option(colour, colour));
      select.value = channel.colour ?? '';
      select.addEventListener('change', () => chosen({ colours: { ...paint.colours, [channel.name]: select.value } }));
      return labelled(channel.name[0]?.toUpperCase() + channel.name.slice(1), select);
    });
    choices.replaceChildren(...rows);
  };

  /** The camera's sliders, each starting where it stands: its distance anywhere in the panel's reach, its height as
   *  far either way of where it starts as the forge's views reach. */
  const slide = (start: Camera) => {
    let camera = start;
    const slider = (text: string, key: keyof Camera, [least, most]: readonly number[], unit: string) => {
      const input = page.createElement('input');
      Object.assign(input, { type: 'range', min: String(least), max: String(most), step: '1' });
      input.value = String(camera[key]);
      Object.assign(input.style, { width: '100px', verticalAlign: 'middle' });
      const shown = page.createElement('span');
      shown.append(`${input.value}${unit}`);
      input.addEventListener('input', () => {
        camera = { ...camera, [key]: Number(input.value) };
        shown.replaceChildren(`${input.value}${unit}`);
        ask({ kind: 'camera', camera });
      });
      input.addEventListener('change', () => canvas.focus());
      return labelled(text, input, ' ', shown);
    };
    const { height } = CAMERA_REACH;
    sliders.replaceChildren(
      slider('Distance', 'distance', CAMERA_REACH.distance, ' m'),
      slider('Height', 'height', [start.height - height, start.height + height], '°'),
    );
  };
  return { heard: (said) => (said.kind === 'paintable' ? build(said.paintable) : slide(said.camera)) };
}
