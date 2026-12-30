//! The field file must cross the transmit, the forms and a reconnect intact.
mod common;

use common::{IDLE, Log, PLAIN, Rig, SEED};
use mission::ordnance::{ISSUED, MASTIFF, MASTIFF_AUTOCANNON, MASTIFF_CANNON, MASTIFF_LAUNCHER, PACK};
use mission::profile::{ARTILLERY_COST, normalize};
use mission::refit::{LEVEL_ALLOY, ORDNANCE, RANK_ALLOY, Refit};
use mission::support::BOOST;
use mission::{Act, Command, Held, Input, Profile, Run, Step};

#[test]
fn an_unarmed_reconnect_keeps_the_open_intake_and_meets_the_scouts_at_the_weld() {
    let raw = mission::json::parse(
        r#"{"version":3,"alias":"Patch","save":"search","rescueDone":true,
        "intro":{"seed":187,"vessel":"","livery":0,"commander":false}}"#,
    )
    .unwrap();
    let mut rig = Rig::new(normalize(&raw).unwrap(), PLAIN);
    rig.start(Step::Search);
    let mut impossible = rig.log.last_save();
    impossible.intro.as_mut().unwrap().livery = 2;
    assert!(impossible.normalized().is_none());
    assert_eq!(rig.run.player.z, 430.);
    // Fly the new lane on the actual controls. The locker stays empty while a patient
    // survives, even if somebody runs straight through the aperture to reach it.
    let mut pilot = mission::agreement::Pilot::new();
    core::mem::swap(&mut pilot.run, &mut rig.run);
    while pilot.run.player.z > 304.1 {
        assert!(pilot.turns < 60 * 90 && pilot.fly() && !pilot.run.dead, "stalled at {:?}", pilot.run.player);
        rig.log.take(&mut pilot.run);
    }
    core::mem::swap(&mut pilot.run, &mut rig.run);
    assert_eq!(rig.run.kills, 5);
    assert!(rig.run.host.iter().all(|foe| foe.hp <= 0.));
    assert!(rig.run.can_frag());
    rig.command(Command::Frag);
    rig.until(3., IDLE, |run| run.rack_at.is_some());
    let retired = rig.log.last_save().intro.unwrap();
    assert!(retired.intake_open);
    assert_eq!(retired.kills, rig.run.kills);
    let inventory =
        |run: &Run| mission::json::parse(&run.state_json()).unwrap().get("rack").unwrap().get("slots").unwrap().clone();
    let weapons = inventory(&rig.run);
    let ruptures = rig.log.count("rupture");
    resume(&mut rig, Step::Search);
    assert_eq!(rig.run.player.z, 304.);
    assert_eq!(rig.run.furthest_z, rig.run.player.z);
    assert_eq!(rig.run.wall_at(0., 300., 0.), 0.);
    assert_eq!(inventory(&rig.run), weapons);
    rig.ticks(90, IDLE);
    assert_eq!(rig.log.count("rupture"), ruptures);
    assert!(rig.run.scout_at.is_none() && rig.run.host.is_empty());
    assert_eq!(rig.run.frags, 0);
    assert!(!rig.run.can_frag());
    rig.until(3., Held { z: 1., ..IDLE }, |run| run.scout_at.is_some());
    assert_eq!(rig.run.host.len(), 2);
    rig.run.player.x = -1.96;
    rig.run.player.z = 298.2;
    rig.run.player.yaw = -core::f64::consts::FRAC_PI_2;
    rig.command(Command::Use);
    let file = rig.log.last_save();
    assert_eq!(file.save, Step::Breach);
    let intro = file.intro.unwrap();
    assert!(!intro.intake_open);
    assert_eq!(intro.rack, Some(0));
}

fn extract() -> Rig {
    let raw = mission::json::parse(
        r#"{
      "version":3, "alias":"Bridge", "save":"extract", "rescueDone":true,
      "intro":{"seed":4294967295,"vessel":"","commander":false,"livery":0,"rack":8},
      "starter":"Dorset", "armory":{"foundry":"Dorset","variant":8,"sight":0},
      "soldierServicePoints":45,
      "haul":{"bank":{"credits":20},"field":{"credits":17},"claims":[1]}
    }"#,
    )
    .expect("valid extract checkpoint");
    let soldier = normalize(&raw).expect("valid extract checkpoint");
    let mut rig = Rig { run: Run::new(soldier, None, PLAIN, SEED), log: Log::default() };
    assert_eq!(rig.run.profile.save, Step::Repair, "a save from when the ring itself went home");
    rig.start(Step::Axis);
    rig
}

/// The film of the Axis ends as its last frame would end it: on the vessel overhead.
fn go_home(rig: &mut Rig) {
    assert_eq!(rig.run.step, Step::Axis);
    rig.command(Command::Skip);
    assert_eq!(rig.run.step, Step::Boarding);
}

/// From the vessel's film through the commander's first two forms.
fn become_commander(rig: &mut Rig, origin: u32, path: u32) {
    rig.command(Command::Skip);
    assert_eq!(rig.run.step, Step::Create);
    rig.act(&Act::Look { look: [1, 3, 2, 2, 2, 0, 0] });
    assert_eq!(rig.run.step, Step::History);
    rig.act(&Act::History { origin, path });
    assert_eq!(rig.run.step, Step::Commission);
}

fn resume(rig: &mut Rig, step: Step) {
    let previous = rig.run.saved.clone().expect("valid extract checkpoint");
    assert_eq!(previous.save, step);
    assert_eq!(previous.normalized().as_ref(), Some(&previous));
    rig.run = Run::new(Profile::new_file(), Some(previous.clone()), PLAIN, SEED + 1);
    rig.enter(Step::Title);
    rig.act(&Act::Begin);
    rig.until(2.6, IDLE, |run| run.step == step);
    assert!(rig.run.gun.is_none());
    assert_eq!(previous, rig.run.profile);
}

#[test]
fn losing_the_connection_during_the_vessels_film_resumes_at_its_start() {
    let mut rig = extract();
    let on_pad = rig.log.last_save();
    assert_eq!(on_pad.haul.bank.credits, 20);
    assert_eq!(on_pad.haul.field.credits, 17);
    go_home(&mut rig);
    let committed = rig.log.last_save();
    assert_eq!(committed.save, Step::Boarding);
    assert_eq!(committed.haul.bank.credits, 37);
    assert_eq!(committed.haul.field.credits, 0);
    rig.ticks(100, IDLE);
    assert_eq!(rig.run.step, Step::Boarding);
    resume(&mut rig, Step::Boarding);
    assert_eq!(rig.run.profile, committed);
}

/// The registry was once the first form aboard, and its files hold a look nobody has chosen yet. Those saved at the
/// forms after it already have a vessel, whose name the registry offers again.
#[test]
fn a_file_from_when_the_vessel_was_named_first_resumes_at_the_film_or_its_own_form() {
    let mut rig = extract();
    go_home(&mut rig);
    let file = rig.log.last_save();
    let old = file.json().replace(r#""save":"boarding""#, r#""save":"commission""#);
    assert_ne!(old, file.json());
    assert_eq!(normalize(&mission::json::parse(&old).unwrap()), Some(file.clone()));
    for save in [Step::Boarding, Step::Create, Step::History] {
        let mut named = file.clone();
        named.save = save;
        let intro = named.intro.as_mut().unwrap();
        (intro.vessel, intro.livery) = ("Moth".into(), 12);
        assert_eq!(named.normalized().as_ref(), Some(&named));
        let mut later = Rig { run: Run::new(Profile::new_file(), Some(named), PLAIN, SEED), log: Log::default() };
        resume(&mut later, save);
        assert_eq!(later.run.profile.intro.as_ref().unwrap().vessel, "Moth");
    }
}

#[test]
fn extraction_banks_once_and_boarding_never_rerolls_the_soldier_or_issues_a_heritage_weapon() {
    let mut rig = extract();
    let vessel = Act::Commission { name: "   Moth's Wake   ".into(), livery: 47, interior: None };
    let gun = rig.run.profile.armory;
    rig.act(&vessel);
    assert!(rig.run.profile.intro.as_ref().expect("expedition").vessel.is_empty());
    go_home(&mut rig);
    let committed = rig.log.saves.len();
    rig.until(Step::Boarding.reel().unwrap() + 0.1, IDLE, |run| run.step == Step::Create);
    assert_eq!(rig.log.saves.len(), committed + 1);
    assert_eq!(rig.run.profile.haul.bank.credits, 37);
    assert_eq!(rig.run.profile.haul.field.credits, 0);
    rig.act(&vessel);
    assert!(rig.run.profile.intro.as_ref().expect("expedition").vessel.is_empty());
    resume(&mut rig, Step::Create);
    let before = rig.run.clone();
    rig.act(&Act::Look { look: [4, 0, 0, 0, 0, 0, 0] });
    assert_eq!(rig.run, before, "a non-existent face must not commit the officer");
    let look = [1, 3, 2, 2, 2, 3, 1];
    rig.act(&Act::Look { look });
    assert_eq!(&rig.run.profile.look[..5], &look[..5]);
    assert_eq!(&rig.run.profile.look[5..], &[0, 0]);
    resume(&mut rig, Step::History);
    let before = rig.run.clone();
    rig.act(&Act::EditLook { origin: 9, path: 0 });
    rig.act(&Act::History { origin: 0, path: 6 });
    assert_eq!(rig.run, before, "invalid history must not change the officer");
    rig.act(&Act::EditLook { origin: 2, path: 4 });
    resume(&mut rig, Step::Create);
    assert_eq!((rig.run.profile.origin, rig.run.profile.path), (2, 4));
    rig.act(&Act::Look { look });
    rig.act(&Act::History { origin: 7, path: 1 });
    for act in [
        Act::Pause,
        Act::Commission { name: "AA".into(), livery: 1, interior: None },
        Act::Commission { name: "Moth".into(), livery: 48, interior: None },
        Act::Command(Command::Skip),
        Act::History { origin: 1, path: 1 },
        Act::Pledge { origin: 7, path: 1, foundry: 3 },
        Act::BoardVessel,
    ] {
        rig.act(&act);
        assert_eq!(rig.run.step, Step::Commission);
        assert!(!rig.run.profile.cleared && !rig.run.paused);
    }
    resume(&mut rig, Step::History);
    assert_eq!((rig.run.profile.origin, rig.run.profile.path), (7, 1), "what is known of them so far is kept");
    rig.act(&Act::History { origin: 7, path: 1 });
    rig.act(&vessel);
    assert_eq!(rig.run.step, Step::Foundries);
    resume(&mut rig, Step::Foundries);
    rig.act(&Act::Commission { name: "Other Ship".into(), livery: 0, interior: None });
    let talking = rig.run.clone();
    rig.act(&Act::Pledge { origin: 7, path: 1, foundry: 3 });
    assert_eq!(rig.run, talking, "nobody signs before the Foundries have been talked over");
    assert!(!rig.run.profile.intro.as_ref().expect("expedition").commander);
    rig.command(Command::Skip);
    assert_eq!(rig.run.step, Step::Pledge);
    rig.act(&Act::Pledge { origin: 7, path: 1, foundry: 3 });
    assert_eq!(rig.run.profile.pledge, Some(mission::tables::Gun::Dorset));
    assert_eq!(rig.run.step, Step::Meeting);
    assert!(rig.run.profile.cleared);
    rig.command(Command::Skip);
    rig.act(&Act::BoardVessel);
    resume(&mut rig, Step::Orbit);
    // Saved in others when every piece was free: back in the officer's uniform the ring dressed them in, hatless.
    let mut other = rig.run.profile.clone();
    other.look[5..].copy_from_slice(&[2, 4]);
    assert_eq!(other.normalized().expect("a commander's file").look[5..], [0, 0]);
    other.bought = [1 << 2, 1 << 4];
    assert_eq!(other.normalized().expect("a commander's file").look[5..], [2, 4]);
    let file = rig.run.profile;
    let intro = file.intro.expect("valid extract checkpoint");
    assert_eq!(intro.seed, u32::MAX);
    assert_eq!(intro.rack, Some(8));
    assert!(intro.commander);
    assert_eq!((intro.vessel.as_str(), intro.livery), ("Moth's Wake", 47));
    assert_eq!((file.alias.as_str(), file.origin, file.path), ("Bridge", 7, 1));
    assert_eq!((file.armory, file.haul.bank.credits, file.soldier_service_points), (gun, 37, 45));
}

#[test]
fn every_hull_color_and_pattern_survives_input_and_save_restoration() {
    let mut rig = extract();
    go_home(&mut rig);
    become_commander(&mut rig, 0, 0);
    rig.act(&Act::Commission { name: "Moth".into(), livery: 0, interior: None });
    let mut file = rig.log.last_save();
    assert_eq!(file.save, Step::Foundries);
    for livery in 0..48 {
        let message = format!(r#"{{"acts":[{{"commission":{{"name":"Moth","livery":{livery}}}}}]}}"#);
        let input = Input::from_json(&mission::json::parse(&message).unwrap()).unwrap();
        assert_eq!(input.acts, [Act::Commission { name: "Moth".into(), livery, interior: None }]);
        file.intro.as_mut().unwrap().livery = livery;
        assert_eq!(file.normalized().as_ref(), Some(&file));
    }
    file.intro.as_mut().unwrap().livery = 48;
    assert!(file.normalized().is_none());
}

#[test]
fn the_inside_of_a_vessel_in_service_takes_every_coat_and_keeps_it() {
    let mut rig = in_orbit(0);
    let mut expected = rig.run.profile.clone();
    assert_eq!(expected.intro.as_ref().unwrap().interior, 0, "the command room's own until it is chosen");
    let saves = rig.log.saves.len();
    for interior in 1..32 {
        let coat = format!(r#"{{"commission":{{"name":"Lodestar","livery":25,"interior":{interior}}}}}"#);
        let input = Input::from_json(&mission::json::parse(&format!(r#"{{"acts":[{coat}]}}"#)).unwrap()).unwrap();
        rig.act(&input.acts[0]);
        expected.intro.as_mut().unwrap().interior = interior;
        assert_eq!(rig.log.last_save(), expected);
        assert_eq!(expected.normalized().as_ref(), Some(&expected));
    }
    // A registry that says nothing of the inside leaves it, and there is no coat after the last.
    rig.act(&Act::Commission { name: "Lodestar".into(), livery: 25, interior: None });
    rig.act(&Act::Commission { name: "Lodestar".into(), livery: 25, interior: Some(32) });
    assert_eq!((&rig.run.profile, rig.log.saves.len()), (&expected, saves + 31));
    let beyond = r#"{"acts":[{"commission":{"name":"Lodestar","livery":25,"interior":32}}]}"#;
    assert!(Input::from_json(&mission::json::parse(beyond).unwrap()).is_none());
    expected.intro.as_mut().unwrap().interior = 32;
    assert!(expected.normalized().is_none());
}

#[test]
fn a_vessel_in_service_takes_a_new_name_and_paint_in_orbit_and_nothing_else_changes() {
    let mut rig = before_pledge();
    rig.act(&Act::Pledge { origin: 8, path: 5, foundry: 3 });
    rig.command(Command::Skip);
    resume(&mut rig, Step::Orbit);
    let refit = |name: &str, livery| Act::Commission { name: name.into(), livery, interior: None };
    let mut expected = rig.run.profile.clone();
    let intro = expected.intro.as_mut().unwrap();
    assert_eq!((intro.vessel.as_str(), intro.livery), ("Lodestar", 25));
    (intro.vessel, intro.livery) = ("Far Meridian".into(), 30);
    let saves = rig.log.saves.len();
    rig.act(&refit(" Far Meridian ", 30));
    assert_eq!((rig.run.step, &rig.run.profile), (Step::Orbit, &expected));
    assert_eq!(rig.log.saves.len(), saves + 1);
    assert_eq!(rig.log.last_save(), expected);
    // The same registry again, and one the form would refuse, write nothing.
    for act in [refit("Far Meridian", 30), refit("Ab", 1), refit("Lodestar", 48), refit("Two  Spaces", 1)] {
        rig.act(&act);
        assert_eq!((rig.run.step, &rig.run.profile), (Step::Orbit, &expected));
    }
    assert_eq!(rig.log.saves.len(), saves + 1);
    resume(&mut rig, Step::Orbit);
    assert_eq!(rig.run.profile, expected);
    // A commander from before the registry gains no recruit by it.
    rig.run.profile.intro = None;
    rig.act(&refit("Lodestar", 1));
    assert!(rig.run.profile.intro.is_none());
}

/// A commander in orbit aboard their vessel, with `alloy` banked.
fn in_orbit(alloy: u64) -> Rig {
    let mut rig = before_pledge();
    rig.act(&Act::Pledge { origin: 8, path: 5, foundry: 3 });
    rig.command(Command::Skip);
    resume(&mut rig, Step::Orbit);
    rig.run.profile.haul.bank.alloy = alloy;
    rig
}

fn refit(rig: &Rig) -> Refit {
    rig.run.profile.intro.as_ref().expect("a commissioned vessel").refit
}

#[test]
fn a_vessel_in_service_buys_its_modules_and_ranks_in_order_with_the_commanders_alloy() {
    const SUPPLY: usize = 1;
    const STRIKE: usize = 2;
    const ARTILLERY: usize = 4;
    let mut early = before_pledge();
    early.run.profile.haul.bank.alloy = LEVEL_ALLOY[0];
    early.act(&Act::Module { module: 0, level: 1 });
    assert_eq!(refit(&early), Refit::default(), "only in orbit");
    let mut rig = in_orbit((1 << 40) + 1000);
    let mut expected = rig.run.profile.clone();
    let mut saves = rig.log.saves.len();
    let level = |module, level| Act::Module { module, level };
    let rank = |ordnance, rank| Act::Ordnance { ordnance, rank };
    for (act, price) in [
        // No rank before its module, no level or rank out of its order, none twice, and none there is not.
        (rank(SUPPLY, 2), None),
        (level(1, 2), None),
        (level(1, 1), Some(LEVEL_ALLOY[0])),
        (level(1, 1), None),
        (rank(STRIKE, 1), None),
        (rank(ARTILLERY, 2), None),
        (rank(SUPPLY, 3), None),
        (rank(SUPPLY, 2), Some(RANK_ALLOY[0])),
        (rank(SUPPLY, 2), None),
        (rank(SUPPLY, 3), None),
        (level(1, 2), Some(LEVEL_ALLOY[1])),
        (level(1, 3), Some(LEVEL_ALLOY[2])),
        (level(1, 4), None),
        (rank(SUPPLY, 3), Some(RANK_ALLOY[1])),
        (rank(SUPPLY, 4), Some(RANK_ALLOY[2])),
        (rank(SUPPLY, 5), None),
        (level(0, 1), Some(LEVEL_ALLOY[0])),
        (rank(0, 2), Some(RANK_ALLOY[0])),
        (rank(0, 3), None),
        (level(3, 1), None),
        (rank(ORDNANCE.len(), 1), None),
    ] {
        rig.act(&act);
        let fitted = &mut expected.intro.as_mut().unwrap().refit;
        if let Some(price) = price {
            match act {
                Act::Module { module, level } => fitted.levels[module] = level,
                Act::Ordnance { ordnance, rank } => fitted.ranks[ordnance] = rank,
                _ => unreachable!(),
            }
            expected.haul.bank.alloy -= price;
            saves += 1;
            assert_eq!(rig.log.last_save(), expected);
        }
        assert_eq!((rig.run.step, &rig.run.profile, rig.log.saves.len()), (Step::Orbit, &expected, saves), "{act:?}");
    }
    resume(&mut rig, Step::Orbit);
    assert_eq!(rig.run.profile, expected);
    // One Alloy short buys nothing, and a commander from before the registry has no vessel to fit.
    let mut short = in_orbit(LEVEL_ALLOY[0] - 1);
    short.act(&Act::Module { module: 1, level: 1 });
    assert_eq!((refit(&short), short.run.profile.haul.bank.alloy), (Refit::default(), LEVEL_ALLOY[0] - 1));
    let mut old = in_orbit(LEVEL_ALLOY[0]);
    old.run.profile.intro = None;
    old.act(&Act::Module { module: 1, level: 1 });
    assert_eq!(old.run.profile.haul.bank.alloy, LEVEL_ALLOY[0]);
}

#[test]
fn each_mastiff_unlocks_in_the_bays_and_keeps_its_rank_on_return() {
    for (slot, piece, id) in [
        (19, MASTIFF, "mastiff"),
        (20, MASTIFF_AUTOCANNON, "mastiffAuto"),
        (21, MASTIFF_CANNON, "mastiffCannon"),
        (22, MASTIFF_LAUNCHER, "mastiffLauncher"),
    ] {
        assert_eq!(slot, piece);
        let ordnance = piece as usize - 1;
        let mut rig = in_orbit(LEVEL_ALLOY.iter().chain(&RANK_ALLOY).sum::<u64>() + ORDNANCE[ordnance].unlock);
        let input = format!(r#"{{"acts":[{{"ordnance":{{"id":"{id}","rank":1}}}},{{"call":"{id}"}}]}}"#);
        let decoded = Input::from_json(&mission::json::parse(&input).unwrap()).unwrap();
        assert_eq!(decoded.acts, [Act::Ordnance { ordnance, rank: 1 }, Act::Call { piece }]);
        for rank in 1..=4 {
            let buy = Act::Ordnance { ordnance, rank };
            if rank > 1 {
                rig.act(&buy);
                assert_eq!(refit(&rig).ranks[ordnance], rank - 1, "needs the next Bays level");
                rig.act(&Act::Module { module: 0, level: rank - 1 });
            }
            rig.act(&buy);
            let saved = rig.log.last_save();
            assert!(saved.json().contains(&format!(r#""{id}":{rank}"#)));
            resume(&mut rig, Step::Orbit);
            let intro = rig.run.profile.intro.as_ref().unwrap();
            assert_eq!(intro.brought, [piece, 2, 5, 4]);
            assert_eq!(intro.refit.ranks[ordnance], rank);
        }
        assert_eq!(rig.run.profile.haul.bank.alloy, 0);
    }
}

#[test]
fn a_vessel_in_service_brings_the_four_pieces_its_commander_chooses() {
    let mut rig = in_orbit(ORDNANCE[10].unlock + ORDNANCE[5].unlock + ORDNANCE[6].unlock);
    let bring = |place, id| Act::Bring {
        place,
        ordnance: ORDNANCE.iter().position(|ordnance| ordnance.id == id).expect("a piece"),
    };
    let brought = |rig: &Rig| rig.run.profile.intro.as_ref().expect("a vessel").brought;
    // One still to be unlocked stays home, and so does the intro's own strike.
    for id in ["strafe", "strike"] {
        rig.act(&bring(0, id));
        assert_eq!(brought(&rig), [1, 2, 5, 4], "{id}");
    }
    // One just unlocked goes in place of what was issued from its module, and another after it waits to be placed.
    rig.act(&Act::Ordnance { ordnance: 10, rank: 1 });
    assert_eq!(brought(&rig), [11, 2, 5, 4]);
    rig.act(&Act::Ordnance { ordnance: 5, rank: 1 });
    rig.act(&Act::Ordnance { ordnance: 6, rank: 1 });
    assert_eq!(brought(&rig), [11, 2, 6, 4]);
    assert_eq!(rig.run.profile.haul.bank.alloy, 0);
    rig.act(&bring(0, "artillery"));
    // One already brought changes places with what is there.
    rig.act(&bring(0, "strafe"));
    assert_eq!(brought(&rig), [6, 2, 5, 4]);
    rig.act(&bring(0, "boost"));
    assert_eq!(brought(&rig), [4, 2, 5, 6]);
    rig.act(&bring(4, "supply"));
    let saved = rig.log.last_save();
    assert_eq!(
        (&saved, saved.json().contains(r#""brought":["boost","supply","artillery","strafe"]"#)),
        (&rig.run.profile, true)
    );
    let read = |ids: &str| {
        let file = saved.json().replace(r#"["boost","supply","artillery","strafe"]"#, ids);
        normalize(&mission::json::parse(&file).unwrap()).unwrap().intro.unwrap().brought
    };
    // A list that names a piece twice, one the vessel has not, or too few of them is the issued four.
    for ids in
        [r#"["boost","boost","artillery","strafe"]"#, r#"["walking","supply","artillery","strafe"]"#, r#"["boost"]"#]
    {
        assert_eq!(read(ids), [1, 2, 5, 4], "{ids}");
    }
    // One from when missions had the intro's strike keeps the rest of what it chose.
    assert_eq!(read(r#"["beam","supply","strike","strafe"]"#), [7, 2, 5, 6]);
    assert_eq!(read(r#"["beam","artillery","strike","strafe"]"#), [7, 5, 1, 6]);
}

#[test]
fn only_one_pack_can_be_brought_even_when_a_purchase_assigns_it_or_a_file_used_to_have_both() {
    let pack = PACK as usize - 1;
    let mut rig = in_orbit(ORDNANCE[pack].unlock);
    let brought = |rig: &Rig| rig.run.profile.intro.as_ref().unwrap().brought;
    let bring = |place, piece: u32| Act::Bring { place, ordnance: piece as usize - 1 };
    rig.act(&Act::Ordnance { ordnance: pack, rank: 1 });
    assert_eq!(brought(&rig), [1, 2, 5, PACK], "replace the Boost call, keep the Gatling");
    resume(&mut rig, Step::Orbit);
    let saves = rig.log.saves.len();
    rig.act(&bring(0, BOOST));
    assert_eq!(rig.log.saves.len(), saves);
    assert_eq!(brought(&rig), [1, 2, 5, PACK]);
    rig.act(&bring(3, BOOST));
    assert_eq!(brought(&rig), ISSUED);
    rig.act(&bring(1, PACK));
    assert_eq!(brought(&rig), ISSUED);
    rig.act(&bring(0, BOOST));
    rig.act(&bring(0, PACK));
    assert_eq!(brought(&rig), [PACK, 2, 5, 1]);
    let saved = rig.log.last_save().json();
    let read = |ids: &str| {
        let file = saved.replace(r#"["pack","supply","artillery","gatling"]"#, ids);
        let restored = normalize(&mission::json::parse(&file).unwrap()).unwrap();
        assert_eq!(restored.normalized().unwrap(), restored);
        let intro = restored.intro.unwrap();
        assert_eq!(intro.refit.ranks[pack], 1);
        intro.brought
    };
    assert_eq!(read(r#"["pack","supply","boost","gatling"]"#), [PACK, 2, 5, 1]);
    assert_eq!(read(r#"["boost","pack","artillery","supply"]"#), [BOOST, 1, 5, 2]);
    assert_eq!(read(r#"["pack","boost","strike","gatling"]"#), [PACK, 2, 5, 1]);
}

#[test]
fn a_vessel_keeps_its_levels_and_ranks_and_one_from_before_them_is_basic() {
    let mut rig = before_pledge();
    rig.act(&Act::Pledge { origin: 8, path: 5, foundry: 3 });
    rig.command(Command::Skip);
    let json = rig.log.last_save().json();
    assert!(!json.contains("modules") && !json.contains("ordnance"));
    let read = |extra: &str| {
        let file = json.replace("\"livery\":25", &format!("\"livery\":25,{extra}"));
        normalize(&mission::json::parse(&file).unwrap()).map(|file| file.intro.unwrap().refit)
    };
    for (modules, levels) in [(0, [0, 0, 0]), (1, [1, 0, 0]), (4, [0, 1, 0]), (54, [2, 1, 3]), (63, [3, 3, 3])] {
        let fitted = read(&format!("\"modules\":{modules}")).unwrap();
        assert_eq!((fitted.levels, fitted.modules()), (levels, modules));
    }
    assert_eq!(["64", "-1", "1.5", "null"].map(|modules| read(&format!("\"modules\":{modules}"))), [None; 4]);
    // A rank there is not on sale is the nearest that is, and ordnance the rules do not know is left out.
    let ranks = |ranks: &str| read(&format!("\"ordnance\":{ranks}")).unwrap().ranks[..5].to_vec();
    assert_eq!(ranks(r#"{"supply":0,"artillery":9,"gatling":4,"rover":2}"#), [4, 1, 0, 1, 1]);
    // The ranks bought of the strike missions once had are the Artillery Strike's.
    assert_eq!(ranks(r#"{"supply":3,"strike":4}"#), [1, 3, 0, 1, 4]);
    assert_eq!(ranks(r#"{"strike":2,"artillery":3}"#), [1, 1, 0, 1, 3]);
    // Whoever unlocked that one before it was issued has the Alloy back, once.
    let file = json.replace("\"livery\":25", r#""livery":25,"ordnance":{"artillery":1}"#);
    let back = normalize(&mission::json::parse(&file).unwrap()).unwrap();
    assert_eq!(back.haul.bank.alloy, rig.log.last_save().haul.bank.alloy + ARTILLERY_COST);
    assert_eq!(back.normalized().unwrap(), back);
    let mut unnamed = extract().run.profile;
    unnamed.intro.as_mut().unwrap().refit.levels[0] = 1;
    assert!(unnamed.normalized().is_none());
    for (message, act) in [
        (r#"{"module":{"module":2,"level":3}}"#, Some(Act::Module { module: 2, level: 3 })),
        (r#"{"module":{"module":3,"level":1}}"#, None),
        (r#"{"module":{"module":0,"level":4}}"#, None),
        (r#"{"module":0}"#, None),
        (r#"{"ordnance":{"id":"strike","rank":2}}"#, Some(Act::Ordnance { ordnance: 2, rank: 2 })),
        (r#"{"ordnance":{"id":"rover","rank":1}}"#, None),
        (r#"{"ordnance":{"id":"strike","rank":5}}"#, None),
    ] {
        let message = mission::json::parse(&format!(r#"{{"acts":[{message}]}}"#)).unwrap();
        assert_eq!(Input::from_json(&message).map(|input| input.acts), act.map(|act| vec![act]));
    }
}

#[test]
fn malformed_registrations_and_impossible_save_combinations_do_not_open_the_bridge() {
    for invalid in [
        r#"{"name":"Ab","livery":1}"#,
        r#"{"name":"Bad  Spacing","livery":0}"#,
        r#"{"name":"-Ship","livery":2}"#,
        r#"{"name":"Too Long For This Vessel","livery":1}"#,
        r#"{"name":"Wreck","livery":3.5}"#,
        r#"{"name":"Wreck","livery":48}"#,
        r#"{"name":"Blue","livery":3,"commander":true}"#,
    ] {
        let message = format!(r#"{{"acts":[{{"commission":{invalid}}}]}}"#);
        assert!(Input::from_json(&mission::json::parse(&message).expect("test JSON")).is_none());
    }
    let file = extract().run.profile;
    let mut impossible = file.clone();
    impossible.intro.as_mut().unwrap().intake_open = true;
    assert!(impossible.normalized().is_none());
    let mut impossible = file.clone();
    impossible.intro.as_mut().unwrap().livery = 1;
    assert!(impossible.normalized().is_none());
    for stage in [Step::Foundries, Step::Orbit] {
        let mut invalid = file.clone();
        invalid.save = stage;
        assert!(invalid.normalized().is_none());
    }
    let mut legacy = file;
    legacy.intro = None;
    for save in [Step::Boarding, Step::Foundries] {
        legacy.save = save;
        assert!(legacy.normalized().is_none());
    }
}

#[test]
fn an_open_intake_belongs_to_search_after_the_rescue_only() {
    for (save, rescue, open, valid) in [
        ("survey", true, "true", false),
        ("search", false, "true", false),
        ("search", true, "true", true),
        ("search", true, "1", false),
        ("search", true, "null", false),
        ("search", true, "false", true),
    ] {
        let text = format!(
            r#"{{"version":3,"alias":"Patch","save":"{save}","rescueDone":{rescue},
            "intro":{{"seed":1,"intakeOpen":{open},"commander":false,"vessel":"","livery":0}}}}"#
        );
        assert_eq!(normalize(&mission::json::parse(&text).unwrap()).is_some(), valid, "{text}");
    }
}

#[test]
fn old_expeditions_default_to_zero_kills_and_only_whole_counts_survive_the_save() {
    let file = extract().run.profile;
    assert_eq!(file.intro.as_ref().unwrap().kills, 0);
    assert!(!file.json().contains("kills"));
    for (count, expected) in [
        ("17", Some(17)),
        ("4294967295", Some(u32::MAX)),
        ("4294967296", None),
        ("-1", None),
        ("9.5", None),
        ("null", None),
    ] {
        let json = file.json().replace("\"seed\":", &format!("\"kills\":{count},\"seed\":"));
        let restored = normalize(&mission::json::parse(&json).unwrap());
        assert_eq!(restored.as_ref().map(|file| file.intro.as_ref().unwrap().kills), expected);
        if let Some(restored) = restored {
            assert_eq!(restored.normalized().as_ref(), Some(&restored));
        }
    }
}

fn pledge_input(fields: &str) -> Option<Input> {
    let body = format!(r#"{{"acts":[{{"pledge":{{{fields}}}}}]}}"#);
    Input::from_json(&mission::json::parse(&body).expect("structured test input"))
}

fn before_pledge() -> Rig {
    let mut rig = extract();
    go_home(&mut rig);
    become_commander(&mut rig, 8, 5);
    rig.act(&Act::Commission { name: "Lodestar".into(), livery: 25, interior: None });
    rig.command(Command::Skip);
    assert_eq!(rig.run.step, Step::Pledge);
    rig
}

#[test]
fn a_single_confirmation_binds_each_foundry_without_replacing_the_wall_weapon() {
    for (foundry, name) in [(0, "Crimson"), (1, "Jovian"), (2, "Saturnian"), (3, "Dorset")] {
        let fields = format!(r#""origin":8,"path":5,"foundry":{foundry}"#);
        let input = pledge_input(&fields).unwrap();
        let act = Act::Pledge { origin: 8, path: 5, foundry };
        assert_eq!(input.acts, std::slice::from_ref(&act));
        let mut rig = before_pledge();
        resume(&mut rig, Step::Foundries);
        rig.command(Command::Skip);
        let mut expected = rig.run.profile.clone();
        assert!(expected.pledge.is_none());
        expected.pledge = mission::tables::Gun::starter(name);
        expected.origin = 8;
        expected.path = 5;
        expected.intro.as_mut().unwrap().commander = true;
        expected.cleared = true;
        expected.save = Step::Orbit;
        let saves = rig.log.saves.len();
        rig.act(&act);
        assert_eq!(rig.run.step, Step::Meeting);
        assert_eq!(rig.log.saves.len(), saves + 1);
        assert_eq!(rig.log.last_save(), expected);
        assert!(rig.run.state_json().contains(&format!(r#""pledge":"{name}""#)));
        assert_eq!(rig.run.saved.as_ref(), Some(&expected));
        let another = Act::Pledge { origin: 0, path: 0, foundry: (foundry + 1) % 4 };
        rig.act(&another);
        resume(&mut rig, Step::Orbit);
        rig.act(&another);
        assert_eq!(rig.run.profile, expected);
        assert_eq!(rig.log.saves.len(), saves + 1);
    }
}

#[test]
fn signing_after_a_reconnect_keeps_the_history_confirmed_before_commissioning() {
    let mut rig = before_pledge();
    resume(&mut rig, Step::Foundries);
    rig.command(Command::Skip);
    // A stale copy of the form can still echo earlier values. Only the Foundry belongs to this step.
    rig.act(&Act::Pledge { origin: 0, path: 0, foundry: 2 });
    let signed = rig.log.last_save();
    assert_eq!(signed.pledge, Some(mission::tables::Gun::Saturnian));
    assert_eq!((signed.origin, signed.path), (8, 5));
    resume(&mut rig, Step::Orbit);
    assert_eq!((rig.run.profile.origin, rig.run.profile.path), (8, 5));
}

#[test]
fn invalid_forms_and_early_submissions_never_commit_a_commander() {
    for fields in [
        r#""origin":0,"path":0"#,
        r#""origin":0,"path":0,"foundry":null"#,
        r#""origin":0,"path":0,"foundry":-1"#,
        r#""origin":0,"path":0,"foundry":4"#,
        r#""origin":0,"path":0,"foundry":1.5"#,
        r#""origin":0,"path":0,"foundry":"Jovian""#,
        r#""origin":0,"path":0,"foundry":0,"look":{}"#,
        r#""origin":0,"path":0,"foundry":0,"foundry":1"#,
        r#""origin":9,"path":1,"foundry":2"#,
        r#""origin":8,"path":6,"foundry":3"#,
    ] {
        assert!(pledge_input(fields).is_none(), "{fields}");
    }
    let pledge = Act::Pledge { origin: 4, path: 5, foundry: 0 };
    let mut rig = extract();
    let soldier = rig.run.clone();
    rig.act(&pledge);
    assert_eq!(rig.run, soldier);
    let mut rig = before_pledge();
    let officer = rig.run.clone();
    for act in [
        Act::Pledge { origin: 9, path: 5, foundry: 3 },
        Act::Pledge { origin: 0, path: 6, foundry: 3 },
        Act::Pledge { origin: 0, path: 5, foundry: 4 },
        Act::History { origin: 5, path: 3 },
        Act::Command(Command::Skip),
        Act::BoardVessel,
    ] {
        rig.act(&act);
        assert_eq!(rig.run, officer);
    }
}

#[test]
fn an_existing_commander_without_a_pledge_can_bind_once_without_rewriting_history() {
    let mut historic = before_pledge().run.profile;
    historic.intro.as_mut().unwrap().commander = true;
    historic.cleared = true;
    historic.save = Step::Orbit;
    historic.origin = 4;
    historic.path = 2;
    for intro in [historic.intro.clone(), None] {
        let mut file = historic.clone();
        file.intro = intro;
        let mut rig = Rig::new(file.normalized().unwrap(), PLAIN);
        rig.start(Step::Orbit);
        let pledge = Act::Pledge { origin: 8, path: 5, foundry: 1 };
        for (practice, drill) in [(true, false), (true, true), (false, true)] {
            rig.run.profile.practice = practice;
            rig.run.profile.drill = drill;
            rig.act(&pledge);
            assert!(rig.run.profile.pledge.is_none());
        }
        rig.run.profile.practice = false;
        rig.run.profile.drill = false;
        let saves = rig.log.saves.len();
        let mut expected = rig.run.profile.clone();
        expected.pledge = Some(mission::tables::Gun::Jovian);
        rig.act(&pledge);
        rig.act(&Act::Pledge { origin: 0, path: 0, foundry: 2 });
        assert_eq!(rig.run.step, Step::Orbit);
        assert_eq!(rig.log.saves.len(), saves + 1);
        assert_eq!(rig.log.last_save(), expected);
        assert_eq!(rig.run.profile, expected);
        for bad in [r#""Deep Reach""#, r#""Gatling""#, r#""jovian""#, "2", "false"] {
            let raw = expected.json().replace(r#""Jovian""#, bad);
            assert!(normalize(&mission::json::parse(&raw).unwrap()).is_none());
        }
    }
}

#[test]
fn a_vessel_in_service_warps_to_another_planet_and_nothing_else_changes() {
    let mut rig = before_pledge();
    rig.act(&Act::Warp { world: "Kestrel" });
    assert_eq!(rig.run.profile.planet, "Raum", "there is no vessel in service yet");
    rig.act(&Act::Pledge { origin: 8, path: 5, foundry: 3 });
    rig.command(Command::Skip);
    resume(&mut rig, Step::Orbit);
    let mut expected = rig.run.profile.clone();
    expected.planet = "Kestrel".into();
    let saves = rig.log.saves.len();
    let warp =
        |name: &str| Input::from_json(&mission::json::parse(&format!(r#"{{"acts":[{{"warp":"{name}"}}]}}"#)).unwrap());
    for act in warp("Kestrel").unwrap().acts {
        rig.act(&act);
    }
    assert_eq!((rig.run.step, &rig.run.profile), (Step::Orbit, &expected));
    assert_eq!(rig.log.saves.len(), saves + 1);
    assert_eq!(rig.log.last_save(), expected);
    // Where it is already, it stays, and no other place is on the map.
    rig.act(&Act::Warp { world: "Kestrel" });
    assert_eq!(rig.log.saves.len(), saves + 1);
    for name in ["Sol", "kestrel", ""] {
        assert!(warp(name).is_none(), "{name}");
    }
}

/// The page's galaxy map has these planets, with Raum, which has no regions.
#[test]
fn the_planets_are_the_galaxy_maps() {
    let table = include_str!("../../../tools/stargrim/conquest-regions.tsv");
    let mut listed: Vec<String> =
        table.lines().skip(1).filter_map(|row| row.split('\t').nth(2)).map(str::to_owned).collect();
    listed.push("raum".into());
    listed.sort_unstable();
    listed.dedup();
    let mut known = mission::tables::WORLDS.map(str::to_ascii_lowercase).to_vec();
    known.sort_unstable();
    assert_eq!(known, listed);
}
