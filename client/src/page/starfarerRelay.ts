import { itemArt, itemDialog, portableItems } from './itemInspection.ts';
// The portable v18 deployment runs in its own document. Consult its live controlled
// member on every open. A selected roster row cannot follow a Last Stand handoff.
import { commanderDialogs, commanderPanel, type CommandView } from './commanderCard.ts';
import type { SocialHost } from '../platform/social.ts';
import { socialPanel, socialDialog } from './socialPanel.ts';
import { pauseHeader } from './commanderBanner.ts';
import type { Starfarer, Trait } from '../../../shared/crew/starfarer.ts';
import { utilityOf } from '../../../shared/crew/supplies.ts';
import { line, slotArt, symbol } from './pauseInventory.ts';
import { pauseStyle } from './pauseStyle.ts';
import { identityCard, plainText, starfarerPanel, type Readings } from './starfarerCard.ts';
import { fieldWeapon, weaponDialog, type GunReading } from './weaponInspection.ts';

export type Snapshot = GunReading &
  Readings & {
    soldier: unknown;
    commander: string;
    command?: CommandView;
    social?: SocialHost;
    frags: number;
    med: number;
    sources: Trait[];
    time: number;
  };
export function relayCard(person: Starfarer, data: Snapshot, touch: boolean): string {
  const view = data.command ?? { profile: null, record: null };
  const seconds = Math.floor(data.time);
  const time = [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
  const med = utilityOf(person) === 'repairTool' ? 1 : data.med;
  const readings = portableItems(person, med, data.frags);
  function item(index: number, title: string, art: string, name: string, count: number) {
    const reading = readings[index];
    const slot = `<span class="sfSocket" aria-hidden="true">${reading ? itemArt(reading.facts) : art}</span><div><small>${title}</small><b>${plainText(name) || 'Empty'}</b>${reading ? '<small class="siPrompt">Inspect</small>' : ''}</div>${!name ? '' : '<strong>×' + count + '</strong>'}`;
    if (!reading) return `<div class="sfItem${name ? '' : ' sfVacant'}">${slot}</div>`;
    return `<button type="button" class="sfItem" data-inspect-item="${index}" aria-haspopup="dialog" aria-controls="sfItemCard">${slot}</button>`;
  }
  return `<style>
 :host{color-scheme:dark;background:#020a1599}:host,dialog{user-select:none;-webkit-user-select:none}*{box-sizing:border-box}
 [hidden]{display:none!important}button{cursor:pointer;text-transform:uppercase;touch-action:manipulation;border-radius:0}
 #panel{position:absolute;inset:0;display:flex;width:100%;height:100%}
 ${pauseStyle}
 </style>
 <div id="panel" class="view-paused">
 <div id="pause" role="dialog" aria-modal="true" aria-label="Stargrim pause menu">
 ${pauseHeader('Raum <b>/</b> Relay', time, touch ? '' : 'Esc', view.banner)}
 <nav aria-label="Pause menu"><button class="pTab" id="pauseTab0" data-do="starfarer" aria-controls="pauseView0" aria-current="page">${symbol(0)} Starfarer</button><button class="pTab" id="pauseTab1" aria-controls="pauseView1">${symbol(2)} Commander</button><button class="pTab" id="pauseTab2" aria-controls="pauseView2">${symbol(1)} Social</button><button class="pTab" id="sfOptions" aria-controls="pauseView3">${symbol(3)} Settings</button></nav>
 <section id="pauseView0" role="tabpanel" aria-labelledby="pauseTab0" tabindex="0">
 ${starfarerPanel(person, data)}
 <article class="pPane pPack sfKit">
 ${line('Equipped', data.reloading ? '<span>' + (data.crimson ? 'Venting' : 'Reloading') + '</span>' : '')}
 ${fieldWeapon(data)}
 ${line('Equipment')}
 <div class="sfEquipment">
 ${item(0, 'Utility', '<i class="sfCross"></i>', person.utility, med)}
 ${item(1, 'Throw', slotArt('frag'), person.throwable, data.frags)}
 </div></article>
 </section>
 <section id="pauseView1" role="tabpanel" aria-labelledby="pauseTab1" tabindex="0" hidden>${commanderPanel(view)}</section>
 <section id="pauseView2" role="tabpanel" aria-labelledby="pauseTab2" tabindex="0" hidden>${socialPanel()}</section>
 <section id="pauseView3" role="tabpanel" aria-labelledby="sfOptions" tabindex="0" hidden></section>
 ${commanderDialogs(view)}${socialDialog()}${identityCard(person, data)}${weaponDialog(data)}${readings.some(Boolean) ? itemDialog() : ''}</div></div>`;
}
