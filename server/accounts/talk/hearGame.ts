// The game's own names as players write them: planets, regions, missions, enemies, guns, gear, vehicles and sides.
// Planets, regions and gun models are read from the game's own tables, so a new one is known here at once.
import { FACTION_NAMES, FOUNDRY_MODELS } from '../../../shared/armory.ts';
import { PLANETS } from '../../../shared/war/galaxy.ts';
import type { Kind } from './types.ts';

export interface GameName {
  readonly kind: Kind;
  /** The word or words it is known by, in lower case and its plain form. */
  readonly head: string;
  /** As the game writes it, for a name of its own. */
  readonly name?: string;
  /** It is an everyday word too: taken only where no article or adjective stands before it. */
  readonly common?: boolean;
}

const title = (words: string) => words.replace(/(^|[ -])\p{Ll}/gu, (letter) => letter.toUpperCase());

const known = new Map<string, GameName>();
/** How many words the longest name that begins with a word has. */
const longest = new Map<string, number>();
const LONELY = new Set<string>();

function add(kind: Kind, words: string, head = words, more: Partial<GameName> = {}): void {
  if (known.has(words)) return;
  known.set(words, { kind, head, ...more });
  const all = words.split(' ');
  longest.set(all[0]!, Math.max(longest.get(all[0]!) ?? 0, all.length));
  if (all.length === 1 && !more.common) LONELY.add(words);
}

/** Kinds of thing a player names in many ways: the head, then every way to write it. */
const WAYS: Readonly<Partial<Record<Kind, string>>> = {
  thing: 'core:core cores|ring:the_ring|transmat:transmat transmats|relay:relay relays|recorder:recorder recorders',
  union: 'union:union unions',
  money: 'credit:credits',
  enemy:
    'skitterling:skitterling skitterlings skitter skitters skittering skitties|husk:husk husks|' +
    'flicker:flicker flickers|shrike:shrike shrikes|bulwark:bulwark bulwarks|ravager:ravager ravagers|' +
    'amalgamation:amalgamation amalgamations|tyrant:tyrant tyrants|lattice:lattice,the_lattice|' +
    'nest:nest nests|straggler:straggler stragglers|axis:axis',
  vehicle:
    'panther:panther panthers|panther supply:panther_supply|meerkat:meerkat meerkats meerkat_autocannon ' +
    'meerkat_cannon meerkat_launcher|mastiff:mastiff mastiffs mastiff_autocannon mastiff_siege_gun ' +
    'mastiff_grenadier siege_gun|frigate:frigate frigates',
  mission:
    'mission:mission missions|operation:operation operations|defense:defense defence defenses|' +
    'conquest:conquest conquests|expedition:expedition expeditions|sortie:sortie sorties|' +
    'escort:escort escort_mission escort_missions|convoy:convoy convoy_run convoy_mission|' +
    'supply run:supply_run supply_runs|blood trail:blood_trail blood_trails|breeding ground:breeding_ground|' +
    'broken column:broken_column|sky battery:sky_battery|missing garrison:missing_garrison|' +
    'deep roots:deep_roots|last shuttle:last_shuttle|dead freight:dead_freight|silent orbit:silent_orbit|' +
    'blackwater:blackwater|buried signal:buried_signal|last contact:last_contact|deep descent:deep_descent|' +
    'quarantine:quarantine|the hollow:the_hollow|hollow orbit:hollow_orbit the_hollow_orbit|' +
    'mercy of kestrel:mercy_of_kestrel|nine bell mine:nine_bell_mine nine_bell nine_bells|' +
    'ice house:ice_house the_ice_house|first watch:first_watch|last shift:the_last_shift',
  gear:
    'rifle:rifle rifles|carbine:carbine carbines|shotgun:shotgun shotguns|pistol:pistol pistols|' +
    'sniper:sniper snipers sniper_rifle|handgun:handgun handguns|gun:gun guns|weapon:weapon weapons|' +
    'blade:honorblade honorblades|gatling:gatling gatlings|flamethrower:flamethrower flamethrowers|' +
    'lobber:lobber lobbers|boost pack:boost_pack boost_packs boostpack jetpack|ordnance pack:ordnance_pack|' +
    'ordnance:ordnance ordinance|orbital:orbital orbitals|' +
    'airstrike:airstrike airstrikes air_strike air_strikes|' +
    'artillery strike:artillery_strike artillery_strikes|strafing run:strafing_run strafing_runs|' +
    'tactical beam:tactical_beam tac_beam|orbital barrage:orbital_barrage|walking barrage:walking_barrage|' +
    'railcannon:railcannon railcannons rail_cannon|field supplies:field_supplies|' +
    'supply drop:supply_drop supply_drops|supplies:supplies|' +
    'medpatch:medpatch medpatches med_patch med_patches|med drone:med_drone|support drone:support_drone|' +
    'ammo box:ammo_box|repair tool:repair_tool|repair kit:repair_kit repair_kits|kit:kit kits|' +
    'grenade:grenade grenades frag_grenade nade nades|frag:frag frags|inferno:inferno infernos|' +
    'vortex:vortex vortexes|armor:armor body_armor|helmet:helmet helmets helm helms|vest:vest vests|' +
    'chest plate:chest_plate chestplate chest_plates|ammo:ammo ammunition|magazine:mag mags|' +
    'scope:scope scopes|attachment:attachment attachments|shard:shards|alloy:alloy|bionic:bionic bionics|' +
    'transmitter:transmitter|breaker:breaker breakers|codex:codex|turret:turret turrets|' +
    'weapon case:weapon_case weapon_cases|badge:badge_of_honor',
};
for (const [kind, ways] of Object.entries(WAYS))
  for (const way of ways.split('|')) {
    const [head, list] = way.split(':') as [string, string];
    for (const words of list.split(/[ ,]/).filter(Boolean)) add(kind as Kind, words.replaceAll('_', ' '), head);
  }

/** The missions with a name of their own, by how it begins. */
const SPECIES = new RegExp(
  '^(?:conquest|nine bell|ice house|mercy|blood trail|breeding|broken|sky|missing|deep|last|dead|silent|' +
    'buried|the |hollow)',
);
for (const [words, name] of known)
  if (name.kind === 'mission' && SPECIES.test(words)) known.set(words, { ...name, name: title(name.head) });

const SIDES: readonly (readonly [string, string])[] = [
  ['crimson', 'crimsons'],
  ['jovian', 'jovians syndicate jovs'],
  ['saturnian', 'saturnians collective saturns'],
  ['dorset', 'dorsets consortium'],
];
for (const [side, more] of SIDES)
  for (const word of [side, ...more.split(' ')]) add('faction', word, side, { name: title(word) });
for (const name of Object.values(FACTION_NAMES))
  add('faction', name.toLowerCase(), name.split(' ')[0]!.toLowerCase(), { name });
for (const name of ['Terra Foundry', 'Deep Reach']) add('faction', name.toLowerCase(), name.toLowerCase(), { name });

/** Planets and regions whose names nobody writes for anything else. */
const OWN = new Set(
  'tern aurum rusk nacre kestrel sylva vitria marl calyx orra oxbow cairn eidolon umbra farwatch ferro'.split(' '),
);
for (const { id, regions } of PLANETS.values()) {
  add('planet', id, id, { name: title(id), common: !OWN.has(id) });
  for (const region of regions) {
    const words = region.slice(region.indexOf('/') + 1).replaceAll('-', ' ');
    add('place', words, words, { name: title(words), common: !words.includes(' ') });
  }
}
add('planet', 'raum', 'raum', { name: 'Raum' });
for (const far of ['mars', 'earth', 'jupiter', 'saturn', 'venus', 'uranus'])
  add('planet', far, far, { name: title(far), common: true });
for (const place of [
  'sol court',
  'sol memorial',
  'cinder ward',
  'slip exchange',
  'the terraces',
  'bastion row',
  'union avenue',
])
  add('place', place, place, { name: title(place) });
for (const model of Object.values(FOUNDRY_MODELS).flat())
  add('gear', model.toLowerCase(), model.toLowerCase(), { name: model, common: true });

/** A word the game has for itself, which is never a typo of another. */
export const isGameWord = (word: string): boolean => LONELY.has(word) || OWN.has(word);

/** The longest name of the game that begins at a word, with how many words it has. */
export function gameNameAt(
  words: readonly { readonly word: string }[],
  spot: number,
): readonly [GameName, number] | undefined {
  const most = longest.get(words[spot]!.word) ?? 0;
  for (let size = Math.min(most, words.length - spot); size > 0; size--) {
    const name = known.get(
      words
        .slice(spot, spot + size)
        .map(({ word }) => word)
        .join(' '),
    );
    if (name) return [name, size];
  }
  return undefined;
}
