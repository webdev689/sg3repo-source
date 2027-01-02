import { pilotName } from '../platform/pilotGlyph.ts';
import { options } from '../../../shared/crew/look.ts';
import type { CommanderDisplay } from '../../../shared/rooms/departures.ts';
import type { Person, Union } from '../../../shared/union/types.ts';
import { canReadService, playerById, type SocialView } from '../platform/social.ts';
import { plainText as text } from './starfarerService.ts';
import { badge } from './unionArt.ts';

/** Keep the card keyed to an exact account or roster ID. A callsign by itself is never a lookup key. */
export function inspected(data: SocialView, id: string, connected: boolean): CommanderDisplay | undefined {
  if (id.startsWith('ai:')) {
    const contact = data.watch?.contacts.find((row) => row.id === id.slice(3));
    return contact && contact.bond !== 'blocked' ? data.pilotDisplays?.[contact.id] : undefined;
  }
  if (!connected || !canReadService(data, id)) return;
  const player = playerById(data, id);
  const record = player?.service;
  if (!player || !record?.commander || '@' + record.name !== id) return;
  // The room packet has no slot number. Take both pictures from the same
  // occupied save even if two slots share a callsign or a visitor is aboard.
  return record.commander;
}

export function memberDisplay(person: Person, union: Union): CommanderDisplay {
  return {
    alias: person.name,
    foundry: person.foundry,
    ...(person.look && { look: person.look }),
    vessel: person.vessel ?? '',
    modules: person.modules ?? 0,
    livery: person.livery ?? -1,
    union: {
      name: union.name,
      tag: union.tag,
      rank: person.rank,
      sigil: union.sigil,
      outfit: !!person.equipped?.includes('outfit'),
      insignia: !!person.equipped?.includes('insignia'),
    },
  };
}

export function showcase(profile: CommanderDisplay, fallback = '', pilot = false) {
  const { union, look, vessel, alias } = profile;
  const coat = look ? (union?.outfit ? 'Union Outfit' : options.outfit[look.outfit]) : '';
  const affiliation = union
    ? badge(union.sigil) +
      '<strong>' +
      text(union.name) +
      ' <em>[' +
      text(union.tag) +
      ']</em></strong><span>' +
      text(union.rank) +
      '</span>'
    : '<strong>' + text(union === null ? 'Independent' : fallback || 'Unavailable') + '</strong>';
  const turn = (step: number, label: string) =>
    '<button type="button" data-turn="' +
    step +
    '" aria-label="Turn commander ' +
    label +
    '" disabled><i></i></button>';
  return `<div class="soShowcase">
    <div class="soAllegiance"><small>Union</small>${affiliation}</div>
    <div class="soModel">
      <div class="soStage"><span>${look ? 'Loading…' : 'Unavailable'}</span>
        ${look ? '<canvas hidden data-actor width="48" height="64" aria-label="' + text(alias) + '"></canvas>' + turn(-1, 'left') + turn(1, 'right') : ''}
      </div>
      <div class="soCaption"><small>Commander</small><strong>${pilot ? pilotName(text(alias)) : text(alias)}</strong>${coat ? '<span>' + text(coat) + '</span>' : ''}</div>
    </div>
    <div class="soModel">
      <div class="soStage"><span>${vessel ? 'Loading…' : 'Unavailable'}</span>
        ${vessel ? '<canvas hidden data-vessel width="960" height="540" aria-label="' + text(vessel) + '"></canvas>' : ''}
      </div>
      <div class="soCaption"><small>Vessel</small><strong>${text(vessel || 'Unavailable')}</strong></div>
    </div>
  </div>`;
}
