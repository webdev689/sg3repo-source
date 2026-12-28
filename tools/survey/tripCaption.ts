import type { Frame } from './messages.ts';
import { coverAt } from '../../client/src/mission/operations/districts.ts';
import type { Deployment } from '../../client/src/mission/operations/deployments.ts';
import { orders } from '../../client/src/mission/operations/provinces.ts';
import { setting } from '../../client/src/mission/operations/geography.ts';
import { notes } from './notes.ts';
import { subject, title } from './views.ts';
import { say, show, input, lit, button } from './controls.ts';
import type { Rail } from './surveyMap.ts';
export function sayCaption(site: Deployment, view: string, rail: Rail | undefined, along: number) {
  const key = subject(view),
    stop = site.sites.find(({ kind }) => kind === key);
  say('heading', title(view));
  say('sub', rail?.says(along) ?? (stop ? `${stop.priority} / ${Math.round(stop.y)} m` : site.province.region));
  say('note', stop ? orders[stop.kind][1] : (notes[key] ?? setting[site.shape]));
  show('slide', !!rail);
  input('slide').value = String(Math.round(along * 1000));
}

export function flightCaption(free: boolean, walking: boolean, view: string) {
  lit('fly', free && !walking);
  say('fly', free && !walking ? 'Reset' : 'Fly');
  button('walk').disabled = view === 'gallery';
  button('walk').setAttribute('aria-pressed', String(walking));
  lit('walk', walking);
  document.body.classList.toggle('free', free);
}

export function testCaption(on: boolean, view: string) {
  say('test', on ? 'Done' : 'Test damage');
  show('test', view !== 'gallery');
  show('charges', on);
  show('sight', on);
  say('damage', 'Aim at the center, or tap a target');
}

export function fieldCaption(frame: Frame, site: Deployment, cover: Uint8Array, free: boolean) {
  const { broken, cuts } = frame.damage;
  if (frame.feedback)
    say('damage', `${frame.feedback}. ${broken} broken, ${cuts} ${cuts === 1 ? 'crater' : 'craters'}`);
  say('visibility', `${Math.round(frame.front * 100)}% front, sight to ${frame.visibility} m`);
  const place = free ? `${coverAt(site, cover, frame.cam.x, frame.cam.z)} / ${Math.round(frame.cam.y)} m` : site.shape;
  say('location', `${site.province.name} / ${place}`);
}
