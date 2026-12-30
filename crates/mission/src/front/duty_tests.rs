//! A rescued section still has work while waiting for the next command or when the aid budget is spent.
use super::duties::Duty;
use super::tests::{play, stand};
use super::*;
use crate::tick::DT;
use core::f64::consts::PI;

fn jobs(line: &Front, home: usize) -> Vec<Duty> {
    line.details
        .iter()
        .zip(&line.friends)
        .filter(|(detail, man)| detail.home == home && live(man))
        .map(|(detail, _)| detail.watch.duty)
        .collect()
}

#[test]
fn the_last_guard_owns_the_whole_approach_when_the_patrol_leaves() {
    let mut run = play(false, 1, 0);
    let mut line = run.front.take().expect("deployed");
    line.sites[0].state = State::Held;
    line.sites[0].alarm = false;
    line.sites[2].alarm = true;
    run.with_operation(|op, run| line.command(run, op));
    let roles = jobs(&line, 0);
    assert_eq!(roles.iter().filter(|&&role| role == Duty::Respond).count(), 2);
    assert!(roles.contains(&Duty::Sentry) && roles.contains(&Duty::Rear));
    // Lose everyone at home except one of the responders. It must be recalled even under alarm.
    let keep = line.details.iter().position(|detail| detail.home == 0 && detail.route == 2).expect("responder");
    for (index, (detail, man)) in line.details.iter().zip(&mut line.friends).enumerate() {
        if detail.home == 0 && index != keep {
            man.hp = 0.;
        }
    }
    line.sites[0].near = 1;
    run.with_operation(|op, run| line.command(run, op));
    let watch = line.details[keep].watch;
    assert_eq!(jobs(&line, 0), [Duty::Sentry]);
    assert_eq!(line.details[keep].route, 0);
    assert_eq!(watch.arc, PI);
    assert!(gap(watch.station, line.sites[0].at) <= 5.);
    let id = line.details[keep].id;
    assert_ne!(watch.sweep(1., id), watch.sweep(3., id));
    run.front = Some(line);
    assert!(run.state_json().contains(r#""order":"sentry""#));
}

#[test]
fn a_helped_section_has_work_while_waiting_walking_and_after_cover_expires() {
    for defense in [false, true] {
        let mut run = play(defense, 1, 0);
        let mut line = run.front.take().expect("deployed");
        let survivor = line.sites[1].at;
        stand(&mut run, survivor);
        line.act(1);
        run.with_operation(|op, run| line.command(run, op));
        assert_eq!(jobs(&line, 1), [Duty::Rally, Duty::Sentry]);
        line.act(1);
        run.with_operation(|op, run| {
            line.update_sites(run, op);
            line.command(run, op);
        });
        assert_eq!(jobs(&line, 1), [Duty::Guide, Duty::Escort]);
        stand(&mut run, line.exit);
        run.with_operation(|op, run| {
            line.update_sites(run, op);
            line.command(run, op);
        });
        assert_eq!(jobs(&line, 1), [Duty::Regroup, Duty::Regroup]);
        for (detail, man) in line.details.iter().zip(&mut line.friends) {
            if detail.home == 1 {
                [man.x, man.z] = line.exit;
            }
        }
        // Simulate a Defense crew which has already used the one combat intervention.
        if defense {
            line.aid = Aid::Spent;
        }
        run.with_operation(|op, run| {
            line.update_sites(run, op);
            line.command(run, op);
            assert_eq!(jobs(&line, 1), [Duty::Spot, Duty::Spot]);
            op.exit_mut().call();
            line.next_update = line.t;
            line.tick(run, op, DT);
            let role = if defense { Duty::Spot } else { Duty::Cover };
            assert_eq!(jobs(&line, 1), [role, role]);
            line.t += 25.;
            line.tick(run, op, DT);
            assert_eq!(jobs(&line, 1), [Duty::Spot, Duty::Spot]);
            assert_eq!(line.aid, Aid::Spent);
            assert!(!Duty::Spot.armed());
        });
    }
}

#[test]
fn a_section_that_must_hold_its_fire_walks_on_past_an_enemy_in_sight() {
    let mut run = play(false, 1, 0);
    let mut line = run.front.take().expect("deployed");
    let [x, z] = line.sites[1].at;
    stand(&mut run, [x, z]);
    line.act(1);
    line.act(1);
    line.evac = true;
    run.hatch(crate::tables::Kind::Husk, crate::rank::Rank::Minor, x + 12., z, 0.);
    let left = |line: &Front| {
        let own = line.details.iter().zip(&line.friends).filter(|(detail, _)| detail.home == 1);
        own.map(|(_, man)| gap(here(man), line.exit)).collect::<Vec<_>>()
    };
    let before = left(&line);
    for step in 0..(3. / DT) as usize {
        if step % 15 == 0 {
            run.with_operation(|op, run| {
                line.update_sites(run, op);
                line.command(run, op);
            });
        }
        line.t += DT;
        line.walkers(&mut run, DT);
    }
    assert_eq!(jobs(&line, 1), [Duty::Guide, Duty::Escort]);
    assert!(line.details.iter().any(|detail| detail.home == 1 && detail.aim.is_some()), "the enemy was in sight");
    for (before, after) in before.iter().zip(left(&line)) {
        assert!(before - after > 6., "went from {before} to {after} m of the pad");
    }
}

#[test]
fn no_responder_searches_the_abandoned_crossing_after_a_rescue_moves() {
    let mut run = play(false, 1, 0);
    let mut line = run.front.take().expect("deployed");
    for site in &mut line.sites {
        site.alarm = false;
    }
    line.sites[1].alarm = true;
    run.with_operation(|op, run| {
        line.command(run, op);
        assert!(line.details.iter().any(|detail| detail.home != 1 && detail.route == 1));
        line.act(1);
        line.act(1);
        line.command(run, op);
        assert!(line.details.iter().filter(|detail| detail.home != 1).all(|detail| detail.route == detail.home));
        assert!(line.details.iter().filter(|detail| detail.home == 1).all(|detail| detail.route == line.base_count()));
    });
}

#[test]
fn the_remaining_guard_reports_after_reaching_the_pad_of_a_lost_section() {
    let mut run = play(false, 1, 0);
    let mut line = run.front.take().expect("deployed");
    let wounded = line.sites[1].actor.expect("wounded");
    let guard = line.details.iter().position(|detail| detail.home == 1 && detail.id != wounded).expect("wing");
    line.strike_line(&mut run, wounded, 1000.);
    line.t = 3.;
    run.with_operation(|op, run| {
        line.update_sites(run, op);
        line.command(run, op);
        assert_eq!(line.details[guard].watch.duty, Duty::Withdraw);
        assert_eq!(line.details[guard].route, line.base_count());
        [line.friends[guard].x, line.friends[guard].z] = line.exit;
        line.command(run, op);
        assert_eq!(line.details[guard].watch.duty, Duty::Spot);
    });
}

#[test]
fn the_panther_relief_crew_is_visible_until_a_squad_takes_over() {
    use crate::vehicle::seats::Chair;
    for hold in [false, true] {
        let mut run = play(hold, 1, 3);
        let mut line = run.front.take().expect("survey");
        assert!(run.vehicles.is_empty());
        let id = line
            .motors
            .deploy(&mut run, Frame::Panther, line.ours, [[45., 100.], [45., -60.]], |_| true, false)
            .expect("mobile relief");
        run.front = Some(line);
        assert!(run.state_json().contains(r#""crew":3,"#));
        run.climb_in(id, Chair::Right);
        assert!(run.state_json().contains(r#""crew":8,"#));
        run.leave_gun();
        assert!(run.state_json().contains(r#""crew":3,"#));
        run.car(id).expect("Panther").hp = 0.;
        assert!(run.state_json().contains(r#""crew":0,"#));
    }
}
