use super::*;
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
fn a_tank_shrugs_rounds_off_until_its_breech_opens() {
    let (mut run, id) = chased(Frame::Meerkat, Options::default());
    duty(&mut run, Duty::Hold);
    assert!(hit(&mut run, id, 0.8) < ROUND * 0.25);
    assert_eq!(run.hit_kind, HitKind::Guard);
    duty(&mut run, Duty::Open);
    assert!((hit(&mut run, id, 0.8) - ROUND).abs() < 1e-6);
    assert_eq!(run.hit_kind, HitKind::Hit);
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
        hit(&mut run, id, 1.6);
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
    assert!((run.vehicles[0].hp - PATCHED).abs() < 1e-6, "one hull, one number");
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
        assert!(chase.eye[1] >= chase.road.y(chase.eye[2]) + 0.5, "under the road at tick {tick}");
        assert!(chase.eye.iter().chain(&chase.target).all(|value| value.is_finite()));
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
