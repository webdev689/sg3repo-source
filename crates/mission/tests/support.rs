//! The wrist and the physical beacon are separate inputs. These tests exercise both through
//! the mission clock, including the frames straddling release, lock and delivery.
mod common;

use common::{IDLE, PLAIN, Rig};
use mission::json::{Value, parse};
use mission::parts::{Action, Ordnance};
use mission::support::{BOOST, GATLING, RELAY, STRIKE, STRIKE_RADIUS, SUPPLY};
use mission::tables::Kind;
use mission::{Act, Command, Input, Step};

fn yard() -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Pad);
    rig.run.host.clear();
    rig.run.player.pitch = 0.;
    rig
}

fn call(rig: &mut Rig, selection: Command) {
    rig.command(selection);
    assert_eq!(rig.run.ordnance, Ordnance::Ready);
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.ordnance, Ordnance::Inbound);
    assert_eq!(rig.run.action, Action::Throw);
    assert_eq!(rig.run.support.selected, 0);
}

#[test]
fn wrist_slots_append_to_the_wire_and_zero_is_never_a_throw() {
    for (index, label) in
        ["crouch", "selectGatling", "selectSupply", "selectStrike", "cancelOrbital", "selectBoost"].iter().enumerate()
    {
        assert_eq!(Command::ALL[9 + index].name(), *label);
    }
    let mut rig = Rig::kestrel(PLAIN);
    for step in [Step::Search, Step::Breach, Step::Survivors, Step::Vault, Step::Exit] {
        rig.start(step);
        for command in [
            Command::SelectGatling,
            Command::SelectSupply,
            Command::SelectStrike,
            Command::SelectBoost,
            Command::Ordnance,
        ] {
            rig.command(command);
        }
        assert_eq!(rig.run.available_support(), [false; 4]);
        assert_eq!(rig.run.step, step);
        assert_eq!(rig.run.support.selected, 0);
        assert!(rig.run.thrown.is_none());
    }
    rig.enter(Step::Throw);
    rig.run.player.z = -49.;
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.ordnance, Ordnance::Locked);
    let acts = vec![Act::Command(Command::SelectGatling), Act::Command(Command::Ordnance)];
    rig.run.tick(&Input { acts, ..Input::default() });
    assert_eq!(rig.run.step, Step::Throw);
    assert_eq!(rig.run.ordnance, Ordnance::Ready);
    assert_eq!(rig.run.support.selected, GATLING);
    assert_eq!(rig.run.available_support(), [true, false, false, false]);
    rig.command(Command::CancelOrbital);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.ordnance, Ordnance::Locked);
    assert_eq!(rig.run.step, Step::Throw);
    call(&mut rig, Command::SelectGatling);
    assert_eq!(rig.run.step, Step::Inbound);
    assert_eq!(rig.log.count("beaconDraw"), 1);
}

#[test]
fn a_drill_delivery_can_be_rearmed_but_only_with_a_new_selection() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.act(&Act::ThrowDrill);
    call(&mut rig, Command::SelectGatling);
    rig.ticks(144, IDLE);
    assert_eq!(rig.run.step, Step::Heavy);
    let first = rig.run.thrown.unwrap();
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.step, Step::Heavy);
    rig.command(Command::SelectGatling);
    rig.command(Command::CancelOrbital);
    assert_eq!(rig.run.thrown, Some(first));
    assert_eq!(rig.run.ordnance, Ordnance::Spent);
    call(&mut rig, Command::SelectGatling);
    assert!(rig.run.thrown.is_none());
    rig.ticks(144, IDLE);
    let second = rig.run.thrown.unwrap();
    rig.run.player.x = second.x;
    rig.run.player.z = second.z;
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Throw);
    assert_eq!(rig.run.ordnance, Ordnance::Locked);
    assert_eq!(rig.log.count("beaconDrop"), 2);
}

#[test]
fn the_aim_can_change_until_release_and_only_the_live_slot_commits() {
    let mut rig = yard();
    assert_eq!(rig.run.available_support(), [false, true, true, true]);
    rig.command(Command::SelectGatling);
    assert_eq!(rig.run.support.selected, 0);
    rig.command(Command::SelectStrike);
    rig.tick(IDLE);
    rig.command(Command::SelectSupply);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.support.selected, SUPPLY);
    assert_eq!(rig.run.ordnance, Ordnance::Ready);
    assert_eq!(rig.run.support.strikes, 2);
    assert_eq!(rig.run.cooldowns(), [0.; 4]);
    let frame = parse(&rig.run.state_json()).unwrap();
    let hud = frame.get("support").unwrap();
    assert_eq!(hud.get("selected"), Some(&Value::Number(2.)));
    assert_eq!(hud.get("target").unwrap().get("z").unwrap().number(), Some(-109.));
    assert_eq!(hud.get("flight"), Some(&Value::Null));
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.cooldowns(), [0., 18., 0., 0.]);
    rig.ticks(39, IDLE);
    assert!(rig.run.thrown.is_none());
    rig.paused_tick(Command::CancelOrbital);
    rig.run.player.yaw = core::f64::consts::FRAC_PI_2;
    rig.tick(IDLE);
    let thrown = rig.run.thrown.unwrap();
    assert!((thrown.x - 20.).abs() < 0.001);
    assert_eq!(rig.run.support.flight.unwrap().slot, SUPPLY);
    rig.run.player.yaw = 0.;
    rig.ticks(43, IDLE);
    assert_eq!(rig.log.count("beaconLock"), 0);
    rig.tick(IDLE);
    assert_eq!(rig.log.count("beaconLock"), 1);
    for command in [Command::SelectStrike, Command::Frag, Command::Ordnance, Command::CancelOrbital] {
        rig.command(command);
    }
    assert!(!rig.run.live_frag());
    assert_eq!(rig.run.available_support(), [false; 4]);
    rig.ticks(59, IDLE);
    assert_eq!(rig.run.thrown, Some(thrown));
    assert!(rig.run.support.supplies.is_none());
    rig.tick(IDLE);
    assert!(rig.run.thrown.is_none() && rig.run.support.flight.is_none());
    assert_eq!(rig.run.support.supplies, Some([thrown.x, thrown.z]));
    assert_eq!(rig.run.ordnance, Ordnance::Spent);
    assert_eq!(rig.run.step, Step::Pad);
    assert_eq!(rig.run.support.strikes, 2);
    assert_eq!(rig.log.count("beaconDrop"), 1);
    let told_near = |rig: &Rig| {
        let state = parse(&rig.run.state_json()).expect("state");
        let near = state.get("support").and_then(|support| support.get("crate")?.get("near"));
        assert!(matches!(near, Some(Value::Bool(_))), "the state tells whether the crate is in reach");
        near == Some(&Value::Bool(true))
    };
    assert!(!told_near(&rig));
    rig.command(Command::Use);
    assert!(rig.run.support.supplies.is_some(), "collected across the yard");
    rig.run.frags = 0;
    rig.run.player.hp = 27.;
    rig.run.player.x = thrown.x;
    rig.run.player.z = thrown.z + 2.81;
    assert!(!told_near(&rig));
    rig.command(Command::Use);
    assert!(rig.run.support.supplies.is_some(), "collected from out of reach");
    rig.run.player.z = thrown.z + 2.79;
    assert!(told_near(&rig));
    rig.command(Command::Use);
    rig.command(Command::Use);
    assert_eq!(rig.run.player.hp, 67.);
    assert_eq!(rig.run.frags, 2);
    assert!(rig.run.support.supplies.is_none());
    rig.ticks(935, IDLE);
    assert!(!rig.run.available_support()[1]);
    rig.tick(IDLE);
    assert!(rig.run.available_support()[1]);
}

#[test]
fn a_kinetic_call_hits_once_inside_the_telegraph_and_cuts_the_actual_yard() {
    let mut rig = yard();
    rig.run.player.x = 16.;
    rig.run.player.z = -90.;
    assert!(rig.run.cover_at(16., -108.) > 0.);
    call(&mut rig, Command::SelectStrike);
    assert_eq!(rig.run.support.strikes, 1);
    assert_eq!(rig.run.cooldowns(), [0., 0., 20., 0.]);
    rig.ticks(143, IDLE);
    let target = rig.run.thrown.unwrap();
    assert_eq!((target.x, target.z), (16., -110.));
    assert_eq!(rig.run.crater_depth(target.x, target.z), 0.);
    rig.run.spawn(Kind::Skitter, target.x, target.z + STRIKE_RADIUS - 0.01, 0.);
    rig.run.spawn(Kind::Husk, target.x, target.z - STRIKE_RADIUS - 0.01, 0.);
    rig.run.spawn(Kind::Husk, target.x, target.z, 1.);
    rig.run.player.z = target.z + 4.;
    rig.tick(IDLE);
    assert_eq!(rig.run.kills, 1);
    assert_eq!(rig.run.host[0].hp, 0.);
    assert_eq!(rig.log.damage, [(rig.run.host[0].id, 48., "kill")]);
    assert!(rig.run.host[1].hp > 0. && rig.run.host[2].hp > 0.);
    assert_eq!(rig.run.player.hp, 67.);
    assert_eq!(rig.run.cover_at(16., -108.), 0.);
    assert!(rig.run.crater_depth(target.x, target.z) > 0.5);
    assert_eq!(rig.run.support.impact.unwrap().slot, STRIKE);
    rig.run.host.clear();
    rig.ticks(75, IDLE);
    assert!(rig.run.support.impact.is_none());
    rig.command(Command::SelectStrike);
    assert_eq!(rig.run.support.selected, 0);
    rig.ticks(981, IDLE);
    call(&mut rig, Command::SelectStrike);
    rig.ticks(1200, IDLE);
    assert_eq!(rig.run.support.strikes, 0);
    assert!(!rig.run.available_support()[2]);
    assert_eq!(rig.log.count("beaconDrop"), 2);
    assert_eq!(rig.log.count("fragBurst"), 2);
}

#[test]
fn surface_clocks_cross_the_relay_without_rewinding_or_changing_the_story() {
    let mut rig = yard();
    call(&mut rig, Command::SelectSupply);
    rig.ticks(25, IDLE);
    rig.enter(Step::Siege);
    assert_eq!(rig.run.action, Action::Throw);
    rig.ticks(119, IDLE);
    assert_eq!(rig.run.step, Step::Siege);
    assert!(rig.run.support.supplies.is_some());
    rig.run.age = 22.8;
    call(&mut rig, Command::SelectStrike);
    rig.ticks(144, IDLE);
    assert_eq!(rig.run.step, Step::Strafe);
    assert_eq!(rig.log.count("beaconDrop"), 2);
    assert_eq!(rig.run.available_support(), [false; 4]);
    rig.start(Step::Pad);
    assert_eq!(rig.run.support, mission::support::Support::default());
    assert!(rig.run.thrown.is_none());
}

#[test]
fn a_supply_drop_lands_clear_of_cover_and_takes_priority_over_the_ground_relay() {
    let mut rig = yard();
    rig.run.player.x = 16.;
    rig.run.player.z = -90.;
    rig.run.player.pitch = libm::asin(-2. / 24.);
    assert!(rig.run.cover_at(16., -108.) > 0.);
    call(&mut rig, Command::SelectSupply);
    rig.ticks(144, IDLE);
    let [x, z] = rig.run.support.supplies.unwrap();
    assert_eq!(x, 16.);
    assert!((-107.1..-106.5).contains(&z));
    assert_eq!(rig.run.cover_at(x, z), 0.);

    let mut rig = yard();
    rig.run.player.x = -36.;
    rig.run.player.z = -94.;
    rig.run.route.alerted = [true; 2];
    call(&mut rig, Command::SelectSupply);
    rig.ticks(1080, IDLE);
    assert_eq!(rig.run.support.supplies, Some([-36., -114.]));
    assert_eq!(rig.run.cooldowns()[1], 0.);
    assert!(!rig.run.available_support()[1], "an unclaimed crate still occupies this slot");
    rig.run.player.z = -114.;
    rig.command(Command::Use);
    assert!(rig.run.available_support()[1]);
    assert_eq!(rig.run.route.linked, [false; 2]);
    rig.command(Command::Use);
    assert_eq!(rig.run.route.linked, [true, false]);
}

#[test]
fn a_primed_frag_blocks_selection_and_a_locked_strike_cannot_be_redirected_or_refunded() {
    let mut rig = yard();
    rig.command(Command::Frag);
    rig.command(Command::SelectStrike);
    assert_eq!(rig.run.support.selected, 0);
    rig.ticks(184, IDLE);
    rig.run.route.alerted = [true; 2];
    rig.run.player.x = 42.;
    rig.run.player.z = -138.;
    rig.run.player.pitch = 0.8;
    rig.run.player.yaw = core::f64::consts::FRAC_PI_4;
    call(&mut rig, Command::SelectStrike);
    rig.ticks(84, IDLE);
    let cast = rig.run.thrown.unwrap();
    assert!((43.8..=44.).contains(&cast.x) && cast.z >= -141.);
    rig.command(Command::CancelOrbital);
    rig.run.player.x = 30.;
    rig.run.player.z = -121.;
    rig.tick(IDLE);
    assert_eq!(rig.run.support.strikes, 1);
    assert_eq!(rig.run.thrown.unwrap(), cast);
    rig.ticks(59, IDLE);
    assert_eq!(rig.run.player.hp, 100.);
    assert_eq!(rig.run.support.impact.unwrap().x, cast.x);
}

#[test]
fn boost_requires_a_live_relay_until_cast_then_fits_the_callers_suit_only_once() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Breach);
    rig.run.host.clear();
    rig.run.player.x = -6.;
    rig.run.player.z = RELAY[1];
    assert_eq!(rig.run.available_support(), [false, false, false, true]);
    rig.command(Command::SelectBoost);
    rig.command(Command::Ordnance);
    assert!(rig.run.support.flight.is_none());
    assert_eq!(rig.run.support.selected, BOOST);
    rig.run.player.x = -16.;
    rig.tick(IDLE);
    assert_eq!(rig.run.support.selected, 0);
    assert_eq!(rig.run.ordnance, Ordnance::Locked);
    rig.run.player.x = -6.;
    call(&mut rig, Command::SelectBoost);
    rig.run.player.x = -16.;
    rig.ticks(40, IDLE);
    let beacon = rig.run.thrown.unwrap();
    assert_eq!([beacon.x, beacon.z], RELAY);
    rig.ticks(103, IDLE);
    assert!(!rig.run.profile.boost_pack);
    rig.tick(IDLE);
    assert!(rig.run.profile.boost_pack);
    assert_eq!(rig.run.support.impact.unwrap().slot, BOOST);
    assert!(rig.run.support.supplies.is_none() && rig.run.thrown.is_none());
    assert_eq!(rig.run.support.strikes, 2);
    assert_eq!(rig.log.count("fragBurst"), 0);
    rig.run.player.x = -6.;
    rig.command(Command::SelectBoost);
    assert_eq!(rig.run.support.selected, 0);
    assert_eq!(rig.log.count("beaconDrop"), 1);
}

#[test]
fn surface_support_fits_a_missed_pack_without_spending_ammunition_or_a_strike() {
    let mut rig = yard();
    call(&mut rig, Command::SelectBoost);
    rig.ticks(144, IDLE);
    assert!(rig.run.profile.boost_pack);
    assert_eq!(rig.run.support.impact.unwrap().slot, BOOST);
    assert_eq!(rig.run.available_support(), [false, true, true, false]);
    assert_eq!(rig.run.support.strikes, 2);
    assert!(rig.run.support.supplies.is_none());
    assert_eq!(rig.log.count("fragBurst"), 0);
    rig.start(Step::Pad);
    assert!(!rig.run.available_support()[3]);
}

#[test]
fn even_a_single_tick_supply_shortcut_takes_the_reload_before_it_can_finish() {
    let mut rig = yard();
    rig.run.action = Action::Reload;
    rig.run.act = 8.;
    rig.command(Command::SelectSupply);
    assert_eq!(rig.run.support.selected, SUPPLY);
    assert_eq!(rig.run.action, Action::Orbitals);
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.action, Action::Throw);
    assert_eq!(rig.run.support.flight.unwrap().slot, SUPPLY);
    assert_eq!(rig.run.cooldowns(), [0., 18., 0., 0.]);
}
