import { AccountDesk, accountsFailed } from './accountDesk.ts';
import { CrewConsole } from './crewConsole.ts';
import { CrewDesk } from './crewDesk.ts';
import { FriendsDesk } from './friendsDesk.ts';
import { ARMORY } from '../mission/arms/sheets.ts';
// The Hollow Orbit, once its thread has a device: booted as ChatGPT's `boot()` boots it (every part ready, the fonts,
// the poster), the room joined, its run made from the room's start, and the frames begun. Each frame hears the input,
// plays the ticks its time adds up to at the rules' 60 a second, each with the controls held, and paints the run the
// way `frame(t)` does: not while it is paused or down. Loaded by the thread's entry while the device is asked for.
import { realClock } from '../../../shared/rooms/clock.ts';
import { COURT, MISSION, RUN, VESSEL } from '../../../shared/rooms/roomNames.ts';
import { sizeCanvas } from '../platform/canvasSize.ts';
import { FrameGuard } from '../gpu/frameGuard.ts';
import { GpuTimer } from '../gpu/gpuTimer.ts';
import { missionTransfer } from '../gpu/passage.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { inMission } from '../platform/missionAccess.ts';
import { stageOf } from '../platform/introStage.ts';
import { watchDevice } from '../gpu/start.ts';
import { Keel } from '../mission/keel/keel.ts';
import { advanceOrbitalWrist } from '../mission/arms/orbitalWrist.ts';
import { renderer } from '../mission/render/renderer.ts';
import type { Particle, Run } from '../mission/run.ts';
import { loadAftermath } from '../mission/hostiles/aftermath.ts';
import { Arms, Crew, Hostiles, Raum } from '../mission/scene/elsewhere.ts';
import type { Film } from '../mission/scene/frame.ts';
import { silhouette } from '../mission/crew/silhouette.ts';
import { loadTravel } from '../mission/crew/combat.ts';
import { loadRescueCarry } from '../mission/crew/rescueCarry.ts';
import { prepareWrist } from '../mission/scene/wristArt.ts';
import { deckForeground, paint } from '../mission/scene/paint.ts';
import { REF_SCREEN, screenOf } from '../mission/scene/screen.ts';
import { AccountLink } from '../net/accounts.ts';
import { placeOf } from '../net/address.ts';
import { dialAlone, dialOnline, type RoomThread } from '../net/channels.ts';
import { aloneCommanders, onlineCommanders } from '../net/commanders.ts';
import { CourtLink } from '../net/courtLink.ts';
import { openMissionLink } from '../net/missionLink.ts';
import { SocialLink } from '../net/socialLink.ts';
import { SquadLink } from '../net/squadLink.ts';
import { artAt } from '../platform/art.ts';
import { faces } from '../platform/fonts.ts';
import { defaultVolume } from '../platform/preferences.ts';
import { type FilmSaid, type Prefs, SAVES_UNREAD } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { loadCompany } from '../rules/company.ts';
import type { MissionInput } from '../rules/input.ts';
import { loadMission, type MissionOptions } from '../rules/mission.ts';
import { controls, hear } from './controls.ts';
import { DeckCompany } from './deckCompany.ts';
import { askedMission, type Step, supplied } from './deployment.ts';
import { Expedition } from './expedition.ts';
import { FixedStep } from './fixedStep.ts';
import { SAVER_FPS, startFrames } from './frames.ts';
import { createHomecoming } from './homecoming.ts';
import { GalaxyRoute } from './galaxyRoute.ts';
import { HomeRoute } from './homeRoute.ts';
import { Operations } from './operations.ts';
import { OrbitShips } from './orbitShips.ts';
import { Layers, type Showing } from './layers.ts';
import { PerfMeter } from './perfMeter.ts';
import { roomLines } from './roomLines.ts';
import { Shell } from './shell.ts';
import { crewUpdates } from './foundry.ts';
import { FoundryPlayer } from './foundryPlayer.ts';
import { ShipPainter } from './shipPainter.ts';
import { shipProfiles } from './shipProfiles.ts';
import { sparked } from './sparks.ts';
import { commandDeck } from './vesselAccess.ts';
import { deckCards } from './vesselHud.ts';
import { warmUp } from './warmUp.ts';
import { Warp } from './warp.ts';

/** The settings before the page says its own: the reference's. */
const FIRST_PREFS: Prefs = { steady: false, assist: true, story: false, volume: defaultVolume, sens: 1, saver: false };

/** The longest frame the reference steps whole, seconds: a longer one is let go. */
const FRAME_MOST_S = 0.14;

const optionsOf = ({ assist, story, steady }: Prefs): MissionOptions => ({ assist, story, steady });

/** Loads the three faces into the thread's own fonts, which its 2D layer draws with. */
async function loadFonts(): Promise<void> {
  const fonts = (self as unknown as { fonts: FontFaceSet }).fonts;
  await Promise.all(faces().map(async (face) => fonts.add(await face.load())));
}

/** The title's poster, `img#title`. */
async function loadPoster(): Promise<ImageBitmap> {
  const answer = await fetch(artAt('mission/title/poster'));
  if (!answer.ok) throw new Error(`the poster did not load: ${answer.status}`);
  return createImageBitmap(await answer.blob());
}

/** The title film as the 2D layer reads it: before the page shows a picture, not yet ready, so the poster shows. */
const filmOf = (film: FilmSaid | null, poster: ImageBitmap): Film => ({
  readyState: film?.frame ? film.readyState : 0,
  currentTime: film?.currentTime ?? 0,
  image: film?.frame ?? poster,
});

/** Starts the game on `device`, drawing into `canvas`, with what it has of the page in `platform`; alone, its room
 *  runs on a thread `startRoom` starts. Done once the run is made and its first frame asked for. */
export async function runGame(
  device: GPUDevice,
  canvas: OffscreenCanvas,
  overlay: OffscreenCanvas,
  foreground: OffscreenCanvas,
  platform: Platform,
  startRoom: () => RoomThread,
): Promise<void> {
  watchDevice(device, { lost: (why) => platform.deviceLost(why), fault: (error) => platform.fault(error) });
  platform.menus({ kind: 'loading', loading: { kind: 'signal' } });
  const layers = new Layers(device, canvas, overlay, foreground);
  const meter = platform.perfShown
    ? new PerfMeter((perf) => platform.showPerf({ ...perf, link: link.measured }))
    : null;
  const timer = meter && GpuTimer.forDevice(device, (milliseconds) => meter.gpuTook(milliseconds));
  meter?.timeWith(timer);
  const stamps = () => timer?.writes();
  const booted = Promise.all([
    renderer(device, () => layers.world, stamps),
    loadMission(),
    loadPoster(),
    Keel.prepare(device, layers.bridge.format, stamps),
    Crew.ready,
    prepareWrist(),
    loadRescueCarry(),
    Raum.ready,
    Arms.ready,
    Hostiles.ready,
    loadAftermath(platform.prefs?.blood !== false),
    loadFonts(),
  ]);
  const [world, mission, poster] = await booted.catch((error: unknown) => {
    const why = error instanceof Error ? error.message : String(error);
    platform.menus({ kind: 'loading', loading: { kind: 'failed', why } });
    throw error;
  });

  const bound = askedMission(platform.search);
  const place = placeOf(platform.search);
  const accounts = place.kind === 'online' ? new AccountLink(place.accounts, platform.store) : null;
  // Before the room is joined: a sign-in with Discord says whose commanders it is joined with.
  const came = accounts && platform.came && (await accounts.fromDiscord(platform.came).catch(accountsFailed));
  const commanders = accounts ? onlineCommanders(accounts, platform.store) : aloneCommanders(platform.store);
  const slot = () => commanders.slot;
  const dial =
    place.kind === 'online' && accounts
      ? dialOnline(place.rooms, RUN, accounts, slot)
      : dialAlone(startRoom, platform.store, slot);
  const lines = roomLines(platform.say.bind(platform));
  const said = { line: lines.campaign, outdated: platform.outdated.bind(platform) };
  let heardPrefs = platform.prefs;
  // The settings the run has, in the page as in the room: those its join carried, then each an act sets.
  let handed = optionsOf(heardPrefs ?? FIRST_PREFS);
  const link = openMissionLink(dial, handed, said, realClock);

  const galaxy = new GalaxyRoute(device, platform, ARMORY);
  // Online, the city is shared; alone, no one else walks it.
  const court: CourtLink | undefined =
    place.kind === 'online' && accounts
      ? new CourtLink(
          dialOnline(place.rooms, COURT, accounts, slot, undefined, () => court?.beside ?? null),
          realClock,
        )
      : undefined;
  const social = accounts && new SocialLink(accounts, realClock);
  const company =
    place.kind === 'online' && accounts && social
      ? new DeckCompany(dialOnline(place.rooms, VESSEL, accounts, slot), realClock, social)
      : null;
  const orbit = new OrbitShips(company && accounts, slot, realClock);
  const squad =
    company && place.kind === 'online' && accounts
      ? new SquadLink(dialOnline(place.rooms, MISSION, accounts, slot), realClock, () => handed)
      : null;
  addEventListener('online', () => [link, court, company, squad].forEach((room) => room?.networkBack()));
  const warp = new Warp();
  const own = () => !company?.guest;
  const operations = new Operations(platform, ARMORY, own);
  const crewConsole = new CrewConsole(platform, ARMORY, own);
  const home = new HomeRoute(platform, () => createHomecoming(device, Crew.body, court, stamps), warp);
  let portraitAt = '';
  let actorRequest = 0;
  const shell = new Shell(
    {
      land: () => home.enter(shell),
      menus: (said) => {
        // A sign-in that lapsed, or saves the browser did not give back, are said on the commander screen, whose slots
        // are a guest's or empty then, and under the account form, as the accounts' refusals are.
        const lost = platform.store.unread ? SAVES_UNREAD : (accounts?.said ?? null);
        const menu = said.kind === 'menu' ? said.menu : null;
        if (said.kind === 'menu' && menu?.kind === 'commanders')
          return platform.menus({ ...said, menu: { ...menu, refused: menu.refused ?? lost } });
        platform.menus(
          said.kind === 'menu' && menu?.kind === 'paused' && friends
            ? { ...said, menu: friends.opens(company?.over(menu) ?? menu) }
            : said,
        );
        if (menu?.kind === 'account' && lost) platform.menus({ kind: 'accountRefused', why: lost });
      },
      score: (command) => platform.sound.score(command),
      lock: (want) => platform.lock(want),
      film: (play) => platform.playFilm(play),
      pauseActor: (profile) => {
        // The menu can rotate faster than a bitmap transfer completes.
        const request = ++actorRequest;
        const send = (actor: OffscreenCanvas, soldier = false) =>
          createImageBitmap(actor).then(
            (picture) => {
              if (request !== actorRequest || (shell.route !== 'paused' && shell.route !== 'commanders'))
                picture.close();
              else platform.menus({ kind: 'pauseActor', picture, soldier });
            },
            (error: unknown) => platform.fault(error),
          );
        const officer =
          profile.intro?.commander === false ? silhouette(Crew.body(Crew.commander)) : Crew.body(profile.look);
        void send(officer);
        if (profile.intro && shell.run && inMission(shell.run.step, profile.practice, profile.drill))
          void send(Crew.body(fieldIdentity(profile).look), true);
      },
      portrait: ({ look }, t) => {
        // The crew paints a new portrait 16 times a second at most: one is sent each time it does.
        const drawn = JSON.stringify(look) + Math.floor(t * 16);
        if (drawn === portraitAt) return;
        portraitAt = drawn;
        createImageBitmap(Crew.portrait(look, t, false)).then(
          (picture) => platform.menus({ kind: 'portrait', picture }),
          (error: unknown) => platform.fault(error),
        );
      },
      account: !accounts
        ? null
        : async (alias, password, returning) => {
            try {
              const refused = await (returning ? accounts.signIn(alias, password) : accounts.register(alias, password));
              // Another account's friends, or a guest's first name to be found by.
              if (refused === null) social?.read();
              return refused;
            } catch (error) {
              return accountsFailed(error);
            }
          },
      commanders,
      askAccount: (ask) => desk?.ask(ask),
      rejoin: () => link.rejoin(),
      settled: () => link.settled,
      arms: (skin) => void Arms.prepare(skin).catch((error: unknown) => platform.fault(error)),
    },
    heardPrefs ?? FIRST_PREFS,
    { guns: Arms.guns, options: Crew.options },
  );
  shell.commanders.note = came;
  const desk =
    accounts &&
    new AccountDesk(accounts, {
      menus: (said) => platform.menus(said),
      leave: (to) => platform.leave(to),
      left: (words) => shell.commanders.again(words),
    });
  const crew = accounts && new CrewDesk(accounts, (said) => platform.menus(said));
  const friends =
    social &&
    new FriendsDesk(social, {
      menus: (said) => platform.menus(said),
      canVisit: () => home.canVisit(shell),
      visit: (name) => {
        court?.goTo(name);
        home.visit(shell);
      },
    });
  platform.onShown((hidden) => {
    social?.shown(hidden);
    galaxy.shown(hidden);
    missions.shown(hidden);
    home.shown(hidden);
    if (!home.active) shell.shown(hidden);
    last = null;
  });

  // Court travel uses real time. A slow fixed-step clock must not replay the orbit fade
  // once the transfer has finished, even if the deck has advanced by only a few ticks.
  let courtArrival = false;
  let sparks: Particle[] = [];
  const landed = ({ run, events }: Step, odds: number) => {
    sparks = [];
    Hostiles.beginRun(odds);
    shell.made(run, events);
    shell.handBack(); // The briefing had let the mouse go.
  };
  /** The campaign plays on from the title to where its file was, under a mission its room was lost on. */
  let rejoined = false;
  const missions = new Expedition({
    ...{ platform, shell, guns: Arms.guns, squad, landed, line: lines.mission },
    load: async () => {
      const [rules, pen, shared] = await Promise.all([
        loadMission(),
        renderer(device, () => layers.world, stamps, true),
        squad ? loadCompany() : undefined,
        loadTravel(),
      ]);
      return shared ? [rules, pen, shared] : [rules, pen];
    },
    ...{ file: () => mission.profile(), options: () => optionsOf(shell.prefs) },
    ...{ landing: () => galaxy.landing, spent: () => galaxy.spend(), rejoin: () => link.rejoin() },
    ...{ company: () => company, news: (text) => platform.menus({ kind: 'news', text }) },
    where: () => (home.active ? 'city' : commandDeck(shell.run) ? 'vessel' : null),
    aboard: () => stageOf(mission.state()!.step).screen === 'hub',
    left: () => {
      const back = mission.state()!;
      sparks = [];
      shell.made(back, [{ kind: 'scene', step: back.step, prev: 'transit' }]);
      crew?.ask(slot());
      // Left to switch commander, which is done at the title.
      if (shell.switching) shell.act({ title: true });
    },
  });
  if (bound) await missions.route.prepare();
  /** Steps the run a tick with `held` and what the shell asks of it, as the room will. */
  const tick = (held: MissionInput): void => {
    const before = shell.run;
    const asked: MissionInput = { ...held, ...shell.take() };
    // The campaign waits out a mission, hearing only of the settings.
    const settings = (asked.acts ?? []).filter((act) => typeof act === 'object' && 'options' in act);
    const input = missions.mission ? { acts: rejoined ? [...settings, 'begin' as const] : settings } : asked;
    rejoined = false;
    mission.tick(input);
    for (const act of input.acts ?? []) if (typeof act === 'object' && 'options' in act) handed = act.options;
    link.ticked(input, mission.fingerprint());
    const run = mission.state();
    if (!run) return;
    if (missions.mission) {
      mission.events();
      const next = missions.tick(asked);
      if (next?.odds !== undefined) landed(next, next.odds);
      else if (next) {
        sparks = sparked(sparks, before, next.run, next.events, shell.prefs.damageNumbers !== false);
        shell.stepped(next.run, next.events);
      }
      return;
    }
    if (before?.step !== run.step) courtArrival = home.active && stageOf(run.step).screen === 'hub';
    const events = mission.events();
    sparks = sparked(sparks, before, run, events, shell.prefs.damageNumbers !== false);
    shell.stepped(run, events);
    if (run.step !== before?.step && !run.profile.practice && stageOf(run.step).homeward) home.prepare();
  };

  let started = false;
  link.onStart(({ saved, seed, options }) => {
    // The opening's start, as the title's, is for a commander to be chosen, but for a mission the address asked for.
    const next = started ? shell.next : platform.begun && bound === undefined ? 'choose' : null;
    // Joined as whoever this browser is now.
    social?.read();
    let file: unknown = null;
    try {
      file = JSON.parse(saved ?? 'null');
    } catch {
      // A file that is no JSON is none.
    }
    handed = options;
    missions.renewed();
    const was = mission.state()?.step;
    mission.make(file, handed, seed);
    Hostiles.beginRun(seed);
    const run = mission.state();
    if (!run) return;
    // A room lost and joined again by the same commander leaves the mission as it was.
    const stays = !!missions.mission && next === 'go' && !shell.commanders.next;
    if (stays) rejoined = !!was && stageOf(was).screen !== 'title';
    else {
      sparks = [];
      courtArrival = false;
      missions.stop();
      galaxy.stop();
      home.stop();
      crewConsole.leave();
      shell.made(run, mission.events());
    }
    const now = optionsOf(shell.prefs);
    if (JSON.stringify(now) !== JSON.stringify(handed)) shell.act({ options: now });
    if (stays) return;
    if (next === 'go') shell.goOn();
    else if (next) shell.begin();
    if (started) return;
    started = shell.initialized = true;
    if (bound && missions.route.state === 'ready') missions.goTo(bound, supplied(file, platform.search), handed);
    platform.menus({ kind: 'loading', loading: null });
    warmUp(world, () => shell.run?.step);
  });

  // Online the accounts keep the crew, and the page has it from them; alone the page keeps it.
  const enlist = crewUpdates((owner, slot) => {
    if (crew) crew.ask(slot);
    else platform.menus({ kind: 'enlist', slot, owner });
  });
  const previews = new FoundryPlayer(device, layers.bridge.format, platform.sound);
  const vessel = new ShipPainter(device, layers.bridge.format);
  let steps = new FixedStep();
  let last: number | null = null;
  let painting = false;
  /** How far into a crossing the screen is covered; under 0 for none. */
  let transfer = -1;
  let showing: Showing = { screenHidden: true, bridgeHidden: true };
  let cursor = '';
  let screen = REF_SCREEN;
  // A paused or fallen run, or Sol Court behind a menu, is painted again once its layers are sized anew, which leaves
  // them blank.
  let resized = false;
  let orbitalWrist = 0;
  startFrames(
    {
      resize: () => {
        const size = sizeCanvas(canvas, platform.view, device.limits.maxTextureDimension2D);
        galaxy.fit({ ...platform.view, ...size });
        screen = screenOf({ ...platform.view, ...size });
        resized = layers.fit(screen) || resized;
      },
      step: (now) => {
        const elapsed = last === null ? 0 : Math.max((now - last) / 1000, 0);
        const seconds = Math.min(elapsed, FRAME_MOST_S);
        last = now;
        // Pausing from the wrist or quick tab must clear it behind inventory,
        // even though a paused room ordinarily keeps its last rendered frame.
        const wasRaised = shell.wrist.active || shell.orbitalsOpen || shell.orders.open || orbitalWrist > 0;
        const events = platform.takeInput();
        const said = platform.takeChoices();
        const asked = friends?.take(said) ?? said;
        const choices = crew?.take(asked, commanders.slot) ?? asked;
        const visiting = home.active;
        let navigating = false;
        const crossing = missions.route.state === 'crossing';
        if (visiting) home.step(shell, elapsed, events, choices);
        else if (crossing) shell.hearLock(events);
        else if ([crewConsole, missions.briefing].some((panel) => panel.active && panel.holds(shell, choices))) {
          navigating = true;
          shell.hearLock(events, true);
        } else {
          const filtered = galaxy.active ? events : home.deckInput(shell, screen, elapsed, events, choices);
          if (!home.active) {
            navigating = galaxy.step(shell, screen, now, filtered, choices.length > 0);
            if (navigating) home.leaveDeckInput();
            else {
              const left = operations.step(shell, screen, galaxy.deckEvents, choices.length > 0);
              const past = crewConsole.step(shell, screen, left, choices.length > 0);
              hear(shell, missions.pads.step(shell, screen, past, choices.length > 0), platform.view, now / 1000);
              for (const choice of choices) shell.choose(choice);
            }
          } else galaxy.stop();
        }
        const deck = home.active ? null : commandDeck(shell.run);
        const { planet } = (deck && company?.fly(deck.profile)) ?? deck?.profile ?? { planet: '' };
        if (deck) galaxy.berth = { planet, guest: !!company?.guest };
        // shortcut: the transmat's own sound, until the owner picks one for the warp.
        if (warp.frame(deck ? (company?.aboardOf ?? '') : null, planet, elapsed, shell.prefs.steady))
          platform.sound.score({ kind: 'home', action: 'transmit' });
        Keel.warp(warp.streaks);
        if (friends && shell.run) {
          const free = !shell.route && transfer < 0 && (!!deck || home.canVisit(shell));
          const menu = shell.route === 'paused' ? 'open' : free ? 'can' : 'cannot';
          const { p, profile } = shell.run;
          company?.frame(deck ? { x: p.x, z: p.z, yaw: shell.facing()?.yaw ?? p.yaw } : null, profile, !!shell.route);
          const court = home.court(shell.profile?.alias ?? '');
          friends.frame(menu, court ?? company?.roster(shell.profile, orbit.crews()) ?? null);
          const aboard = free ? company?.arrival() : null;
          if (aboard) platform.menus({ kind: 'news', text: aboard });
        }
        if (platform.prefs && platform.prefs !== heardPrefs) shell.heardPrefs((heardPrefs = platform.prefs));
        missions.frame();
        missions.route.step(seconds);
        const run = shell.run;
        painting = false;
        if (!run) return;
        const away = visiting || home.active || navigating || crossing;
        const held = away ? {} : controls(shell, platform.pad);
        if (!away) {
          const { raised } = shell.wrist;
          shell.wrist.advance(seconds, run, shell.playable(), shell.prefs.steady);
          if (raised && !shell.wrist.raised) shell.handBack(); // A hit lowers it too.
        }
        const plays = !shell.paused && !run.dead;
        // A paused or fallen run plays its ticks too, which the rules stand it still in: the room hears from the page
        // as long as it plays, and never lets a player waiting on a menu go as away.
        if (link.holdBack()) steps.holdBack();
        for (let ticks = steps.advance(seconds); ticks > 0; ticks--) {
          const step = shell.run?.step;
          tick(home.active ? {} : held);
          if (shell.run?.step !== step) {
            steps = new FixedStep();
            break;
          }
        }
        if (!visiting && home.active) home.step(shell, 0, []);
        const current = shell.run;
        if (
          !current ||
          current.step !== run.step ||
          home.active ||
          shell.wrist.active ||
          shell.route ||
          !shell.playable()
        ) {
          orbitalWrist = 0;
        } else if (!shell.quick.pendingCast || current.action === 'throw') {
          orbitalWrist = advanceOrbitalWrist(orbitalWrist, seconds, shell.orbitalsOpen, current, shell.prefs.steady);
        }
        painting =
          !vessel.holds(shell.refit.open) &&
          (visiting || plays || (wasRaised && shell.paused) || (!!shell.run && !shell.paused && !shell.run.dead));
      },
      beforeDraw: () => platform.sound.flush(),
      draw: () => {
        const run = shell.run;
        enlist(run?.profile, commanders.slot);
        previews.draw(
          shell.route === 'foundry' ? platform.foundryFilm : null,
          last ?? 0,
          shell.prefs.steady,
          shell.prefs.shake,
        );
        const { profile: own, saved } = shipProfiles(shell, platform, commanders.slot);
        const flown = own && (company?.fly(own) ?? own);
        const profile = flown && { ...flown, ...(warp.active && { planet: warp.outside }) };
        missions.vessels(orbit, company, flown, warp.active);
        const window = shell.refit.open ? platform.shipWindow : null;
        vessel.draw(window, shell.refit.shown, own?.pledge ?? null, last ?? 0, shell.prefs.steady);
        if (!home.active) {
          galaxy.glass(shell, last ?? 0);
          if (galaxy.draw(layers, stamps, shell, screen, deckForeground, profile ?? undefined, company?.aboard)) {
            if (cursor !== 'default') platform.menus({ kind: 'cursor', cursor: (cursor = 'default') });
            return;
          }
        }
        if (home.showsHome) {
          cursor = 'default';
          home.draw(layers.world, layers.ctx, ARMORY, resized, profile ?? undefined);
          resized = false;
          showing = { screenHidden: false, bridgeHidden: true };
        } else if ((painting || resized) && run && profile) {
          resized = false;
          const shown = paint({
            run: { ...run, p: { ...run.p, ...shell.facing() }, fx: sparks, dead: run.dead ? 1 : 0 } as unknown as Run,
            profile,
            prefs: shell.prefs,
            ctx: layers.ctx,
            g: missions.mission?.pen ?? world,
            field: missions.mission?.field,
            wrist: shell.wrist,
            orbitalsOpen: shell.orbitalsOpen,
            ordersOpen: shell.orders.open,
            orbitalWrist,
            touchMode: shell.touchMode,
            padMode: shell.padMode,
            touches: shell.touches,
            saved,
            frozen: false,
            courtArrival,
            poster,
            video: filmOf(platform.film, poster),
            bridge: layers.bridge,
            aboard: company?.aboard,
            screen,
          });
          if (shown.deckCamera)
            for (const station of [operations, crewConsole]) station.lens(galaxy.lens(shown.deckCamera));
          if (!shell.wrist.active && !shell.orbitalsOpen) {
            const { touchMode: touch, padMode } = shell;
            const cards = deckCards(screen, { touch, padMode }, platform.view);
            if (shown.deckCamera) company?.names(layers.ctx, screen, touch, cards, (eye) => orbit.names(eye));
            orbit.nameOver(layers.ctx, screen, touch, shown.fieldCamera, missions.mission?.field);
          }
          const panel = crewConsole.active || missions.briefing.active;
          if (!panel) home.deckPrompt(layers.ctx, screen, shell, ARMORY, galaxy.shipIcon, profile, missions.called);
          if (!home.active && !panel) {
            galaxy.deckPrompt(layers.ctx, screen, shell);
            operations.deckPrompt(layers.ctx, screen, shell, galaxy.shipIcon);
            for (const station of [crewConsole, missions.pads]) station.deckPrompt(layers.ctx, screen, shell);
          }
          showing = shown;
          if (shown.cursor !== cursor) platform.menus({ kind: 'cursor', cursor: (cursor = shown.cursor) });
          if (shown.portrait) shell.portrait();
        }
        transfer =
          missions.route.age >= 0
            ? missions.route.age
            : home.active || !run
              ? home.transferAge
              : missionTransfer(stageOf(run.step).screen, run.age, courtArrival);
        layers.draw(showing, stamps, transfer, shell.prefs.steady);
      },
    },
    device.queue,
    new FrameGuard((error) => platform.fault(error)),
    meter,
    requestAnimationFrame,
    () => (shell.prefs.saver ? SAVER_FPS : null),
  );
}
