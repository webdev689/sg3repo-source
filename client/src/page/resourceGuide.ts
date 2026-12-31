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
  const entry = location === 'city' ? 'You’re in Sol Court.' : 'Land at Sol Court from orbit around Raum.';
  const practice = location === 'deployment' && !run.shared;
  const row = (kind: keyof typeof funds, purpose: string, earn: string, spend: string) => {
    const item = { kind, tier: 0 };
    return `<section style="--coin:${lootColor(item)}">
      <div class="fundKind">${lootIcon(item)}<div><h3>${lootName(item)}</h3><b>${balance(funds[kind])}</b></div></div>
      <div><h4>${purpose}</h4><p>${earn}</p><p>${spend}</p></div></section>`;
  };
  return `<dialog id="fundCard" aria-labelledby="fundTitle">
    ${inspectionTitle('fund', 'Shops &amp; resources', mark('perk'))}
    <div class="fundBody">
    <p class="fundRoute">${entry} ${directory} and select <b>${hall ?? 'a faction hall'}</b>. Follow the pin to the envoy and choose <b>Trade &amp; requests</b>.</p>
    ${row(
      'credits',
      'Gear and recruits',
      'Finish the main objective and extract for full mission pay. Sell spare items from vessel storage at any faction shop.',
      'Buy gear under <b>Trade</b>. Hire at your faction’s hall. Equip purchases at <b>Crew</b> aboard your vessel.',
    )}
    ${row(
      'alloy',
      'Ship modules and ordnance',
      `${map} on a mission. Silver hexagons mark nearby deposits. Hold <b>${use}</b> at the deposit, select Alloy and choose <b>To pack</b>.`,
      'Spend Alloy at <b>Operations</b> by the hangar. Upgrade modules to unlock higher ordnance ranks.',
    )}
    ${row(
      'shards',
      'Cosmetics',
      'Search satchels during online missions. If you find Shards, move them to your pack.',
      'Select <b>Sol Memorial</b> in the directory. Open <b>Cosmetic Shop</b> at a terminal to preview outfits, banners and weapon finishes.',
    )}
    <p class="fundRoute">${practice ? '<b>Training</b> · This run pays no rewards. ' : !run.online && !run.shared ? '<b>Offline missions pay no rewards.</b> ' : ''}If anyone extracts, the squad shares packed Alloy and Shards. Extract with personal loot to keep it.</p>
    </div></dialog>`;
}
