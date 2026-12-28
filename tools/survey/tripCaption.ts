import type { Frame } from './messages.ts';
import { coverAt } from '../../client/src/mission/operations/districts.ts';
import type { Deployment } from '../../client/src/mission/operations/deployments.ts';
import { say } from './controls.ts';

export function fieldCaption(frame: Frame, site: Deployment, cover: Uint8Array, free: boolean) {
  const { broken, cuts } = frame.damage;
  if (frame.feedback)
    say('damage', `${frame.feedback}. ${broken} broken, ${cuts} ${cuts === 1 ? 'crater' : 'craters'}`);
  const place = free ? `${coverAt(site, cover, frame.cam.x, frame.cam.z)} / ${Math.round(frame.cam.y)} m` : site.shape;
  say('location', `${site.province.name} / ${place}`);
}
