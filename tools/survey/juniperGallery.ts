import type { Assets } from './messages.ts';

// Stills and matched lighting comparisons remain available without a graphics adapter.
export function juniperGallery(pictures: Assets['pictures'], root: HTMLElement, menu: HTMLElement) {
  const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
  const text = (selector: string, label: string) => {
    $(selector).textContent = label;
  };
  const front = $('#hero');
  const originals = [
    'Crossfire · 5.7 s',
    'Auxiliary · 10.3 s',
    'Push · 14.7 s',
    'Station · 18 s',
    'Contact · 20.8 s',
    'Meerkat · 55 s',
    'Return · 85.8 s',
    'Approach · 0 s',
    'Escort · 1.5 s',
    'Panther · 3.5 s',
  ];
  const stills = originals.flatMap((name, i) => {
    const bytes = pictures?.['juniper' + i];
    const before = pictures?.['reference' + i];
    return bytes ? [{ name, bytes, before }] : [];
  });
  if (!stills.length)
    stills.push({ name: 'Juniper • R3 reference', bytes: pictures?.['forest'] ?? '', before: undefined });
  const flip = $('#flip');
  let index = 0;
  let reference = false;
  function display(by: number, compare = false) {
    index = (index + stills.length + by) % stills.length;
    const frame = stills[index]!;
    reference = compare && !!frame.before;
    front.style.backgroundImage = 'url(data:image/webp;base64,' + (reference ? frame.before : frame.bytes) + ')';
    flip.hidden = !frame.before;
    text('#flip', reference ? 'Show R4' : 'Show R3');
    text('#tag', frame.name);
    text('#count', (reference ? 'R3' : 'R4') + '  /  ' + String(index + 1).padStart(2, '0') + ' of ' + stills.length);
  }
  display(0);
  flip.onclick = () => display(0, !reference);
  const inspect = () => {
    text('#expand', root.classList.toggle('inspect') ? 'Close' : 'Inspect');
    display(0);
  };
  $('#prev').onclick = () => display(-1);
  $('#next').onclick = () => display(1);
  $('#expand').onclick = inspect;
  let swipe = 0;
  menu.addEventListener(
    'touchstart',
    (e) => {
      swipe = e.touches[0]?.clientX ?? 0;
    },
    { passive: true },
  );
  menu.addEventListener(
    'touchend',
    (e) => {
      const step = (e.changedTouches[0]?.clientX ?? swipe) - swipe;
      if (Math.abs(step) > 58) display(step < 0 ? 1 : -1);
    },
    { passive: true },
  );
  $('#atlas').onclick = () => {
    location.hash = 'atlas';
    location.reload();
  };
  return { display, inspect, flip };
}
