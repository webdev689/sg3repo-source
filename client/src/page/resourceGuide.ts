// A read-only page beside the same wallet shown on the Commander's record.
import { commandFunds } from '../../../shared/crew/commandRecord.ts';
import { districts } from '../../../shared/crew/districts.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { fieldKeys } from '../platform/keyBindings.ts';
import { lootColor, lootIcon, lootName, type CommandBank } from '../platform/loot.ts';
import type { Paused, Prefs } from '../platform/messages.ts';
import { pauseContext } from '../platform/missionAccess.ts';
import type { CommandView } from './commanderCard.ts';
import { inspectionTitle, plainText as text } from './starfarerCard.ts';
import { mark } from './weaponInspection.ts';

export const resourceButton =
  '<button type="button" id="fundOpen" aria-haspopup="dialog" aria-controls="fundCard">Shops &amp; resources</button>';

export function resourceGuide(
  view: CommandView,
  run: Paused,
  prefs: Prefs,
  balance: (amount: number | null) => string,
) {
  const bank: CommandBank | undefined = run.haul?.bank ?? run.commandBank;
  const funds = commandFunds(view.record, bank, view.crewSaid);
  const faction = view.profile?.pledge ?? view.record?.faction;
  const hall = districts[factions.findIndex((name) => name === faction)]?.name;
  const keys = fieldKeys(prefs);
  const map = run.touch ? 'Tap Codex' : run.pad ? 'Press View' : 'Press ' + text(keys.codex);
  const use = run.touch ? 'Use' : run.pad ? 'A' : text(keys.interact);
  const directory = run.touch ? 'Tap Directory' : run.pad ? 'Press View' : 'Press Tab';
  const location = pauseContext(run);
  // The Court and vessel have their own controls. Only mining and the Codex use field bindings.
  const land = run.touch ? 'Sol Court' : run.pad ? 'Y' : 'N';
  const talk = run.touch ? 'tap the prompt' : run.pad ? 'press A' : 'press E';
  const entry = run.frigate
    ? 'Leave the frigate by its airlock to reach Sol Court.'
    : location === 'city'
      ? 'You’re in Sol Court.'
      : `From the vessel in orbit around Raum, hold <b>${land}</b> to land in Sol Court.`;
  const crew = view.profile?.pledge
    ? 'Hire at your faction’s hall. Equip purchases at <b>Crew</b> aboard your vessel.'
    : 'Pledge to a faction to hire at its hall and use <b>Crew</b> aboard your vessel.';
  const practice = location === 'deployment' && !run.shared;
  const recovery = practice
    ? '<b>Training</b> · This run pays no rewards.'
    : location === 'deployment' && run.alone
      ? 'Extract to keep the Alloy, Shards and personal loot in your pack.'
      : 'If anyone extracts, the squad shares packed Alloy and Shards. Extract with personal loot to keep it.';
  const row = (kind: keyof typeof funds, purpose: string, earn: string, spend: string) => {
    const item = { kind, tier: 0 };
    return `<section style="--coin:${lootColor(item)}">
      <div class="fundKind">${lootIcon(item)}<div><h3>${lootName(item)}</h3><b>${balance(funds[kind])}</b></div></div>
      <div><h4>${purpose}</h4><p>${earn}</p><p>${spend}</p></div></section>`;
  };
  return `<dialog id="fundCard" aria-labelledby="fundTitle">
    ${inspectionTitle('fund', 'Shops &amp; resources', mark('perk'))}
    <div class="fundBody">
    <p class="fundRoute">${entry} ${directory} and select <b>${hall ?? 'a faction hall'}</b>. Follow the pin to the envoy, ${talk} and choose <b>Trade &amp; requests</b>.</p>
    ${row(
      'credits',
      'Gear and recruits',
      'Finish the main objective and extract for full mission pay. Sell spare items from vessel storage at any faction shop.',
      `Buy gear under <b>Trade</b>. ${crew}`,
    )}
    ${row(
      'alloy',
      'Ship modules and ordnance',
      `${map} on a mission. Silver hexagons mark nearby deposits. Hold <b>${use}</b> to mine a silver-veined rock. When the grid opens, drag Alloy into your pack or select it and choose <b>To pack</b>. Or choose <b>Take what fits</b>.`,
      'Spend Alloy at <b>Operations</b> by the hangar. Upgrade modules to unlock higher ordnance ranks.',
    )}
    ${row(
      'shards',
      'Cosmetics',
      'Search satchels during online missions. If you find Shards, move them to your pack.',
      'Open <b>Cosmetic Shop</b> at a <b>Sol Memorial</b> terminal in the square or at <b>Sol Relay</b> in the vessel passage.',
    )}
    <p class="fundRoute"><b>Union Writs</b> <span data-writs hidden></span> · Open Social → Union hall for daily tasks. The Writs you earn are yours. Spend them on insignia, outfits, Deep Reach weapons and furniture at the Unionmaster in the city district of Sol Court or aboard your frigate.</p>
    <p class="fundRoute">${!practice && !run.online && !run.shared ? '<b>Offline missions pay no rewards.</b> ' : ''}${recovery}</p>
    </div></dialog>`;
}
