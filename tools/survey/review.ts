import { exposures } from './reviewFrames.ts';
import { REGIONS } from '../../shared/war/galaxy.ts';
import type { Frame } from './messages.ts';
import { button, list, say, show, options, label, input } from './controls.ts';
import type { Exercise } from './fireLine.ts';
import type { Shape } from '../../client/src/mission/operations/geography.ts';
import type { VisualTier } from '../../client/src/mission/fieldPace.ts';

export type Stop = {
  key: string;
  id: string;
  view: string;
  hour: number;
  weather: number;
  shape: Shape;
  title: string;
  label: string;
  caption: string;
  exercise?: Exercise;
  driver?: boolean;
  elapsed?: number;
};
export const stops: Stop[] = [
  {
    key: 'barrage',
    id: 'juniper',
    view: 'junction',
    hour: 17.5,
    weather: 0.16,
    shape: 'Timberline',
    exercise: 'barrage',
    title: 'Incoming',
    label: 'Juniper   /   17:30',
    caption: 'Five impacts walk across the junction. Follow the shock fronts from the flash to the drifting smoke.',
  },
  {
    key: 'forest',
    id: 'juniper',
    view: 'junction',
    hour: 8.2,
    weather: 0.84,
    shape: 'Timberline',
    title: 'Through the storm',
    label: 'Juniper   /   08:12',
    caption: 'Watch the wet road catch the sky as the rain clears. Compare the same storm at all three quality levels.',
  },
  {
    key: 'cab',
    id: 'tern',
    view: 'arterial',
    hour: 9.25,
    weather: 0.89,
    shape: 'Switchbacks',
    driver: true,
    title: 'Whiteout road',
    label: 'Tern   /   09:15',
    caption: 'Take the Panther out in blowing snow. Switch to Chase to see wheel spray and paired tracks.',
  },
  {
    key: 'fight',
    id: 'juniper',
    view: 'approach',
    hour: 21.1,
    weather: 0.17,
    shape: 'Timberline',
    exercise: 'fireline',
    title: 'Contact after dark',
    label: 'Juniper   /   21:06',
    caption: 'A staged Conquest firefight. Watch the ground, the nearest infantry and the Sentry catch the same burst.',
  },
  {
    key: 'return-2-1760',
    id: 'juniper',
    view: 'verge',
    hour: 8,
    weather: 0.38,
    shape: 'Timberline',
    exercise: 'return',
    elapsed: 1740,
    title: 'The road back',
    label: 'Juniper   /   08:00',
    caption:
      'The same crossing after a patrol. Follow boot prints and tire tracks to the burned ground, debris and Lattice.',
  },
  {
    key: 'vault',
    id: 'juniper',
    view: 'gallery',
    hour: 22,
    weather: 0,
    shape: 'Timberline',
    exercise: 'blackout',
    title: 'Dead circuit',
    label: 'Expeditions   /   Emergency supply',
    caption: 'A fixed view of the failure bay. With the mains out, the emergency light has to reveal the next door.',
  },
  {
    key: 'iron',
    id: 'juniper',
    view: 'junction',
    hour: 8.2,
    weather: 0.84,
    shape: 'Timberline',
    title: 'Down the sights',
    label: 'Dorset Sentry   /   Juniper',
    caption: 'Look past the front post at the road. Firing throws warm light across the asphalt and the receiver.',
  },
  {
    key: 'nacre',
    id: 'nacre',
    view: 'drain',
    hour: 8.6,
    weather: 0.14,
    shape: 'Archipelago',
    title: 'Salt air',
    label: 'Nacre   /   08:36',
    caption: 'Follow the blue channel down to the shore. The thin water at the bank gives way to exposed sediment.',
  },
  {
    key: 'rusk',
    id: 'rusk',
    view: 'bearing',
    hour: 17.5,
    weather: 0.37,
    shape: 'Lava branches',
    title: 'Cinderfall',
    label: 'Rusk   /   17:30',
    caption: 'Dark ash falls through the warmer light over the slopes. Try a heavier front.',
  },
  {
    key: 'thorn',
    id: 'thorn',
    view: 'bearing',
    hour: 9.25,
    weather: 0.42,
    shape: 'Fallen city',
    title: 'Fracture',
    label: 'Thorn   /   09:15',
    caption: 'Move past exposed facets to see the highlights change against suspended crystal dust.',
  },
  {
    key: 'spar',
    id: 'spar',
    view: 'bearing',
    hour: 16.6,
    weather: 0.26,
    shape: 'Impact basin',
    title: 'Raking sun',
    label: 'Spar   /   16:36',
    caption: 'Read the bands of exposed stone across a slope. Change the sun from dusk to noon to see the relief.',
  },
  {
    key: 'rain',
    id: 'juniper',
    view: 'bearing',
    hour: 8.2,
    weather: 0.78,
    shape: 'Timberline',
    title: 'Above the canopy',
    label: 'Juniper   /   08:12',
    caption:
      'From the ridge, watch cloud shadows travel across the forest. On foot, follow the slope down into the trees.',
  },
  {
    key: 'snow',
    id: 'tern',
    view: 'bearing',
    hour: 7,
    weather: 0.6,
    shape: 'Switchbacks',
    title: 'First light',
    label: 'Tern   /   07:00',
    caption: 'Cross the snowfield at dawn. The warm horizon stays visible through bands of blowing ice.',
  },
];
export type Pictures = Record<string, string>;

export function review(images: Pictures, enter: (stop: Stop, tier: VisualTier | undefined) => void, atlas: () => void) {
  const root = document.getElementById('review') as HTMLDialogElement;
  const el = (id: string) => document.getElementById(id)!;
  const pic = el('still') as HTMLImageElement;
  const ring = el('stops'),
    launch = el('launch') as HTMLButtonElement;
  const grade = el('grade') as HTMLSelectElement;
  let focus = 0,
    start = 0;
  function select(i: number, scroll = true) {
    focus = (i + stops.length) % stops.length;
    const s = stops[focus]!,
      src = images[s.key];
    const strip = el('moments');
    const series = (exposures[s.key] ?? []).filter(([key]) => images[key]);
    const view = (key: string, tag?: string) => {
      const data = images[key];
      if (data) {
        pic.src = 'data:image/webp;base64,' + data;
        pic.alt = [s.title, s.label, tag].filter(Boolean).join(' / ');
      } else pic.removeAttribute('src');
      pic.hidden = !data;
      Array.from(strip.children).forEach((btn, k) => btn.setAttribute('aria-pressed', String(series[k]?.[0] === key)));
    };
    strip.replaceChildren();
    strip.hidden = series.length < 2;
    if (!strip.hidden)
      for (const [key, tag] of series) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = tag;
        btn.onclick = () => view(key, tag);
        strip.append(btn);
      }
    strip.scrollLeft = 0;
    view(s.key, series.find(([key]) => s.key === key)?.[1]);
    el('stillNumber').textContent = String(focus + 1).padStart(2, '0') + ' / ' + stops.length;
    el('stillType').textContent = src ? 'Captured in engine' : 'Live field study';
    el('stillName').textContent = s.title;
    el('stillLabel').textContent = s.label;
    el('stillText').textContent = s.caption;
    Array.from(ring.children).forEach((btn, k) => btn.setAttribute('aria-pressed', String(k === focus)));
    if (scroll) {
      const item = ring.children[focus] as HTMLElement;
      ring.scrollLeft +=
        item.getBoundingClientRect().left -
        ring.getBoundingClientRect().left -
        (ring.clientWidth - item.offsetWidth) / 2;
    }
  }
  stops.forEach(({ title, key }, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    if (images[key])
      btn.style.backgroundImage =
        'linear-gradient(180deg,#0b101300,#0b1013ed),url(data:image/webp;base64,' + images[key] + ')';
    btn.textContent = title;
    btn.onclick = () => select(i);
    ring.append(btn);
  });
  select(0, false);
  el('older').onclick = () => select(focus - 1);
  el('newer').onclick = () => select(focus + 1);
  pic.addEventListener(
    'touchstart',
    (e) => {
      start = e.changedTouches[0]!.clientX;
    },
    { passive: true },
  );
  pic.addEventListener(
    'touchend',
    (e) => {
      const dx = e.changedTouches[0]!.clientX - start;
      if (Math.abs(dx) > 42) select(focus - Math.sign(dx));
    },
    { passive: true },
  );
  root.addEventListener('keydown', (e) => {
    if (e.target === grade) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      select(focus + (e.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  const shrink = () => root.classList.remove('expanded');
  root.addEventListener('cancel', (e) => {
    e.preventDefault();
    shrink();
  });
  pic.onclick = () => root.classList.toggle('expanded');
  el('shrink').onclick = shrink;
  el('openAtlas').onclick = () => {
    root.close();
    atlas();
  };
  launch.onclick = () => {
    root.close();
    enter(stops[focus]!, grade.value === '' ? undefined : (Number(grade.value) as VisualTier));
  };
  if (!navigator.gpu) {
    launch.disabled = true;
    launch.textContent = 'Live view needs WebGPU';
    grade.hidden = true;
  }
  return () => {
    shrink();
    root.showModal();
    root.focus();
    root.scrollTop = 0;
  };
}

// The emergency supply bay uses a fixed camera, independent of the survey's outdoor region.
export function studyCaption(stop?: Stop) {
  document.body.classList.toggle('bay', stop?.exercise === 'blackout');
  show('elapsed', stop?.exercise === 'return');
  button('elapsed').disabled = false;
  say('elapsed', 'Return in 29 min');
  if (!stop) return;
  say('heading', stop.title);
  say('sub', stop.label);
  say('note', stop.exercise === 'blackout' ? 'Fixed view from the crew door approach.' : stop.caption);
}
export function setStudy(stop: Stop) {
  const sites = REGIONS.filter((at) => at.startsWith(stop.id + '/'));
  options('namedSite', ['', ...sites], ['Field study', ...sites.map(label)]);
  list('namedSite').options[0]!.disabled = true;
  list('size').value = '1024';
  list('mode').value = 'Operations';
  input('orderSeed').value = '332';
  const set = (id: string, value: number, name: string) => {
    const menu = list(id);
    for (const opt of Array.from(menu.options)) if (opt.dataset['light']) opt.remove();
    const option = new Option(name, String(value), true, true);
    option.dataset['light'] = '1';
    menu.add(option);
    menu.value = String(value);
  };
  set('weather', stop.weather, Math.round(stop.weather * 100) + '% front');
  set('hour', stop.hour, stop.hour + ' h');
}
export function readout(frame: Frame, chosen: Stop | undefined, returning: boolean) {
  const trace = frame.traces;
  say(
    'visibility',
    chosen?.exercise === 'blackout'
      ? 'Emergency power'
      : trace && chosen?.exercise === 'return'
        ? (returning ? '29 min • ' : '') + trace.boots + ' prints / ' + trace.tyres + ' tire marks'
        : Math.round(frame.front * 100) + '% front • ' + frame.visibility + ' m',
  );
}
