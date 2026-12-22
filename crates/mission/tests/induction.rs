//! The field file must cross the transmit, the forms and a reconnect intact.
mod common;

use common::{IDLE, Log, PLAIN, Rig, SEED};
use mission::profile::normalize;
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
    rig.run.player.z = 304.;
    rig.run.player.pitch = -0.18;
    rig.tick(IDLE);
    assert!(rig.run.can_frag());
    rig.command(Command::Frag);
    rig.until(3., IDLE, |run| run.rack_at.is_some());
    assert!(rig.log.last_save().intro.unwrap().intake_open);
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
      "version":3, "alias":"Bridge", "save":"extract", "rescueDone":true, "tags":5,
      "intro":{"seed":4294967295,"vessel":"","commander":false,"livery":0,"rack":8},
      "starter":"Dorset", "armory":{"foundry":"Dorset","variant":8,"sight":0},
      "soldierServicePoints":45,
      "haul":{"bank":{"credits":20},"field":{"credits":17},"claims":[1]}
    }"#,
    )
    .expect("valid extract checkpoint");
    let soldier = normalize(&raw).expect("valid extract checkpoint");
    let mut rig = Rig { run: Run::new(soldier, None, PLAIN, SEED), log: Log::default() };
    rig.start(Step::Extract);
    rig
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
fn losing_the_connection_during_the_transmit_flash_resumes_at_registration() {
    let mut rig = extract();
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Extract, "activation outside the ring");
    let on_pad = rig.log.last_save();
    assert_eq!(on_pad.haul.bank.credits, 20);
    assert_eq!(on_pad.haul.field.credits, 17);
    rig.run.player.z = -101.;
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Transit);
    let committed = rig.log.last_save();
    assert_eq!(committed.save, Step::Commission);
    assert_eq!(committed.haul.bank.credits, 37);
    assert_eq!(committed.haul.field.credits, 0);
    rig.ticks(100, IDLE);
    assert_eq!(rig.run.step, Step::Transit);
    resume(&mut rig, Step::Commission);
    assert_eq!(rig.run.profile, committed);
}

#[test]
fn extraction_banks_once_and_boarding_never_rerolls_the_soldier_or_issues_a_heritage_weapon() {
    let mut rig = extract();
    let vessel = Act::Commission { name: "   Moth's Wake   ".into(), livery: 2 };
    let gun = rig.run.profile.armory;
    rig.act(&vessel);
    assert!(rig.run.profile.intro.as_ref().expect("expedition").vessel.is_empty());
    rig.run.player.z = -101.;
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Transit);
    let committed = rig.log.saves.len();
    rig.until(2.5, IDLE, |run| run.step == Step::Commission);
    assert_eq!(rig.log.saves.len(), committed);
    assert_eq!(rig.run.profile.haul.bank.credits, 37);
    assert_eq!(rig.run.profile.haul.field.credits, 0);
    resume(&mut rig, Step::Commission);
    for act in [
        Act::Pause,
        Act::Commission { name: "AA".into(), livery: 1 },
        Act::Commission { name: "Moth".into(), livery: 4 },
        Act::Command(Command::Skip),
        Act::History { origin: 1, path: 1 },
        Act::BoardVessel,
    ] {
        rig.act(&act);
        assert_eq!(rig.run.step, Step::Commission);
        assert!(!rig.run.profile.cleared && !rig.run.paused);
    }
    rig.act(&vessel);
    resume(&mut rig, Step::Boarding);
    rig.act(&Act::Commission { name: "Other Ship".into(), livery: 0 });
    rig.command(Command::Skip);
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
    assert!(!rig.run.profile.intro.as_ref().expect("expedition").commander);
    rig.act(&Act::History { origin: 7, path: 1 });
    assert_eq!(rig.run.step, Step::Meeting);
    assert!(rig.run.profile.cleared);
    rig.command(Command::Skip);
    rig.act(&Act::BoardVessel);
    resume(&mut rig, Step::Orbit);
    let file = rig.run.profile;
    let intro = file.intro.expect("valid extract checkpoint");
    assert_eq!(intro.seed, u32::MAX);
    assert_eq!(intro.rack, Some(8));
    assert!(intro.commander);
    assert_eq!((intro.vessel.as_str(), intro.livery), ("Moth's Wake", 2));
    assert_eq!((file.alias.as_str(), file.origin, file.path), ("Bridge", 7, 1));
    assert_eq!((file.armory, file.haul.bank.credits, file.tags, file.soldier_service_points), (gun, 37, 5, 45));
}

#[test]
fn malformed_registrations_and_impossible_save_combinations_do_not_open_the_bridge() {
    for invalid in [
        r#"{"name":"Ab","livery":1}"#,
        r#"{"name":"Bad  Spacing","livery":0}"#,
        r#"{"name":"-Ship","livery":2}"#,
        r#"{"name":"Too Long For This Vessel","livery":1}"#,
        r#"{"name":"Wreck","livery":3.5}"#,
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
    for stage in [Step::Create, Step::Boarding, Step::History, Step::Orbit] {
        let mut invalid = file.clone();
        invalid.save = stage;
        assert!(invalid.normalized().is_none());
    }
    let mut legacy = file;
    legacy.intro = None;
    legacy.save = Step::Commission;
    assert!(legacy.normalized().is_none());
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
