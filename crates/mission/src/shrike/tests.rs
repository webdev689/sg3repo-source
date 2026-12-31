use super::*;
use crate::Options;
use crate::land::field;
use crate::operation::Operation;
use crate::rank::Rank;
use crate::tables::Kind;

const DT: f64 = 1. / 60.;

fn field(morph: u8) -> Run {
    let mut ground = field::land(&[]);
    let operation = Operation::read(&field::orders(1), &mut ground).expect("orders");
    let mut run = Run::at_title(None, Options::default(), 731);
    run.deploy(ground, operation);
    run.host.clear();
    run.player.x = 0.;
    run.player.z = 110.;
    run.player.motion.height = 12.;
    run.player.y = 13.61;
    run.player.yaw = 0.;
    let i = run.hatch(Kind::Skitter, Rank::Minor, 0., 98., 0.);
    run.host[i].shrike = Some(Shrike::new(morph));
    run.promote(i, Rank::Minor);
    run
}

fn advance(run: &mut Run, ticks: usize) {
    for _ in 0..ticks {
        run.t += DT;
        run.pursue(DT)
    }
}

fn wing(run: &Run) -> Shrike {
    run.host[0].shrike.expect("wing")
}

fn until(run: &mut Run, phase: Phase) {
    for _ in 0..420 {
        if wing(run).phase == phase {
            return;
        }
        advance(run, 1);
    }
    panic!("missed {phase:?} at {:?}, lift {} hp {}", wing(run), run.host[0].lift, run.player.hp);
}

#[test]
fn all_three_fly_brake_and_hit_once_in_a_reproducible_pass() {
    for morph in 0..3 {
        let mut run = field(morph);
        let mut repeat = run.clone();
        let hp = run.player.hp;
        assert_eq!(run.host[0].full, wing(&run).health());
        until(&mut run, Phase::Charge);
        assert!(run.host[0].lift > 13.65);
        let anchor = (run.host[0].x, run.host[0].lift, run.host[0].z);
        assert!(run.state_json().contains("\"shrike\":{"));
        until(&mut run, Phase::Fire);
        assert_eq!(run.player.hp, hp);
        assert_eq!((run.host[0].x, run.host[0].lift, run.host[0].z), anchor);
        advance(&mut run, 2);
        assert_eq!(run.player.hp, hp, "bolt has travel time");
        until(&mut run, Phase::Recover);
        until(&mut repeat, Phase::Recover);
        assert_eq!(run.state_json(), repeat.state_json());
        let damage = wing(&run).strain().harm;
        assert_eq!(hp - run.player.hp, damage);
        advance(&mut run, 70);
        assert_eq!(hp - run.player.hp, damage);
    }
}

#[test]
fn a_late_dodge_a_wound_and_new_cover_each_stop_a_shot() {
    let mut run = field(1);
    let hp = run.player.hp;
    until(&mut run, Phase::Charge);
    let mut struck = run.clone();
    struck.lattice_hit(0, 0.25, [0., 15., 98.]);
    assert_eq!(wing(&struck).phase, Phase::Stun);
    advance(&mut struck, 90);
    assert_eq!(struck.player.hp, hp);
    while wing(&run).progress < LOCK {
        advance(&mut run, 1);
    }
    let mark = wing(&run).aim;
    let mut covered = run.clone();
    run.player.x += 4.;
    until(&mut run, Phase::Fire);
    assert_eq!(mark, wing(&run).aim);
    until(&mut run, Phase::Recover);
    assert_eq!(run.player.hp, hp);
    until(&mut covered, Phase::Fire);
    let mut wall = field::land(&[(0, [0., 12., 104.], [40., 14., 1.], 0.)]);
    // The replacement ground must have the same route data as a deployed field.
    let _orders = Operation::read(&field::orders(1), &mut wall).expect("screened field");
    covered.land = Some(wall.into());
    until(&mut covered, Phase::Recover);
    assert_eq!(covered.player.hp, hp);
}

#[test]
fn the_torso_is_airborne_and_the_mark_lands_once() {
    let mut run = field(2);
    until(&mut run, Phase::Charge);
    let body = &run.host[0];
    let far = hypot(&[body.x - run.player.x, body.z - run.player.z]);
    run.player.yaw = libm::atan2(body.x - run.player.x, run.player.z - body.z);
    run.player.pitch = libm::atan2(body.lift + CORE - run.player.y, far);
    assert!(run.target(body).is_some());
    run.player.pitch = libm::atan2(12.35 - run.player.y, far);
    assert!(run.target(body).is_none());
    let marks = run.marks.len();
    run.kill(0);
    assert_eq!(wing(&run).phase, Phase::Death);
    assert_eq!(run.marks.len(), marks);
    advance(&mut run, 5);
    assert!(run.host[0].lift > 12. && wing(&run).progress < 1.);
    advance(&mut run, 85);
    assert_eq!(run.host[0].lift, 12.);
    assert_eq!(wing(&run).progress, 1.);
    assert_eq!(run.marks.len(), marks + 1);
    assert_eq!(run.marks.last().expect("blood").level, 0.);
    assert_eq!(run.player.hp, 100.);
}

#[test]
fn low_cover_is_clearable_but_occupied_airspace_is_solid() {
    let mut run = field(0);
    run.land = Some(field::land(&[(0, [0., 12., 96.], [3., 2., 4.], 0.)]).into());
    assert!(!open(&run, [0., 12.2, 96.]));
    assert!(open(&run, [0., 14.3, 96.]));
    assert!(!open(&run, [0., 11., 82.]));
}

#[test]
fn bolts_strike_a_ridden_hull_but_do_not_home_after_lock() {
    use crate::vehicle::{Vehicle, arms::Arms, roam::Roam, seats::Chair};
    let base = field(0);
    for arms in [Arms::Roof, Arms::Machine, Arms::Cannon] {
        let mut run = base.clone();
        let mut car = Vehicle::new(800, arms.frame(), None, [0., 12., 110.], 0.);
        car.roam = Some(Roam::new(arms, 0));
        let hp = car.hp;
        run.vehicles.push(car);
        run.climb_in(800, Chair::Wheel);
        assert!(!open(&run, [0., 12.4, 110.]));
        until(&mut run, Phase::Fire);
        let mut dodge = run.clone();
        dodge.vehicles.iter_mut().find(|vehicle| vehicle.id == 800).expect("ridden hull").x += 12.;
        until(&mut run, Phase::Recover);
        until(&mut dodge, Phase::Recover);
        assert!(run.vehicle(800).expect("hit").hp < hp);
        assert_eq!(run.player.hp, base.player.hp);
        assert_eq!(dodge.vehicle(800).expect("miss").hp, hp);
    }
}

#[test]
fn a_shrike_below_a_bridge_can_fire_and_falls_to_the_lower_floor() {
    let mut run = field(0);
    let mut ground = field::land(&[(8, [0., 18., 98.], [10., 0.6, 12.], 0.)]);
    let _orders = Operation::read(&field::orders(1), &mut ground).expect("bridge");
    run.land = Some(ground.into());
    run.host[0].lift = 15.;
    run.host[0].cool = 0.;
    assert!(run.footing(0., 98.) > 17.);
    assert!(open(&run, [0., 15., 98.]));
    advance(&mut run, 1);
    assert_eq!(wing(&run).phase, Phase::Charge);
    run.kill(0);
    advance(&mut run, 80);
    assert_eq!(run.host[0].lift, 12.);
    assert_eq!(run.marks.last().expect("underpass").level, 12. - run.footing(0., 98.));
    assert_eq!(wing(&run).progress, 1.);
}
