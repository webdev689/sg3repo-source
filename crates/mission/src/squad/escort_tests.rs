//! One parked call and one free recruit, with the commander aiming at the back of the hull.
use super::{Kits, Order, Run, apart};
use crate::land::field;
use crate::operation::Operation;
use crate::tables::Kind;
use crate::tick::DT;
use crate::vehicle::{Vehicle, arms::Arms, crash::Ground, roam::Roam, seats::Chair};
use crate::{Command, Options};

const CAR: u32 = 987;

fn crew(arms: Arms, count: usize) -> Run {
    let mut run = Run::at_title(None, Options::default(), 1);
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("a sortie");
    run.deploy(land, sortie);
    run.muster(&Kits { mates: field::kits(count), ..Kits::default() });
    (run.player.yaw, run.player.pitch, run.aim) = (0., -0.08, 1.);
    let mut car = Vehicle::new(CAR, arms.frame(), None, [0., 12., 144.], 0.);
    car.roam = Some(Roam::new(arms, run.seat));
    car.rest(&Ground::about(&run, &car));
    run.vehicles.push(car);
    for (mate, side) in run.squad.as_mut().expect("a squad").mates.iter_mut().zip([1., -1.]) {
        (mate.body.x, mate.body.z) = (side * (car.frame.size()[0] + 0.8), car.z);
    }
    run
}

fn step(run: &mut Run, ticks: u32) {
    for _ in 0..ticks {
        run.t += DT;
        run.tick_squad(false, DT);
        run.advance_motors(DT);
        run.fly_rounds(DT);
        run.works.noises.clear();
    }
}

fn assigned(run: &Run) -> bool {
    run.squad.as_ref().expect("a squad").mates[0].escort.is_some()
}

#[test]
fn only_an_aimed_regroup_at_an_available_call_assigns_a_driver() {
    let run = crew(Arms::Machine, 1);
    let rejected: [fn(&mut Run); 6] = [
        |run| run.aim = 0.,
        |run| run.player.yaw = 1.,
        |run| run.vehicles[0].fielded = true,
        |run| run.vehicles[0].roam = Some(Roam::new(Arms::Machine, 1)),
        |run| run.vehicles[0].motion.speed = 4.,
        |run| run.vehicles[0].hp = 0.,
    ];
    for (index, change) in rejected.into_iter().enumerate() {
        let mut other = run.clone();
        change(&mut other);
        assert!(other.squad_command(Command::Regroup));
        assert!(!assigned(&other), "case {index}");
    }
    let mut pending = run;
    assert!(pending.squad_command(Command::Regroup));
    assert!(assigned(&pending));
    let mut without = pending.clone();
    without.squad.as_mut().expect("a squad").mates[0].escort = None;
    assert_ne!(pending.fingerprint(), without.fingerprint());
    pending.t += 16.;
    step(&mut pending, 1);
    assert!(!assigned(&pending));
}

#[test]
fn the_named_driver_boards_moves_once_per_tick_and_leaves_on_follow() {
    for arms in [Arms::Rack, Arms::Launcher, Arms::Repeater] {
        let mut run = crew(arms, 1);
        run.squad_command(Command::Regroup);
        step(&mut run, 12);
        assert_eq!(run.riders().next(), Some((1, CAR, Chair::Wheel)), "{arms:?}");
        run.player.z = 80.;
        step(&mut run, 300);
        let car = run.vehicle(CAR).expect("a call");
        assert!(car.z < 139., "{arms:?} at {}", car.z);
        assert!((car.roam.expect("drive").age() - run.t).abs() < 0.001);
        run.squad_command(Command::Follow);
        step(&mut run, 360);
        assert!(!assigned(&run));
        assert!(run.riders().next().is_none());
        assert!(run.vehicle(CAR).expect("parked").stands_by());
    }
}

#[test]
fn the_commander_can_claim_the_drivers_seat() {
    for arms in [Arms::Roof, Arms::Rack, Arms::Cannon, Arms::Salvo] {
        let mut run = crew(arms, 1);
        run.squad_command(Command::Regroup);
        step(&mut run, 12);
        assert_eq!(run.riders().next(), Some((1, CAR, Chair::Wheel)), "{arms:?}");
        (run.player.x, run.player.z) = (-arms.frame().size()[0] - 0.7, 144.);
        for _ in 0..120 {
            if run.riding() {
                break;
            }
            run.work_door(true, DT);
            step(&mut run, 1);
        }
        assert!(run.riding(), "{arms:?}");
        assert!(!assigned(&run));
        assert!(!run.riders().any(|(_, _, chair)| chair == Chair::Wheel));
        if matches!(arms, Arms::Roof | Arms::Rack) {
            // In the supply variant the same seat is a passenger seat.
            assert_eq!(run.riders().next(), Some((1, CAR, Chair::Gun)));
            assert_eq!(Chair::Gun.guns(run.vehicle(CAR).expect("call")), arms == Arms::Roof);
        }
    }
}

#[test]
fn a_second_recruit_runs_the_roof_but_never_shoots_from_a_rack() {
    for arms in [Arms::Roof, Arms::Rack] {
        let mut run = crew(arms, 2);
        run.squad_command(Command::Regroup);
        step(&mut run, 12);
        assert_eq!(run.riders().next(), Some((1, CAR, Chair::Wheel)));
        let expected = (arms == Arms::Roof).then_some((2, CAR, Chair::Gun));
        assert_eq!(run.riders().nth(1), expected);
        let state = run.state_json();
        assert!(state.contains(r#""aboard":987,"chair":"wheel""#));
        assert_eq!(state.contains(r#""aboard":987,"chair":"gun""#), expected.is_some());
        run.player.x = 10.;
        let index = run.spawn(Kind::Husk, 0., 117., 0.);
        let foe = &mut run.host[index];
        (foe.hp, foe.full, foe.t, foe.appearance) = (1e6, 1e6, 1., 1.);
        step(&mut run, 180);
        assert_eq!(run.riders().nth(1), expected);
        assert_eq!(run.vehicle(CAR).expect("call").turret.spent > 0, arms == Arms::Roof);
        run.squad_command(Command::HoldPosition);
        step(&mut run, 24);
        assert!(run.riders().next().is_none());
    }
}

#[test]
fn the_solo_pilot_uses_the_called_gun_once_per_tick() {
    for arms in
        [Arms::Cannon, Arms::Autocannon, Arms::Launcher, Arms::Machine, Arms::Repeater, Arms::Siege, Arms::Salvo]
    {
        let mut run = crew(arms, 1);
        run.squad_command(Command::Regroup);
        step(&mut run, 12);
        run.vehicles[0].turret.wait = 1.;
        step(&mut run, 1);
        assert!((run.vehicles[0].turret.wait - (1. - DT)).abs() < 0.001);
        let index = run.spawn(Kind::Husk, 0., 117., 0.);
        step(&mut run, 540);
        assert!(run.vehicles[0].turret.spent > 0, "{arms:?} never fired");
        assert!(run.host[index].hp <= 0., "{arms:?} missed");
    }
}

#[test]
fn a_driver_told_to_move_and_hold_goes_there_and_one_told_to_hold_stays_by_the_hull() {
    let mut run = crew(Arms::Machine, 1);
    run.squad_command(Command::Regroup);
    step(&mut run, 12);
    assert!(run.riders().next().is_some());
    let mate = |run: &Run| run.squad.as_ref().expect("a squad").mates[0].clone();

    let mut sent = run.clone();
    (sent.player.yaw, sent.player.pitch) = (1.5, -0.12);
    sent.squad_command(Command::MoveHold);
    let Order::Hold(post) = mate(&sent).order else { panic!("no post") };
    step(&mut sent, 420);
    assert_eq!(mate(&sent).order, Order::Hold(post));
    assert!(apart(mate(&sent).at(), [post[0], post[2]]) < 2., "{post:?} {:?}", mate(&sent).at());

    // The hull rolls on before it lets them out. They hold where they step down, not where they were told.
    run.squad_command(Command::HoldPosition);
    (run.vehicles[0].motion.speed, run.vehicles[0].z) = (8., 124.);
    run.tick_squad(false, DT);
    assert!(run.riders().next().is_some());
    run.vehicles[0].motion.speed = 0.;
    run.tick_squad(false, DT);
    let Order::Hold([x, _, z]) = mate(&run).order else { panic!("no place held") };
    let gap = run.vehicles[0].gap(x, z);
    assert!(gap > 0. && gap < 3., "{gap}");
}

#[test]
fn a_visiting_driver_neither_accepts_the_wheel_nor_follows_the_player_aboard() {
    let mut run = crew(Arms::Roof, 1);
    run.squad.as_mut().expect("team").mates[0].soldier.role = Some(crate::soldier::Role::Engineer);
    run.squad_command(Command::Regroup);
    assert!(!assigned(&run));
    run.take_gun(CAR);
    assert!(run.lift_for(0).is_none());
    run.squad.as_mut().expect("team").mates[0].soldier.role = None;
    assert!(run.lift_for(0).is_some());
}
