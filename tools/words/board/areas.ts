// Where a player meets the words of each file: the parts of the game in the order the board lists them, each with its
// sections. A file goes to the first section that names it; `*` stands for any letters. The mission's dialogue is set
// out by the story, whatever file holds it (story.ts).
export const DIALOGUE = 'Mission dialogue';
/** Where a file no section names yet is listed, under its own name: give it a section here. */
export const UNSORTED = 'Not sorted yet';

const AREAS: readonly (readonly [string, Readonly<Record<string, string>>])[] = [
  [DIALOGUE, { 'Not placed in the story yet': 'mission/dialogue mission/passageDialogue mission/rescueDialogue' }],
  [
    'Voices and overheard talk',
    {
      'Your squad in the field': 'mission/fieldSpeech*',
      'The watch aboard your vessel': 'keel/watch',
      'Your crew between missions': 'crew/crewLines',
      'People in Sol Court': 'game/courtTalk game/courtWatches game/courtReports gpu/courtDetail gpu/courtSquare',
      'Residents you can talk to': 'game/courtResidents',
      'Shopkeepers': 'crew/marketStock',
      'Sounds in the captions': 'platform/directions',
    },
  ],
  [
    'Objectives and orders',
    {
      'Rescue, hatch and passage': 'scene/rescueGuide scene/rescueHud scene/intake scene/passage',
      'The ward and observatory': 'scene/hollowGuide mission/hollowCues mission/src/hollow',
      'Grenades and repairs': 'mission/demolition mission/repairs',
      'Orders on the map': 'scene/watchOrders',
      'Operations': 'platform/operationOrders operations/sortieOrders',
    },
  ],
  [
    'Expeditions',
    {
      'Contracts': 'game/contractBrief operations/shiftContract',
      'The Last Shift, spoken': 'platform/lastShiftCalls',
      'The Last Shift, logs, rolls and names': 'platform/lastShiftRecords',
      'Freight and growth calls': 'operations/expeditionLog operations/shiftReturnLine',
      'Prompts and display': 'scene/expeditionHud',
      'Names of rooms and places': 'operations/expeditionPlan platform/expeditionNames operations/shiftStrata',
      'Signs on the walls': 'operations/shift*',
    },
  ],
  [
    'HUD and field prompts',
    {
      'Main display': 'scene/hud arms/hud scene/overlay arms/overlay scene/paint scene/feedback scene/director',
      'Hints': 'scene/guidance scene/fieldGuide scene/heavyHint scene/prompt arms/traversal scene/traversal',
      'Touch buttons': 'scene/touch',
      'Weapons and gear': 'arms/* scene/gear scene/gunSight scene/fieldArms scene/lockHud crew/heavySoldier',
      'Squad': 'scene/squadHud scene/shared mission/crew/* mission/recovery',
      'Vehicles': 'scene/rideHud scene/called* scene/vehicleOptics scene/boostGauge',
      'Orbital and air support': 'scene/quickOrbitals scene/strike* scene/support* scene/transmat',
      'Map and compass': 'scene/chart scene/compass scene/fieldUnit scene/fieldPlan',
      'Searching and recordings': 'scene/finds mission/findSource scene/missionHud scene/recorder scene/vault',
      'Operations': 'scene/sortieHud scene/wayHud scene/contactHud',
      'Defense': 'scene/holdHud',
      'Patrols who need help': 'scene/lineHud scene/lineOrders',
      'The Bulwark and the relay yard': 'scene/bulwark scene/yard hostiles/*',
      'Scenes': 'scene/axisFilm scene/vesselFilm scene/world scene/draw',
    },
  ],
  [
    'Briefings and results',
    {
      'Briefing screen': 'page/briefing* game/briefing game/briefMaps',
      'Mission places': 'operations/provinces operations/regions operations/townPlan operations/conquestPlan',
      'Where you can land': 'operations/sortiePlan',
      'Getting ready to go down': 'game/departure game/expedition game/transmatPads game/companyCall game/deployment',
      'Results screen': 'page/menuOutcome platform/outcome crew/debrief crew/commandPayment game/missionResult',
      'What a mission changed': 'platform/afterWords',
    },
  ],
  [
    'Galaxy map and Conquest',
    {
      'Planets': 'game/planetWords',
      'Map screens': 'game/galaxy* game/conquestDisplay game/conquestHud game/conquestMenus game/conquestReport',
      'War news': 'game/frontWords platform/warWords game/conquestLog',
      'Council votes': 'game/conquestCouncil game/conquestBallot net/warLink accounts/war',
      'Fleets': 'game/conquestFleets game/fleet* platform/relayWords war/fleet accounts/orbit',
      'Supplies': 'game/conquestSupply',
      'Battles on the ground': 'platform/battle scene/battleOrders scene/conquestHud',
      'Names and other words': 'game/conquest* war/*',
    },
  ],
  [
    'Sol Court and your vessel',
    {
      'Arriving home': 'game/travelHold game/homecoming game/homeRoute game/homeInput game/courtView',
      'First Watch': 'game/firstWatch game/watch*',
      'Sol Relay': 'game/relayStation page/relayFace page/relayReader page/solRelay platform/relay',
      'Mailbox': 'game/campaignMail page/mailbox platform/mail accounts/deliveries',
      'Union charter and membership':
        'page/unionDesk page/unionSocial page/unionScreen page/unionArt platform/unionSigil union/crew union/registry union/state union/view',
      'Unionmaster and equipment': 'page/unionMarket page/unionGear union/catalog union/yard accounts/union*',
      'Union frigates and patrols':
        'game/union* page/unionFrigate page/unionArrange union/drill union/pilots union/report union/*',
      'City directory and display': 'game/court* crew/districts',
      'Aboard your vessel': 'game/vesselHud game/deck* game/crewConsole game/operations keel/sections',
      'Firing range': 'game/firingRange game/range* scene/rangeHall',
      'Crew console': 'page/console*',
      'Operations console': 'page/operations*',
      'Ordnance': 'platform/ordnance page/ordnanceFilm rules/ordnance rules/vehicles',
      'Vessel upgrades, name and paint': 'platform/vessel* platform/interiors page/registryForm accounts/vessels',
    },
  ],
  [
    'Gear, shops and workshop',
    {
      'Inventory': 'page/pauseInventory page/recovery crew/fieldCargo crew/flightCargo',
      'Melee weapons': 'page/meleeView crew/melee platform/meleeArt',
      'Cargo and storage': 'page/cargo* page/quantity game/cargoView crew/cargo crew/storage shared/fieldCargo',
      'Weapons':
        'page/weapon* page/armoryPanel page/fieldArmory platform/armory* shared/armory crew/weapon* crew/gearDesk',
      'Finishes': 'platform/liveries',
      'Items': 'platform/itemFacts page/itemInspection crew/supplies crew/protection shared/loot',
      'Traits and buffs': 'crew/fieldSources',
      'Workshop': 'page/workshop* crew/workshop crew/mastery',
      'Foundry': 'page/foundry*',
      'Market': 'page/market* page/finishPreview page/inspect crew/market* platform/marketSigns',
      'Faction envoys': 'page/exchange* crew/factionDesk',
    },
  ],
  [
    'Commander and crew',
    {
      'Commander': 'page/commander* page/resourceGuide crew/commander* crew/serviceRank accounts/commanders',
      'Level ups and promotions': 'page/promotionView',
      'Titles': 'crew/title* page/title*',
      'Starfarer cards': 'page/starfarer* crew/starfarer platform/fieldSoldier platform/fieldIdentity game/shellAction',
      'Recruits': 'crew/recruit* crew/serviceCalls',
      'Crew and quarters': 'page/quartersPanel page/crewBook game/crewDesk crew/quarters crew/muster accounts/crews',
      'Injuries, training and losses': 'crew/medical crew/training crew/losses crew/recovery',
      'Looks': 'crew/look crew/portrait',
      'Archive': 'page/evidence* platform/fieldEvidence page/courtArchive',
    },
  ],
  [
    'Friends, Companies and chat',
    {
      'AI commanders':
        'page/watchPanel platform/pilotGlyph shared/commanders shared/commandPlan shared/commandAir game/missionAir accounts/command* accounts/reasoning/*',
      'Friends':
        'page/social* page/inspectionView platform/social net/social* game/friendsDesk accounts/friends accounts/social',
      'Companies': 'page/envoy* accounts/companies',
      'Company notices': 'page/departureBoard accounts/departures rooms/departures',
      'Chat': 'page/chat* game/chatDesk accounts/chat*',
    },
  ],
  [
    'Menus and settings',
    {
      'Opening film': 'page/opening*',
      'Welcome': 'page/welcome',
      'Main menu and new game': 'page/menuText page/menu page/menuLook page/menuStage client/index',
      'Pause menu and settings': 'page/menuPauseText page/settingsPanel platform/difficulty page/perfReadout',
      'Questions and forms': 'page/menuConfirm page/menuForms page/notice',
      'Keys and buttons': 'page/menuKeys platform/keyBindings',
      'Desktop app settings': 'page/menuDesktop platform/desktop',
    },
  ],
  [
    'Signs and screens in the world',
    {
      'Sol Court': 'gpu/*',
      'Your vessel': 'keel/*',
      'The Hollow Orbit': 'wreck/*',
      'Out in the field': 'operations/* mission/field/*',
    },
  ],
  [
    'Accounts, connection and errors',
    {
      'Your account': 'page/accountPart page/menuAccount game/accountDesk net/accounts platform/accountMessages',
      'What the accounts answer': 'server/accounts/*',
      'Connection to a room': 'rooms/closes net/* server/rooms/*',
      'When the game cannot run': 'platform/words game/missionRoute game/startWorld page/play platform/missionAccess',
      'Desktop app': 'desktop/src/*',
    },
  ],
  [
    'Website and launcher',
    {
      'Front page': 'site/index',
      'Game tour': 'site/gameplay',
      'Universe': 'site/universe',
      'Field guide': 'site/field',
      'Pictures and films': 'site/media site/files site/page',
      'Launcher': 'launcher/index launcher/launcher launcher/player launcher/connection',
      'Launcher settings': 'launcher/settings',
      'Launcher news': 'launcher/dispatch launcher/bulletins',
    },
  ],
  [UNSORTED, {}],
];

export const areas = AREAS.map(([name]) => name);

const SECTIONS = AREAS.flatMap(([area, sections]) =>
  Object.entries(sections).map(([part, files]) => {
    const names = files.split(' ').map((name) => name.replaceAll('*', '[^/]*'));
    return { area, part, files: RegExp(String.raw`(^|/)(${names.join('|')})\.\w+$`) };
  }),
);

/** The part of the game and the section a file's words are listed in, and its place among the sections. */
export function sectionOf(file: string, name: string) {
  const order = SECTIONS.findIndex(({ files }) => files.test(file));
  const { area, part } = SECTIONS[order] ?? { area: UNSORTED, part: name };
  return { area, part, order };
}
