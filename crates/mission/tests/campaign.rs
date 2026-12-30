//! play.cjs at 60 Hz: its pilot flies the campaign from the title to the debrief through the player's controls alone,
//! with its checks along the way; then its retry and its files' tests.

mod common;

use common::{FIRE, IDLE, Log, PLAIN, Rig, SEED, file};
use mission::agreement::{OPTIONS, Pilot};
use mission::json::parse;
use mission::parts::{Action, HitKind, Ordnance};
use mission::profile::normalize;
use mission::tables::{FACTION_KEYS, Gun, Kind, Step};
use mission::{Act, Held, Run};
use std::collections::BTreeSet;

/// play.cjs's `beats`: every scene, in order.
const BEATS: [&str; 33] = [
    "crossing",
    "account",
    "survey",
    "descent",
    "wake",
    "eyes",
    "radio",
    "search",
    "breach",
    "survivors",
    "throw",
    "inbound",
    "heavy",
    "vault",
    "awaken",
    "boss",
    "exit",
    "emerge",
    "pad",
    "siege",
    "strafe",
    "repair",
    "depart",
    "chase",
    "tank",
    "axis",
    "boarding",
    "create",
    "history",
    "commission",
    "foundries",
    "pledge",
    "meeting",
];
/// play.cjs's `saves`: each checkpoint saved, in the order first saved.
const SAVES: [&str; 16] = [
    "survey",
    "search",
    "breach",
    "survivors",
    "vault",
    "exit",
    "pad",
    "repair",
    "chase",
    "tank",
    "axis",
    "boarding",
    "create",
    "history",
    "foundries",
    "orbit",
];

/// The rounds in the gun in hand.
fn rounds(run: &Run) -> Option<u32> {
    run.gun.and_then(|gun| run.rounds(gun))
}

/// What play.cjs's loop learns as it flies.
#[derive(Debug, Default)]
struct Seen {
    opened_rack: bool,
    armed: bool,
    beacon: bool,
    ads: bool,
    demolished: bool,
    mantled: bool,
    climbed: bool,
    peak_wave: u32,
    fletcher_kills: u32,
    damage_stage: u32,
    boss_read: bool,
    overkill: bool,
}

/// One iteration's checks, before and after it, as play.cjs makes them around its tick.
fn check(seen: &mut Seen, pilot: &Pilot, before: &Run) {
    let (run, step) = (&pilot.run, before.step);
    let first = pilot.first.unwrap_or(Gun::Gatling);
    match step {
        Step::Search if run.gun.is_some() => {
            assert!(seen.opened_rack);
            assert_eq!(run.step, Step::Breach);
            assert_eq!(run.gun, Some(first));
            assert_eq!(run.profile.starter, run.gun);
            assert_eq!(run.profile.intro.as_ref().and_then(|intro| intro.rack), Some(2));
            assert!(run.profile.armory.is_some());
            assert_eq!(run.rounds(first), Some(24));
            assert_eq!(run.ordnance, Ordnance::Locked);
            retry_after_picking_a_rifle(run);
            seen.armed = true;
        }
        Step::Search => {
            assert!(run.gun.is_none() && run.ordnance == Ordnance::Locked);
            assert!(run.profile.starter.is_none() && run.profile.armory.is_none());
            if before.rack_at.is_none() && run.rack_at.is_some() {
                assert!(before.live_frag() && !run.live_frag());
                assert!(run.profile.rescue_done && run.scout_at.is_none());
                assert_eq!(run.kills, 5, "two in the ward and three at the aperture");
                seen.opened_rack = true;
            }
            if !seen.opened_rack {
                assert!(run.scout_at.is_none() && run.player.z > 300.);
            }
        }
        Step::Throw if before.ordnance == Ordnance::Locked => {
            assert_eq!(run.step, Step::Throw);
            assert!(run.thrown.is_none());
            assert_eq!(run.ordnance, Ordnance::Ready);
        }
        Step::Throw if run.step == Step::Inbound => {
            assert_eq!(before.ordnance, Ordnance::Ready);
            assert_eq!(before.gun, Some(first));
            assert_eq!(before.rounds(Gun::Gatling), None);
            assert_eq!(run.ordnance, Ordnance::Inbound);
        }
        Step::Inbound if before.age < 0.66 => assert!(before.thrown.is_none()),
        Step::Inbound => seen.beacon = before.thrown.is_some(),
        Step::Heavy if run.step == Step::Vault => {
            assert!(seen.beacon);
            assert_eq!((run.gun, run.ordnance), (Some(Gun::Gatling), Ordnance::Spent));
        }
        Step::Breach | Step::Survivors | Step::Siege => seen.peak_wave = seen.peak_wave.max(before.wave),
        Step::Strafe => seen.fletcher_kills += run.kills - before.kills,
        Step::Repair if run.step == Step::Chase => assert!(run.host.is_empty() && run.pursuit.is_some()),
        _ => {}
    }
    if matches!(step, Step::Breach | Step::Survivors) {
        if run.step == Step::Throw {
            assert_eq!(run.ordnance, Ordnance::Locked);
        }
        assert_eq!(run.gun, Some(first));
        assert_eq!(run.rounds(Gun::Gatling), None);
        seen.demolished |= run.breach_at.is_some() && before.frag.is_some();
        seen.mantled |= run.player.motion.kind == mission::traversal::Travel::Mantle;
        seen.climbed |= run.player.motion.kind == mission::traversal::Travel::Climb;
    }
    seen.ads |= run.aim > 0.9 && run.action == Action::Fire && rounds(run) < rounds(before);
    if step == Step::Boss
        && let Some((part, shield)) = pilot.aimed
        && rounds(run) != rounds(before)
    {
        let boss = |run: &Run| run.host.iter().find(|foe| foe.kind == Kind::Bulwark).expect("the Bulwark").clone();
        let (was, now) = (boss(before), boss(run));
        if shield {
            assert_eq!((now.hp, now.parts), (was.hp, was.parts), "the closed chest took damage");
            assert_eq!(run.hit_kind, HitKind::Guard);
        } else {
            assert!(now.hp < was.hp, "a hit on an open organ was refused");
            if part == 2 {
                assert_eq!(now.mask & 3, 3);
                seen.boss_read = true;
            }
            seen.damage_stage |= now.mask;
            if now.hp == 0.0 {
                assert_eq!(now.parts, [0.0; 3]);
                seen.overkill = true;
            }
        }
    }
    let me = run.player;
    assert!(!run.dead, "defeat during {step:?}");
    assert!([me.x, me.y, me.z, me.hp, me.yaw, me.pitch].iter().all(|number| number.is_finite()));
}

#[test]
fn the_pilot_flies_the_campaign_to_the_debrief_as_play_cjs_does() {
    let mut pilot = Pilot::new();
    let mut log = Log::default();
    let mut seen = Seen::default();
    loop {
        let before = pilot.run.clone();
        let done = (pilot.training_reload, pilot.heavy_switch, pilot.swapped_back);
        if !pilot.fly() {
            break;
        }
        log.take(&mut pilot.run);
        let first = pilot.first;
        if !done.0 && pilot.training_reload {
            assert_eq!(pilot.run.action, Action::Reload);
            assert_eq!(rounds(&pilot.run), Some(23), "one round fired from the wall rifle");
        }
        if !done.1 && pilot.heavy_switch {
            assert_eq!(pilot.run.gun, first);
        }
        if !done.2 && pilot.swapped_back {
            assert_eq!(pilot.run.gun, Some(Gun::Gatling));
        }
        if before.step == Step::Pledge {
            assert_eq!(pilot.run.step, Step::Meeting);
            assert!(pilot.run.profile.starter.is_some_and(|starter| FACTION_KEYS.contains(&starter)));
            assert_eq!(pilot.run.profile.starter, first, "commander history cannot replace the recruit's rifle");
            assert_eq!(pilot.run.profile.armory, before.profile.armory);
            assert_eq!(pilot.run.profile.path, mission::agreement::PATH);
        }
        check(&mut seen, &pilot, &before);
        if log.finished > 0 {
            break;
        }
    }
    let run = &pilot.run;
    assert!(pilot.practice.is_none(), "campaign timed out before the debrief");
    assert_eq!(log.finished, 1, "timed out at {:?}", run.step);
    assert_eq!(log.count("rupture"), 3, "the last membrane, the intake weld and the turbine seal");
    assert_eq!(log.count("flickerDeath"), 3, "the specimen gallery's and one at each of the archive's recorders");
    assert_eq!(log.defeats, 0);
    assert_eq!(log.scenes.iter().map(|step| step.name()).collect::<Vec<_>>(), BEATS);
    let mut checkpoints: Vec<String> = Vec::new();
    for saved in &log.saves {
        let save = parse(saved).and_then(|file| file.get("save").and_then(|save| save.text().map(str::to_owned)));
        let save = save.expect("a checkpoint");
        if !checkpoints.contains(&save) {
            checkpoints.push(save);
        }
    }
    assert_eq!(checkpoints, SAVES);
    let counts = ["throw", "weak", "strafe", "transmat"].map(|name| log.count(name));
    // Boost and Gatling each need a committed beacon. The ring that takes the player sounds in the Axis's film.
    assert_eq!(counts, [2, 3, 1, 0]);
    assert_eq!(seen.peak_wave, 3);
    assert!(seen.fletcher_kills >= 23, "Fletcher must clear the final wave");
    let soldier = run.profile.intro.as_ref().expect("the returning Starfarer");
    assert_eq!(soldier.kills + seen.fletcher_kills, run.kills, "only the pilot's kills go on the service record");
    assert!(run.kills >= 196, "the relay horde, the nests and the Bulwark must fall: {}", run.kills);
    assert!(seen.armed && pilot.training_reload && pilot.heavy_switch && pilot.swapped_back);
    assert!(seen.ads && seen.demolished && seen.mantled && seen.climbed, "{seen:?}");
    assert!(!run.profile.boost_pack, "the relay pack stays with the intro soldier");
    assert!(log.saves.iter().any(|save| save.contains(r#""boostPack":true"#)));
    assert!(!log.last_save().boost_pack);
    assert!(seen.boss_read && seen.overkill);
    assert_eq!((seen.damage_stage, pilot.guarded), (7, 2));
    for saved in &log.saves {
        a_save_resumes_where_it_was_made(saved);
    }
}

/// A save is its own normalized file, and the crossing of a run made with it resumes at its checkpoint.
fn a_save_resumes_where_it_was_made(saved: &str) {
    assert!(!saved.contains("password"));
    let canon = normalize(&parse(saved).expect("JSON")).expect("a file");
    assert_eq!(canon.json(), saved);
    assert_eq!(canon.pledge, (canon.save == Step::Orbit).then_some(Gun::Jovian));
    let mut restored = Rig { run: Run::new(canon.clone(), Some(canon.clone()), OPTIONS, SEED), log: Log::default() };
    restored.enter(Step::Crossing);
    for _ in 0..240 {
        if restored.run.step != Step::Crossing {
            break;
        }
        restored.tick(IDLE);
    }
    assert_eq!(restored.run.step, canon.save);
    assert_eq!((&restored.run.profile.alias, restored.run.profile.look), (&canon.alias, canon.look));
    assert_eq!(restored.run.profile.intro, canon.intro);
    assert_eq!(restored.run.profile.pledge, canon.pledge);
    assert_eq!(restored.run.profile.armory, canon.armory);
    if matches!(canon.save, Step::Boarding | Step::Create | Step::History | Step::Foundries | Step::Orbit) {
        assert!(restored.run.gun.is_none() && restored.run.ammo.is_empty(), "armed on {:?}", canon.save);
    }
    if canon.save == Step::Orbit {
        assert!(canon.cleared && canon.planet == "Raum");
    }
}

/// Let the first wave finish a copy of this exact run. Retry must reissue the selected frame
/// with a fresh magazine, the same recruit and the rescue already resolved.
fn retry_after_picking_a_rifle(run: &Run) {
    let mut rig = Rig { run: run.clone(), log: Log::default() };
    rig.until(40., IDLE, |state| state.dead);
    assert_eq!(rig.log.defeats, 1);
    rig.act(&Act::Retry { flip_damage: false });
    assert_eq!(rig.run.step, Step::Breach);
    assert!(rig.run.profile.rescue_done && rig.run.playable());
    assert_eq!(rig.run.profile.intro, run.profile.intro);
    assert_eq!(rig.run.profile.armory, run.profile.armory);
    assert_eq!(rig.run.gun, run.gun);
    assert_eq!(rounds(&rig.run), rounds(run));
    assert_eq!(rig.run.player.hp, 100.);
}

#[test]
fn a_defeat_stops_the_clock_and_a_retry_restores_the_checkpoint() {
    let mut start = file("TestVoyager", Some(Gun::Dorset));
    start.save = Step::Breach;
    let profile = start.normalized().expect("a file");
    let mut rig = Rig::new(profile.clone(), PLAIN);
    rig.start(profile.save);
    assert_eq!(rig.run.step, Step::Breach);
    rig.until(40.0, IDLE, |run| run.dead);
    assert_eq!(rig.log.defeats, 1);
    let t = rig.run.t;
    rig.ticks(60, Held { z: 1.0, ..FIRE });
    assert_eq!(rig.run.t, t);
    rig.act(&Act::Retry { flip_damage: false });
    assert_eq!(rig.run.player.hp, 100.0);
    assert_eq!(rig.run.gun, Some(Gun::Dorset));
    assert_eq!(rig.run.rounds(Gun::Gatling), None);
    assert_eq!(rig.run.host.len(), 9);
    assert!(!rig.run.dead);
}

#[test]
fn a_legacy_history_without_a_starter_rolls_one_of_the_four() {
    // play.cjs's trials share one `Math.random`: each run here takes up the generator where the last left it.
    let mut random = Run::new(file("TestVoyager", None), None, PLAIN, SEED).random;
    for path in [0, 5] {
        let mut starters = BTreeSet::new();
        for trial in 0..64 {
            let mut profile = file("TestVoyager", None);
            (profile.path, profile.origin) = (path, trial % 9);
            let mut run = Run::new(profile, None, PLAIN, SEED);
            run.random = random;
            run.start(Step::History);
            run.enter(Step::Radio);
            let starter = run.profile.starter.expect("a starter");
            assert!(FACTION_KEYS.contains(&starter));
            assert_eq!(run.profile.normalized().and_then(|file| file.starter), Some(starter));
            starters.insert(starter.name());
            random = run.random;
        }
        assert_eq!(starters.len(), 4, "the roll missed a weapon on path {path}");
    }
    for path in 1..=4 {
        let mut profile = file("TestVoyager", None);
        profile.path = path;
        let mut run = Run::new(profile, None, PLAIN, SEED);
        run.start(Step::History);
        run.enter(Step::Radio);
        assert_eq!(run.profile.starter, FACTION_KEYS.get(path as usize - 1).copied());
    }
}

#[test]
fn a_cleared_file_crosses_to_orbit_under_its_own_planet() {
    let mut profile = file("TestVoyager", None);
    (profile.planet, profile.save, profile.cleared) = ("Other Orbit".to_owned(), Step::Orbit, true);
    let returning = profile.normalized().expect("a file");
    let mut rig = Rig { run: Run::new(returning.clone(), Some(returning), PLAIN, SEED), log: Log::default() };
    rig.enter(Step::Crossing);
    for _ in 0..210 {
        if rig.run.step != Step::Crossing {
            break;
        }
        rig.tick(IDLE);
    }
    assert_eq!(rig.run.step, Step::Orbit);
    assert_eq!(rig.run.profile.planet, "Other Orbit");
}
