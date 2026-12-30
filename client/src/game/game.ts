import { AccountDesk, accountsFailed } from './accountDesk.ts';
import { CrewConsole } from './crewConsole.ts';
import { badgeBusy } from './courtRoster.ts';
import { CrewDesk } from './crewDesk.ts';
import { ChatDesk, chatPlace } from './chatDesk.ts';
import { FriendsDesk } from './friendsDesk.ts';
import { ARMORY } from '../mission/arms/sheets.ts';
// The game worker boots the room, advances its 60 Hz clock and draws each playable frame.
import { realClock } from '../../../shared/rooms/clock.ts';
import { COURT, MISSION, RUN, VESSEL } from '../../../shared/rooms/roomNames.ts';
import { UiMotion } from '../platform/uiMotion.ts';
import { sizeCanvas } from '../platform/canvasSize.ts';
import { FrameGuard } from '../gpu/frameGuard.ts';
import { GpuTimer } from '../gpu/gpuTimer.ts';
import { missionTransfer } from '../gpu/passage.ts';
import { stageOf } from '../platform/introStage.ts';
import { watchDevice } from '../gpu/start.ts';
import { Keel } from '../mission/keel/keel.ts';
import { worldAtlas } from '../gpu/conquestAtlas.ts';
import { renderer } from '../mission/render/renderer.ts';
import type { Particle } from '../mission/run.ts';
import { followBlood, loadAftermath } from '../mission/hostiles/aftermath.ts';
import { Arms, Crew, Hostiles } from '../mission/scene/elsewhere.ts';
import { loadTravel } from '../mission/crew/combat.ts';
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
import { WarLink } from '../net/warLink.ts';
import { SAVES_REFUSED, SAVES_UNREAD } from '../platform/accountMessages.ts';
import type { Platform } from '../platform/platform.ts';
import { loadCompany } from '../rules/company.ts';
import type { MissionInput } from '../rules/input.ts';
import { loadMission } from '../rules/mission.ts';
import { bootParts, fileIn, filmOf, FIRST_PREFS, optionsOf } from './bootParts.ts';
import { campaignTick, leaveChart, leftMission, settingsIn, startsAs } from './campaign.ts';
import { theaterOf } from './conquestWar.ts';
import { controls, hear } from './controls.ts';
import { DeckLife } from './deckLife.ts';
import { DeckCompany } from './deckCompany.ts';
import { askedMission, type Step, supplied, touchDrill } from './deployment.ts';
import { Expedition } from './expedition.ts';
import { FixedStep } from './fixedStep.ts';
import { SAVER_FPS, startFrames } from './frames.ts';
import { createHomecoming } from './homecoming.ts';
import { GalaxyRoute } from './galaxyRoute.ts';
import { belowTracker, trackWatch, trackerBounds } from './watchTracker.ts';
import { FirstWatch } from './firstWatch.ts';
import { HomeRoute } from './homeRoute.ts';
import { CourtReports } from './courtReports.ts';
import { menuPictures } from './menuPictures.ts';
import { Operations } from './operations.ts';
import { OrbitShips } from './orbitShips.ts';
import { Layers, type Showing } from './layers.ts';
import { PerfMeter } from './perfMeter.ts';
import { orbitalRaise } from './quickCall.ts';
import { Settlement } from './settlement.ts';
import { roomLines } from './roomLines.ts';
import { looksBehind } from './seatControls.ts';
import { Shell } from './shell.ts';
import { crewUpdates } from './foundry.ts';
import { FoundryPlayer } from './foundryPlayer.ts';
import { ShipPainter } from './shipPainter.ts';
import { shipProfiles } from './shipProfiles.ts';
import { sparked } from './sparks.ts';
import { commandDeck } from './vesselAccess.ts';
import { deckCards } from './vesselHud.ts';
import { holderOf, WalkingKeys } from './walkingKeys.ts';
import { warmUp } from './warmUp.ts';
import { Warp } from './warp.ts';
export { preload } from './bootParts.ts';

/** The longest frame the reference steps whole, seconds: a longer one is let go. */
const FRAME_MOST_S = 0.14;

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
  const blood = platform.prefs?.blood !== false;
  const booted = Promise.all([
    renderer(device, () => layers.world, stamps),
    bootParts(),
    Keel.prepare(device, layers.bridge.format, stamps),
    loadAftermath(blood),
  ]);
  const [world, [mission, poster]] = await booted.catch((error: unknown) => {
    const why = error instanceof Error ? error.message : String(error);
    platform.menus({ kind: 'loading', loading: { kind: 'failed', why } });
    throw error;
  });
  followBlood(blood, 'Dorset');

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
      : dialAlone(startRoom, platform.store, slot, platform.localWardrobe.bind(platform));
  const lines = roomLines(platform.say.bind(platform));
  const said = { line: lines.campaign, outdated: platform.outdated.bind(platform) };
  let heardPrefs = platform.prefs;
  // The settings the run has, in the page as in the room: those its join carried, then each an act sets.
  let handed = optionsOf(heardPrefs ?? FIRST_PREFS);
  const link = openMissionLink(dial, handed, said, realClock);

  const deckMotion = new UiMotion();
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
  const chat = accounts && social && new ChatDesk(accounts, social, (said) => platform.menus(said));
  const company =
    place.kind === 'online' && accounts && social
      ? new DeckCompany(dialOnline(place.rooms, VESSEL, accounts, slot), realClock, social)
      : null;
  const life = new DeckLife(platform.sound, company);
  const inMenu = () => badgeBusy(shell, crewConsole.active);
  const orbit = new OrbitShips(company && accounts, slot, realClock, inMenu);
  const war = place.kind === 'online' && accounts ? new WarLink(accounts, realClock, Date.now, slot) : null;
  const squad =
    company && place.kind === 'online' && accounts
      ? new SquadLink(dialOnline(place.rooms, MISSION, accounts, slot), realClock, () => handed, lines.disagreed)
      : null;
  const warp = new Warp();
  const operations = new Operations(platform, ARMORY);
  const crewConsole = new CrewConsole(platform, ARMORY);
  const watch = new FirstWatch(platform, slot);
  const reports = new CourtReports(war, () => [slot(), accounts?.revision, mission.profile()?.intro?.seed]);
  const city = () => createHomecoming(device, Crew.body, court, stamps);
  const home = new HomeRoute(platform, city, warp, watch, war, reports);
  const shell: Shell = new Shell(
    {
      watch,
      land: () => home.enter(shell),
      menus: (said) => {
        // A sign-in that lapsed, or saves the browser did not give back, are said on the commander screen, whose slots
        // are a guest's or empty then, and under the account form, as the accounts' refusals are.
        const lost = platform.store.unread ? SAVES_UNREAD : (accounts?.said ?? null);
        const menu = said.kind === 'menu' ? said.menu : null;
        if (!bound && menu?.kind === 'outcome') reports.remember(shell.run?.sent?.at, menu);
        if (said.kind === 'menu' && menu?.kind === 'commanders')
          return platform.menus({ ...said, menu: { ...menu, refused: menu.refused ?? lost } });
        platform.menus(
          said.kind === 'menu' && menu?.kind === 'paused' && friends
            ? { ...said, menu: friends.opens(company?.over(menu) ?? menu) }
            : said,
        );
        // Alone, the form promises that the browser keeps the campaign, so it says where the browser will not.
        const why = lost ?? (!accounts && platform.store.keepsNothing ? SAVES_REFUSED : null);
        if (menu?.kind === 'account' && why) platform.menus({ kind: 'accountRefused', why });
      },
      score: (command) => platform.sound.score(command),
      lock: (want) => platform.lock(want),
      film: (play) => platform.playFilm(play),
      ...menuPictures(platform, () => shell),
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
  const crew = accounts && new CrewDesk(accounts, (said) => platform.menus(said), shell.commanders);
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
  const walking = new WalkingKeys(shell);
  platform.onShown((hidden) => {
    walking.frame([], 'none');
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
  const settlement =
    accounts &&
    new Settlement(
      () => {
        const file = mission.profile();
        return JSON.stringify([accounts.revision, slot(), file?.alias, file?.intro?.seed]);
      },
      (seat, receipt) => accounts.paid(seat, receipt),
      () => {
        crew?.ask(slot());
        link.rejoin();
      },
    );
  const missions = new Expedition({
    ...{ platform, shell, guns: Arms.guns, squad, war, landed, line: lines.mission },
    load: async () => {
      const [rules, pen, shared] = await Promise.all([
        loadMission(),
        renderer(device, () => layers.world, stamps, true, worldAtlas(device)),
        squad ? loadCompany() : undefined,
        loadTravel(),
      ]);
      return shared ? [rules, pen, shared] : [rules, pen];
    },
    ...{ file: () => mission.profile(), options: () => optionsOf(shell.prefs) },
    ...{ chart: galaxy, rejoin: () => link.rejoin() },
    settled: () => crew?.ask(slot()),
    pending: (receipt) => settlement?.watch(slot(), receipt),
    ...{ company: () => company, news: (text) => platform.menus({ kind: 'news', text }) },
    where: () => (home.active ? 'city' : commandDeck(shell.run) ? 'vessel' : null),
    aboard: () => stageOf(mission.state()!.step).screen === 'hub',
    left: () => {
      sparks = [];
      rejoined = leftMission(shell, mission.state()!, rejoined);
      crew?.ask(slot());
    },
  });
  galaxy.plans = (from, site) => missions.briefing.open(from, site);
  if (bound) await missions.route.prepare();
  /** Steps the run a tick with `held` and what the shell asks of it: whether it has yet to catch up with a mission. */
  const tick = (held: MissionInput): boolean => {
    const before = shell.run;
    const asked: MissionInput = { ...held, ...shell.take() };
    for (const act of asked.acts ?? []) handed = settingsIn(act) ?? handed;
    const { run, events } = campaignTick({ mission, link }, asked, !!missions.mission, rejoined);
    rejoined = false;
    if (missions.mission) {
      const next = missions.tick(asked);
      if (next?.odds !== undefined) landed(next, next.odds);
      else if (next) {
        sparks = sparked(sparks, before, next.run, next.events, shell.prefs.damageNumbers !== false);
        shell.stepped(next.run, next.events, next.behind);
      }
      return !!next?.behind;
    }
    if (!run) return false;
    if (before?.step !== run.step) courtArrival = home.active && stageOf(run.step).screen === 'hub';
    sparks = sparked(sparks, before, run, events, shell.prefs.damageNumbers !== false);
    if (before?.step !== run.step && stageOf(run.step).screen === 'debrief') watch.follow(run.profile, true);
    shell.stepped(run, events);
    if (run.step !== before?.step && !run.profile.practice && stageOf(run.step).homeward) home.prepare(run.step);
    return false;
  };

  let started = false;
  link.onStart(({ saved, seed, options }) => {
    // Joined as whoever this browser is now.
    if (accounts) shell.commanders.session(accounts.revision, true);
    social?.read();
    const file = fileIn(saved);
    handed = options;
    missions.renewed();
    const was = mission.state()?.step;
    mission.make(file, handed, seed);
    Hostiles.beginRun(seed);
    const run = mission.state();
    if (!run) return;
    const { next, stays, owed } = startsAs({
      ...{ started, next: shell.next, begun: platform.begun, bound: !!bound },
      ...{ inMission: !!missions.mission, switching: !!shell.commanders.next, was, owed: rejoined },
    });
    rejoined = owed;
    if (!stays) {
      sparks = [];
      courtArrival = false;
      missions.stop();
      leaveChart(galaxy, missions.briefing, shell.commanders);
      if (shell.commanders.next) home.commander.reset();
      home.stop();
      deckMotion.clear();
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
    if (bound && missions.route.state === 'ready') {
      if (touchDrill(platform.search)) shell.touchMode = true;
      missions.goTo(bound, supplied(file, platform.search), handed);
    }
    platform.menus({ kind: 'loading', loading: null });
    warmUp(world, () => ({
      step: shell.run?.step ?? '',
      cleared: shell.commanders.cleared,
      panels: shell.run?.cover ?? [],
    }));
  });

  // Online the accounts keep the crew, and the page has it from them; alone the page keeps it.
  const enlist = crewUpdates((owner, slot) => {
    if (crew) crew.ask(slot);
    else platform.menus({ kind: 'enlist', slot, owner });
  });
  addEventListener('online', () => {
    settlement?.networkBack();
    war?.stale();
    // A failed first read left the crew unknown. Let the next frame ask again for the current slot.
    if (crew) enlist(undefined, slot());
    [link, court, company, squad].forEach((room) => room?.networkBack());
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
  // A paused or fallen run, or Sol Court behind a menu, is painted again once its layers are sized or cleared anew,
  // which leaves them blank.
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
      recover: () => {
        layers.recover();
        resized = true;
      },
      step: (now) => {
        const elapsed = last === null ? 0 : Math.max((now - last) / 1000, 0);
        const seconds = Math.min(elapsed, FRAME_MOST_S);
        last = now;
        // Pausing from the wrist or quick tab must clear it behind inventory,
        // even though a paused room ordinarily keeps its last rendered frame.
        const wasRaised = shell.wrist.active || shell.orbitalsOpen || shell.orders.open || orbitalWrist > 0;
        const events = platform.takeInput();
        if (accounts && started) shell.commanders.session(accounts.revision, false);
        const requests = platform.takeChoices();
        const said = chat?.take(requests) ?? requests;
        const asked = friends?.take(said) ?? said;
        const choices = crew?.take(asked, commanders.slot, shell.commanders.crewSlot !== null) ?? asked;
        if (court) court.glyph = shell.commanders.glyph;
        if (company) company.glyph = shell.commanders.glyph;
        const visiting = home.active;
        const docked = commandDeck(shell.run)?.profile;
        const planet = docked ? (company?.fly(docked) ?? docked).planet : '';
        if (docked) galaxy.station(planet, !!company?.guest, social?.ties);
        let navigating = false;
        const crossing = missions.route.state === 'crossing';
        if (visiting) home.step(shell, elapsed, events, choices);
        else if (crossing) shell.hearLock(events);
        else if ([crewConsole, missions.briefing].some((panel) => panel.active && panel.holds(shell, choices))) {
          navigating = true;
          shell.hearLock(events, true);
        } else {
          galaxy.underway = warp.active;
          const filtered = home.deckInput(shell, screen, elapsed, events, choices, galaxy.active || transfer >= 0);
          if (!home.active) {
            navigating = galaxy.step(shell, screen, now, filtered, choices.length > 0);
            if (!navigating) {
              const left = operations.step(shell, screen, galaxy.deckEvents, choices.length > 0);
              const past = crewConsole.step(shell, screen, left, choices.length > 0);
              hear(shell, missions.pads.step(shell, screen, past, choices.length > 0), platform.view, now / 1000);
              for (const choice of choices) shell.choose(choice);
            }
          } else galaxy.stop();
        }
        if (crossing || navigating) home.leaveDeckInput();
        const deck = home.active ? null : commandDeck(shell.run);
        const hour = deck ? war?.hour : undefined;
        const votes = shell.commanders.username !== null || shell.commanders.discord;
        const theater = deck ? theaterOf(war, deck.profile.pledge, votes) : null;
        if (deck) galaxy.tell(theater, missions.call);
        // shortcut: the transmat's own sound, until the owner picks one for the warp.
        const vesselId = deck ? (company?.aboardOf ?? '') : null;
        if (warp.frame(vesselId, planet, elapsed, shell.prefs.steady))
          platform.sound.score({ kind: 'home', action: 'transmit' });
        if (deck)
          watch.aboard(shell, galaxy, warp.berth, crewConsole.active, missions.called, missions.briefing.active);
        Keel.warp(warp.streaks, warp.window(theater), warp.skyTime(hour));
        if (friends && shell.run) {
          const free = !shell.route && transfer < 0 && (!!deck || home.canVisit(shell));
          const menu = shell.route === 'paused' ? 'open' : free ? 'can' : 'cannot';
          const { p, profile } = shell.run;
          const onDeck = deck ? home.commander.onDeck(p, shell.facing()?.yaw) : null;
          company?.frame(onDeck, profile, !!shell.route, inMenu());
          const court = home.court(shell.profile?.alias ?? '');
          friends.frame(menu, court ?? company?.roster(shell.profile, orbit.crews()) ?? null);
          const aboard = free ? company?.arrival() : null;
          if (aboard) platform.menus({ kind: 'news', text: aboard });
        }
        if (chat) {
          const covered = navigating || crossing || transfer >= 0;
          const here = chatPlace(shell, covered, home.canChat, !!deck && !warp.active, !!missions.mission);
          const guided = here === 'court' ? watch.active : here === 'orbit' && watch.onDeck;
          chat.frame(here, here === 'orbit' ? planet : '', guided ? belowTracker(platform.view) : 0);
        }
        if (platform.prefs && platform.prefs !== heardPrefs) shell.heardPrefs((heardPrefs = platform.prefs));
        if (home.showsHome) war?.frame(true);
        missions.frame(!!deck, seconds, choices, navigating);
        missions.route.step(seconds);
        lines.frame(seconds, !!missions.mission && !squad?.outOfStep);
        settlement?.frame(
          now,
          !!deck && !crossing && !navigating && !shell.route && !shell.commanders.next && link.settled,
        );
        const run = shell.run;
        painting = false;
        if (!run) return;
        const away = visiting || home.active || navigating || crossing;
        walking.frame(events, holderOf(shell, visiting || home.active || crossing, navigating));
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
        steps.play(seconds, () => {
          const step = shell.run?.step;
          // Each takes seconds of a mission being caught up with, so a frame plays one, and still draws.
          if (tick(home.active ? {} : held)) return true;
          if (shell.run?.step === step) return false;
          steps = new FixedStep();
          return true;
        });
        if (!visiting && home.active) home.step(shell, 0, []);
        orbitalWrist = home.active ? 0 : orbitalRaise(shell, run.step, orbitalWrist, seconds);
        painting =
          !vessel.holds(shell.refit.open) &&
          (visiting || plays || (wasRaised && shell.paused) || (!!shell.run && !shell.paused && !shell.run.dead));
      },
      beforeDraw: () => platform.sound.flush(),
      draw: () => {
        const run = shell.run;
        const joined = shell.commanders.crewSlot !== null;
        enlist(joined ? run?.profile : undefined, commanders.slot);
        previews.draw(
          shell.route === 'foundry' ? platform.foundryFilm : null,
          last ?? 0,
          shell.prefs.steady,
          shell.prefs.shake,
        );
        const { profile: own, saved } = shipProfiles(shell, platform, commanders.slot);
        const flown = own && (company?.fly(own) ?? own);
        const profile = flown ? { ...flown, ...(warp.active && { planet: warp.outside }) } : undefined;
        missions.vessels(orbit, company, flown, warp.active);
        galaxy.contacts(realClock.now(), company?.gathered ? squad : null, orbit.chartShips, shell.prefs.steady);
        const busy = inMenu() || galaxy.active || missions.briefing.active || missions.route.state === 'crossing';
        const shownShip = home.active || !joined ? undefined : profile;
        const quiet = busy || warp.active || transfer >= 0 || shell.wrist.active || shell.orbitalsOpen;
        const aboard = life.follow(shell, platform, commanders.slot, shownShip, quiet, last ?? 0);
        const shot = home.commander.bridge(shell, life.gaps, aboard);
        const window = shell.refit.open ? platform.shipWindow : null;
        vessel.draw(window, shell.refit.shown, own ?? {}, last ?? 0, shell.prefs.steady);
        if (resized || home.showsHome || !run || stageOf(run.step).screen !== 'hub') deckMotion.clear();
        deckMotion.begin((last ?? 0) / 1000, shell.prefs.steady);
        if (!home.active) {
          galaxy.glass(shell, last ?? 0);
          const chart = galaxy.draw(layers, stamps, shell, screen, deckForeground, profile, shot.aboard, deckMotion);
          if (chart) {
            deckMotion.end();
            if (cursor !== 'default') platform.menus({ kind: 'cursor', cursor: (cursor = 'default') });
            return;
          }
        }
        if (home.showsHome) {
          cursor = 'default';
          home.draw(layers.world, layers.ctx, ARMORY, resized, profile);
          resized = false;
          showing = { screenHidden: false, bridgeHidden: true };
        } else if ((painting || resized) && run && profile) {
          resized = false;
          const player = { ...run.p, ...shell.facing() };
          const shown = paint({
            run: { ...run, p: player, fx: sparks, paused: shell.paused, dead: run.dead ? 1 : 0 },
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
            rearView: looksBehind(shell),
            vehicleThirdPerson: shell.vehicleThirdPerson,
            touches: shell.touches,
            saved,
            frozen: false,
            courtArrival,
            poster,
            video: filmOf(platform.film, poster),
            bridge: layers.bridge,
            ...shot,
            screen,
          });
          if (shown.deckCamera)
            for (const station of [operations, crewConsole]) station.lens(galaxy.lens(shown.deckCamera));
          if (!shell.wrist.active && !shell.orbitalsOpen) {
            const { touchMode: touch, padMode } = shell;
            const cards = deckCards(screen, { touch, padMode }, platform.view);
            if (watch.onDeck && shown.deckCamera) cards.push(trackerBounds(platform.view, screen.width));
            if (shown.deckCamera) {
              const { steady } = shell.prefs;
              const { ctx } = layers;
              company?.names(ctx, screen, touch, cards, (eye) => orbit.names(eye), steady, life.gaps);
              life.caption(ctx, screen, shown.deckCamera, shell.prefs.largeCaptions);
            }
            orbit.nameOver(layers.ctx, screen, touch, shown.fieldCamera, missions.mission?.field, shell.prefs.steady);
          }
          const panel = crewConsole.active || missions.briefing.active;
          if (!panel)
            home.deckPrompt(layers.ctx, screen, shell, ARMORY, galaxy.shipIcon, profile, missions.called, deckMotion);
          if (!home.active && !panel) {
            if (shown.deckCamera && !shell.paused && !shell.route && !shell.wrist.active)
              trackWatch(watch, deckMotion, layers.ctx, platform.view, screen.width, shell.touchMode, shell.padMode);
            galaxy.deckPrompt(layers.ctx, screen, shell, deckMotion);
            operations.deckPrompt(layers.ctx, screen, shell, galaxy.shipIcon, deckMotion);
            for (const station of [crewConsole, missions.pads])
              station.deckPrompt(layers.ctx, screen, shell, deckMotion);
          }
          deckMotion.end();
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
