//! The ward is flown through the input boundary. The tested interactions are the ones the page can perform.
mod common;

use common::{IDLE, PLAIN, Rig};
use mission::agreement::Pilot;
use mission::json::{Value, parse};
use mission::profile::normalize;
use mission::{Act, Command, Held, Run, Step};
use std::f64::consts::PI;

fn search() -> Rig {
    let raw = parse(
        r#"{"version":3,"alias":"Ward","save":"search","rescueDone":true,
        "intro":{"seed":187,"vessel":"","livery":0,"commander":false}}"#,
    )
    .expect("the ward checkpoint is valid JSON");
    let mut rig = Rig::new(normalize(&raw).expect("the ward checkpoint loads"), PLAIN);
    rig.start(Step::Search);
    rig
}

fn state(run: &Run) -> Value {
    parse(&run.state_json()).expect("mission state")
}

fn hollow(run: &Run) -> Value {
    state(run).get("hollow").expect("the path through the ward").clone()
}

#[test]
fn a_nearby_pickup_unlocks_the_first_contact_without_issuing_a_gun_or_grenades() {
    let mut rig = search();
    rig.command(Command::Use);
    rig.command(Command::Quick);
    rig.command(Command::Blade);
    rig.command(Command::Skip);
    rig.ticks(30, Held { fire: true, ..IDLE });
    assert!(state(&rig.run).get("blade").is_none());
    assert_eq!(hollow(&rig.run).get("taken"), Some(&Value::Bool(false)));
    assert_eq!(hollow(&rig.run).get("pickup"), Some(&Value::Bool(false)));
    assert!(rig.run.host.is_empty());
    assert!(rig.run.wall_at(0., 417., 0.) > 4.);
    assert!(rig.run.wall_at(-9., 398., 0.) > 5.);
    assert!(rig.run.wall_at(-4., 346., 0.) > 5.);
    assert!(rig.run.wall_hit([0., 1.6, 420.], [0., 0., -1.], 3.).is_some());
    rig.run.player.z = 427.;
    rig.paused_tick(Command::Use);
    assert_eq!(hollow(&rig.run).get("pickup"), Some(&Value::Bool(true)));
    rig.command(Command::Use);
    let blade = state(&rig.run).get("blade").unwrap().clone();
    assert_eq!(blade.get("action").unwrap().text(), Some("draw"));
    assert_eq!(blade.get("melee").unwrap().text(), Some("honorblade"));
    assert_eq!(hollow(&rig.run).get("taken"), Some(&Value::Bool(true)));
    assert!(rig.run.gun.is_none() && !rig.run.can_frag());
    rig.ticks(40, IDLE);
    rig.command(Command::Use);
    rig.run.player.z = 421.;
    rig.command(Command::Quick);
    rig.ticks(44, IDLE);
    assert_eq!(hollow(&rig.run).get("cuts"), Some(&Value::Number(0.)));
    rig.run.player.z = 419.;
    rig.run.player.yaw = PI;
    assert_eq!(hollow(&rig.run).get("canCut"), Some(&Value::Bool(false)));
    rig.command(Command::Quick);
    rig.ticks(44, IDLE);
    assert!(rig.run.wall_at(0., 417., 0.) > 4.);
    rig.run.player.yaw = 0.;
    assert_eq!(hollow(&rig.run).get("canCut"), Some(&Value::Bool(true)));
    rig.command(Command::Quick);
    rig.ticks(5, IDLE);
    assert!(rig.run.wall_at(0., 417., 0.) > 4., "windup opens nothing");
    rig.run.player.yaw = PI;
    rig.ticks(50, IDLE);
    assert!(rig.run.wall_at(0., 417., 0.) > 4., "only facing at impact counts");
    rig.run.player.yaw = 0.;
    rig.ticks(75, Held { fire: true, ..IDLE });
    assert_eq!(rig.log.count("bladeImpact"), 1);
    assert_eq!(hollow(&rig.run).get("cuts"), Some(&Value::Number(1.)));
    assert_eq!(rig.run.wall_at(0., 417., 0.), 0.);
    assert_eq!(rig.run.wall_hit([0., 1.6, 420.], [0., 0., -1.], 4.), None);
    assert!(rig.run.wall_at(-9., 398., 0.) > 5.);
}

#[test]
fn no_mantle_skip_or_locker_shortcut_works_before_the_cuts() {
    let mut rig = search();
    rig.run.player.z = 422.;
    rig.command(Command::Jump);
    rig.ticks(150, Held { z: 1., fire: true, sprint: true, ..IDLE });
    assert!((417.3..418.).contains(&rig.run.player.z));
    assert_eq!(hollow(&rig.run).get("cuts"), Some(&Value::Number(0.)));
    rig.run.player.z = 304.;
    rig.tick(IDLE);
    rig.command(Command::Frag);
    rig.command(Command::Use);
    assert!(rig.run.gun.is_none() && !rig.run.can_frag() && !rig.run.live_frag());
    assert_eq!(rig.run.frags, 0);
    assert!(rig.run.rack_at.is_none() && rig.run.host.is_empty());
}

#[test]
fn dying_in_the_ward_restores_the_blade_and_seals_without_repeating_the_rescue() {
    let mut rig = search();
    let mut pilot = Pilot::new();
    core::mem::swap(&mut pilot.run, &mut rig.run);
    while pilot.run.host.is_empty() {
        assert!(pilot.turns < 60 * 35 && pilot.fly(), "stalled at {:?}", pilot.run.player);
        rig.log.take(&mut pilot.run);
    }
    core::mem::swap(&mut pilot.run, &mut rig.run);
    assert_eq!(hollow(&rig.run).get("cuts"), Some(&Value::Number(2.)));
    assert_eq!(hollow(&rig.run).get("threats"), Some(&Value::Number(2.)));
    assert_eq!(rig.run.host.len(), 2);
    rig.until(60., IDLE, |run| run.dead);
    rig.act(&Act::Retry { flip_damage: false });
    assert_eq!(rig.run.step, Step::Search);
    assert!(rig.run.profile.rescue_done && rig.run.playable() && rig.run.host.is_empty());
    assert!(rig.run.gun.is_none() && rig.run.rack_at.is_none());
    assert!(state(&rig.run).get("blade").is_none());
    assert_eq!(hollow(&rig.run).get("cuts"), Some(&Value::Number(0.)));
    assert_eq!(hollow(&rig.run).get("taken"), Some(&Value::Bool(false)));
    assert!(rig.run.wall_at(0., 417., 0.) > 4.);
}

#[test]
fn a_cut_pressed_against_the_growth_still_has_to_face_into_it() {
    let mut rig = search();
    rig.run.player.z = 427.;
    rig.command(Command::Use);
    rig.ticks(40, IDLE);
    rig.run.player.z = 417.38;
    for direction in [-1.95, 1.95] {
        rig.run.player.yaw = direction;
        assert_eq!(hollow(&rig.run).get("canCut"), Some(&Value::Bool(false)));
        rig.command(Command::Quick);
        rig.ticks(50, IDLE);
        assert_eq!(hollow(&rig.run).get("cuts"), Some(&Value::Number(0.)));
    }
    rig.run.player.yaw = 0.;
    rig.command(Command::Quick);
    rig.ticks(50, IDLE);
    assert_eq!(hollow(&rig.run).get("cuts"), Some(&Value::Number(1.)));
}

#[test]
fn retreating_from_the_patients_into_the_observatory_still_delivers_both_calls_once() {
    let mut rig = search();
    let mut pilot = Pilot::new();
    core::mem::swap(&mut pilot.run, &mut rig.run);
    while pilot.run.host.is_empty() {
        assert!(pilot.turns < 60 * 35 && pilot.fly());
        rig.log.take(&mut pilot.run);
    }
    core::mem::swap(&mut pilot.run, &mut rig.run);
    rig.run.player.x = -8.;
    rig.run.player.z = 368.;
    rig.tick(IDLE);
    assert_eq!(hollow(&rig.run).get("threats"), Some(&Value::Number(2.)));
    rig.run.host.clear();
    rig.tick(IDLE);
    let signal = |run: &Run| hollow(run).get("signal").and_then(Value::text).map(str::to_owned);
    assert!(signal(&rig.run).is_some_and(|line| line.contains("six hours")));
    rig.ticks(120, IDLE);
    assert!(signal(&rig.run).is_some_and(|line| line.contains("six hours")));
    rig.ticks(160, IDLE);
    assert!(signal(&rig.run).is_some_and(|line| line.contains("68 times")));
    rig.run.player.z = 370.;
    rig.tick(IDLE);
    rig.run.player.z = 368.;
    rig.ticks(300, IDLE);
    assert_eq!(signal(&rig.run), None);
    assert_eq!(rig.log.count("buzz"), 1);
}

#[test]
fn a_lunge_or_plunge_without_a_creature_does_not_cut_from_approach_range() {
    let mut rig = search();
    rig.run.player.z = 427.;
    rig.command(Command::Use);
    rig.ticks(40, IDLE);
    rig.run.player.z = 424.;
    rig.tick(Held { z: 1., sprint: true, fire: true, ..IDLE });
    let action = |run: &Run| state(run).get("blade")?.get("action")?.text().map(str::to_owned);
    assert_eq!(action(&rig.run).as_deref(), Some("sprint"));
    rig.ticks(60, IDLE);
    assert!(rig.run.player.z > 421.);
    assert_eq!(hollow(&rig.run).get("cuts"), Some(&Value::Number(0.)));
    rig.run.player.z = 421.7;
    rig.command(Command::Jump);
    rig.ticks(3, IDLE);
    rig.command(Command::Quick);
    assert_eq!(action(&rig.run).as_deref(), Some("aerial"));
    rig.ticks(60, IDLE);
    assert_eq!(hollow(&rig.run).get("cuts"), Some(&Value::Number(0.)));
    assert_eq!(rig.log.count("bladeImpact"), 0);
}
