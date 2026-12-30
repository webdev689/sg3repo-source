use super::*;
use crate::events::Event;
use crate::tables::{Gun, Step};
use crate::tick::DT;
use crate::{Options, Profile};

fn chased(frame: Frame, options: Options) -> (Run, u32) {
    let mut run = Run::new(Profile::new_file(), None, options, 7);
    run.profile.starter = Some(Gun::Crimson);
    run.start(Step::Chase);
    run.join_chase(frame, Some(Gun::Dorset), 24., 0.);
    let id = run.vehicles.last().unwrap().id;
    (run, id)
}

fn hit(run: &mut Run, id: u32, high: f64) -> f64 {
    let mut chase = run.pursuit.take().unwrap();
    let car = *run.vehicle(id).unwrap();
    run.hit_chaser(&mut chase, id, Contact { at: 10., along: 1., high }, [car.x, car.y + high, car.z]);
    run.pursuit = Some(chase);
    car.hp - run.vehicle(id).map_or(0., |car| car.hp)
}

fn duty(run: &mut Run, duty: Duty) {
    run.pursuit.as_mut().unwrap().raiders[0].turn(duty);
}

fn now(run: &Run) -> Duty {
    run.pursuit.as_ref().unwrap().raiders[0].duty
}

#[test]
fn a_low_round_bites_deeper_and_a_far_one_less() {
    let (mut run, id) = chased(Frame::Panther, Options::default());
    let (body, wheels) = (hit(&mut run, id, 1.2), hit(&mut run, id, 0.4));
    assert!((body - ROUND).abs() < 1e-6 && (wheels - ROUND * LOW_BLOW).abs() < 1e-6, "{body}, {wheels}");
    let car = run.car(id).unwrap();
    car.z += 80.;
    assert!(hit(&mut run, id, 1.2) < ROUND * 0.7);
}

#[test]
fn story_gives_clean_hits_more_bite_but_keeps_the_tanks_armour() {
    let story = Options { story: true, ..Options::default() };
    let (mut scout, id) = chased(Frame::Panther, story);
    assert!((hit(&mut scout, id, 1.2) - 2. * ROUND).abs() < 1e-6);
    let (mut tank, id) = chased(Frame::Meerkat, story);
    let (mut normal, other) = chased(Frame::Meerkat, Options::default());
    assert_eq!(hit(&mut tank, id, 0.8), hit(&mut normal, other, 0.8));
    duty(&mut tank, Duty::Open);
    assert!((hit(&mut tank, id, 0.8) - 2. * ROUND).abs() < 1e-6);
}

#[test]
fn a_tank_shrugs_rounds_off_until_its_breech_opens() {
    let (mut run, id) = chased(Frame::Meerkat, Options::default());
    duty(&mut run, Duty::Hold);
    assert!(hit(&mut run, id, 0.8) < ROUND * 0.3);
    assert_eq!(run.hit_kind, HitKind::Guard);
    duty(&mut run, Duty::Open);
    assert!((hit(&mut run, id, 0.8) - ROUND).abs() < 1e-6);
    assert_eq!(run.hit_kind, HitKind::Hit);
    assert!(hit(&mut run, id, 2.8) > ROUND);
}

#[test]
fn enough_hits_on_its_turret_spoil_the_shot() {
    let (mut run, id) = chased(Frame::Meerkat, Options::default());
    duty(&mut run, Duty::Warn);
    for _ in 0..20 {
        hit(&mut run, id, 0.6);
    }
    assert_eq!(now(&run), Duty::Warn, "its hull is not its gun");
    for _ in 0..5 {
        hit(&mut run, id, Frame::Meerkat.size()[1] + 0.2);
    }
    assert_eq!(now(&run), Duty::Open);
    let hp = run.player.hp;
    for _ in 0..90 {
        run.ride(&Held::default(), DT);
    }
    assert!((run.player.hp - hp).abs() < 1e-9, "a spoiled shot goes wide");
}

#[test]
fn a_chaser_always_warns_before_it_hurts() {
    for (frame, warned) in [(Frame::Panther, 0.9), (Frame::Meerkat, 1.2)] {
        let (mut run, _) = chased(frame, Options::default());
        let mut warning = 0.;
        for _ in 0..60 * 20 {
            let hp = run.player.hp;
            run.t += DT;
            run.ride(&Held::default(), DT);
            if now(&run) == Duty::Warn {
                warning += DT;
            }
            if run.player.hp < hp {
                break;
            }
        }
        assert!(run.player.hp < 100., "{} never hit", frame.name());
        assert!(warning >= warned, "{} warned for {warning} s", frame.name());
    }
}

#[test]
fn no_more_than_two_lay_a_gun_on_the_player_and_one_in_the_story() {
    for (story, most) in [(false, 2), (true, 1)] {
        let (mut run, _) = chased(Frame::Panther, Options { story, ..Options::default() });
        for lane in [-3.4, 3.4, 1.5] {
            run.join_chase(Frame::Panther, Some(Gun::Dorset), 26., lane);
        }
        for _ in 0..60 * 12 {
            run.t += DT;
            run.ride(&Held::default(), DT);
            let laying = run.pursuit.as_ref().unwrap().raiders.iter().filter(|one| one.duty == Duty::Warn).count();
            assert!(laying <= most, "{laying} at once");
        }
    }
}

#[test]
fn the_crew_mend_the_hull_after_a_quiet_moment_and_only_so_far() {
    let (mut run, id) = chased(Frame::Panther, Options::default());
    let mut chase = run.pursuit.take().unwrap();
    run.wreck(&mut chase, id);
    run.batter(&mut chase, [0., 0.], 60.);
    run.pursuit = Some(chase);
    let hurt = run.player.hp;
    let ride = |run: &mut Run, seconds: f64| {
        for _ in 0..(seconds / DT) as u32 {
            run.t += DT;
            run.ride(&Held::default(), DT);
        }
    };
    ride(&mut run, QUIET - 0.2);
    assert!((run.player.hp - hurt).abs() < 1e-9);
    ride(&mut run, 30.);
    assert!((run.player.hp - PATCHED).abs() < 1e-6);
    let share = run.vehicles[0].hp / Frame::Panther.hull();
    assert!((share - PATCHED / 100.).abs() < 1e-6, "one hull, one share");
}

#[test]
fn the_chase_looks_from_the_roof_in_all_directions_and_zooms_in_place() {
    use crate::ordnance::sight::along;
    use crate::vehicle::turret::way;
    let (run, _) = chased(Frame::Panther, Options::default());
    let mut chase = run.pursuit.unwrap();
    let ride = run.vehicles.iter().find(|car| car.id == chase.ride).unwrap();
    let roof = ride.frame.mount().joint[1] + 0.16;
    for (yaw, pitch) in [(0., 0.), (0.6, 0.8), (-3.1, -0.52)] {
        for (zoom, arm) in [(0., 7.2), (0.5, 6.05), (1., 4.9)] {
            for ground in [ride.y, ride.y + roof] {
                let [start, ray] = chase.sights.chase_line(ride, [yaw, pitch], zoom, ground);
                let eye = [ride.x, max(ride.y + roof, ground + 0.55), ride.z];
                assert!(away(eye, chase.sights.eye) < 1e-9);
                assert_eq!(ray, way(yaw, pitch));
                assert!(away(start, along(eye, ray, 1.4)) < 1e-9);
                let origin = chase.sights.chase_range_origin(yaw, pitch);
                assert!(away(origin, along(eye, ray, -arm)) < 1e-9);
            }
        }
    }
}

#[test]
fn the_camera_stays_above_the_road_whatever_the_player_looks_at() {
    let (mut run, _) = chased(Frame::Panther, Options::default());
    for tick in 0..60 * 30 {
        run.t += DT;
        let held = Held {
            turn: libm::sin(f64::from(tick) * 0.01),
            tilt: libm::sin(f64::from(tick) * 0.023),
            aim: tick / 200 % 2 == 0,
            ..Held::default()
        };
        run.ride(&held, DT);
        let chase = run.pursuit.as_ref().unwrap();
        let ride = run.vehicle(chase.ride).unwrap();
        let [x, y, z] = chase.sights.eye;
        assert_eq!([x, z], [ride.x, ride.z]);
        assert_eq!([run.player.x, run.player.y, run.player.z], chase.sights.eye);
        assert!(y >= chase.road.ground(x, z) + 0.55 - 1e-9, "under the road at tick {tick}");
        assert!(chase.sights.eye.iter().chain(&chase.sights.target).all(|value| value.is_finite()));
    }
}

#[test]
fn a_shell_in_the_air_does_no_harm_once_the_tank_is_down() {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
    run.start(Step::Tank);
    while !run.pursuit.as_ref().is_some_and(|chase| chase.shells.iter().any(|shell| shell.home)) {
        run.step_by(DT, &Held::default());
        assert!(!run.dead && run.t < 400., "it never fired");
    }
    let id = run.tank().unwrap().id;
    let mut chase = run.pursuit.take().unwrap();
    run.wreck(&mut chase, id);
    run.pursuit = Some(chase);
    run.step_by(DT, &Held::default());
    let left = run.player.hp;
    for _ in 0..200 {
        run.step_by(DT, &Held::default());
    }
    assert!(run.player.hp >= left && !run.dead);
}

#[test]
fn a_chaser_left_alone_reaches_the_hull_when_it_rams() {
    for (lane, back) in [(-3.4, 26.), (3.4, 26.), (0.4, 39.)] {
        let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
        run.start(Step::Chase);
        run.join_chase(Frame::Panther, Some(Gun::Dorset), back, lane);
        for _ in 0..120 {
            run.t += DT;
            run.ride(&Held::default(), DT);
        }
        duty(&mut run, Duty::Ram);
        run.events.clear();
        let mut took = 0.;
        while !run.events.iter().any(|event| matches!(event, Event::Fx { name: "ram", .. })) {
            run.t += DT;
            took += DT;
            run.ride(&Held::default(), DT);
            assert!(took < raider::RAM, "gave up {took} s in, from {back} m back");
        }
        assert!(took > 1.5, "no time to see it come: {took} s");
    }
}

#[test]
fn chasers_go_round_a_wreck_and_each_other() {
    for falls in 0..3 {
        let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
        run.start(Step::Chase);
        for (back, lane) in [(60., -3.4), (77., 3.4), (94., 0.4)] {
            run.join_chase(Frame::Panther, Some(Gun::Dorset), back, lane);
        }
        for tick in 0..60 * 25 {
            if tick == [120, 400, 700][falls] {
                let mut chase = run.pursuit.take().unwrap();
                let id = chase.raiders[falls].id;
                run.wreck(&mut chase, id);
                run.pursuit = Some(chase);
            }
            run.player.hp = 100.;
            run.t += DT;
            run.ride(&Held::default(), DT);
            for (i, a) in run.vehicles.iter().enumerate().skip(1) {
                for b in &run.vehicles[i + 1..] {
                    let deep = if a.alive() || b.alive() { a.way_out(b) } else { None };
                    let deep = deep.map_or(0., |[x, z]| hypot(&[x, z]));
                    assert!(deep < 0.4, "{deep:.2} m into each other at tick {tick}, wreck {falls}");
                }
            }
        }
    }
}

#[test]
fn the_first_interceptor_closes_at_its_own_road_speed() {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
    run.start(Step::Chase);
    run.join_chase(Frame::Panther, Some(Gun::Dorset), 58., 3.4);
    let mut took = 0.;
    while run.pursuit.as_ref().unwrap().raiders[0].duty == Duty::Close {
        run.t += DT;
        took += DT;
        let before = run.vehicles[1];
        run.ride(&Held::default(), DT);
        let after = run.vehicles[1];
        let speed = hypot(&[after.x - before.x, after.z - before.z]) / DT;
        assert!(speed < 26., "interceptor skipped ahead at {speed} m/s");
        assert!(took < 11., "still on its way after {took} s");
    }
}

#[test]
fn the_ride_is_heard_to_go_up_once_when_its_hull_gives_out() {
    let (mut run, _) = chased(Frame::Panther, Options::default());
    let mut chase = run.pursuit.take().unwrap();
    run.player.hp = 5.;
    run.events.clear();
    run.batter(&mut chase, [0., 0.], 3.);
    let heard = |run: &Run| run.events.iter().filter(|event| matches!(event, Event::Fx { name: "wreck", .. })).count();
    assert_eq!(heard(&run), 0, "still going");
    run.batter(&mut chase, [0., 0.], 3.);
    run.batter(&mut chase, [0., 0.], 3.);
    assert!(run.dead);
    assert_eq!(heard(&run), 1);
}

#[test]
fn the_dot_on_the_glass_follows_the_barrel_on_a_bank() {
    let (mut run, _) = chased(Frame::Panther, Options::default());
    let id = run.pursuit.as_ref().unwrap().ride;
    run.car(id).unwrap().motion.roll = 0.29;
    run.car(id).unwrap().motion.pitch = 0.16;
    let mut chase = run.pursuit.take().unwrap();
    run.gunner(&mut chase, &Held::default(), DT);
    let car = run.vehicle(id).unwrap();
    let [x, y, z] = car.muzzle();
    let mark = chase.lay.unwrap();
    let ray = crate::ordnance::sight::unit_of([mark[0] - x, mark[1] - y, mark[2] - z]);
    assert!(crate::ordnance::sight::dot(ray, car.gun().1) > 0.999999);
}
