//! Two sides on the same patch of elevated ground. The calls themselves go through the real strike clock.
use super::*;
use crate::conquest::March;
use crate::conquest::tests::{begun, change, conquest, stand};
use crate::ordnance::Caller;
use crate::rank::Rank;
use crate::vehicle::{Frame, Vehicle};

impl Conquest {
    /// Keep a test of one weapon free of orbital fire from either army.
    pub(in crate::conquest) fn radio_silence(&mut self) {
        self.battery.scan = [f64::INFINITY; 2];
        self.battery.pending = [None; 2];
    }
}

fn section(side: Side) -> Run {
    let mut run = begun();
    stand(&mut run, [-100., 310.]);
    change(&mut run, |fight, run| {
        run.host.clear();
        fight.friends.clear();
        fight.t = 23.;
        for (owner, x, z) in [(side, 0., 330.), (side.other(), 0., 301.), (side.other(), 1., 302.)] {
            let i = run.enlist(Class::Scout, Rank::Minor, x, z, 0.);
            let mut man = run.host.remove(i);
            man.march = Some(March::new(owner, 0, man.id));
            man.status = Status::Idle;
            man.t = 5.;
            man.lift = run.grade(x, z);
            if owner == Side::Ours {
                fight.friends.push(man);
            } else {
                run.host.push(man);
            }
        }
    });
    run
}

fn signal(run: &mut Run) {
    change(run, |fight, run| {
        fight.direct_fire(run);
        fight.t += MARK + 0.01;
        fight.direct_fire(run);
    });
}

fn wait(run: &mut Run, ticks: u32) {
    for _ in 0..ticks {
        run.t += crate::tick::DT;
        run.advance_works(crate::tick::DT);
    }
}

#[test]
fn both_armies_signal_then_hit_only_the_opposition_without_player_credit() {
    for side in Side::BOTH {
        let mut run = section(side);
        let calls = run.support.calls;
        let kills = (run.kills, run.unconfirmed_kills);
        signal(&mut run);
        let [shot] = run.works.strikes.as_slice() else { panic!("one call for {side:?}") };
        assert_eq!(shot.piece, ARTILLERY);
        assert!(matches!(shot.by, Caller::Observer(by, _) if by == side));
        assert!(run.state_json().contains("\"anothers\":true"));
        assert!(run.state_json().contains("\"observer\""));
        assert!(run.state_json().contains("\"bomber\""), "the observer flies the same Fletcher");
        assert!(conquest(&run).incoming(side.other(), [0., 301.]).is_some());
        assert!(conquest(&run).incoming(side, [0., 301.]).is_none());
        wait(&mut run, 193);
        assert_eq!(conquest(&run).soldiers(&run, side.other()).count(), 2);
        wait(&mut run, 15);
        assert_eq!(conquest(&run).soldiers(&run, side.other()).count(), 0);
        assert_eq!(conquest(&run).soldiers(&run, side).count(), 1);
        assert_eq!(run.support.calls, calls);
        assert_eq!((run.kills, run.unconfirmed_kills), kills);
        assert!(!run.damage.craters().is_empty());
        wait(&mut run, 260);
        assert!(run.works.strikes.is_empty());
    }
}

#[test]
fn suppression_losing_the_observer_and_friendlies_crossing_cancel_the_lock() {
    for reason in 0..3 {
        let mut run = section(Side::Theirs);
        change(&mut run, |fight, run| {
            fight.direct_fire(run);
            assert!(fight.battery.pending[1].is_some());
            if reason == 0 {
                run.host[0].rifle.as_mut().expect("rifleman").suppressed = 0.5;
            } else if reason == 1 {
                run.host[0].hp = 0.;
            } else {
                let mut friend = run.host[0].clone();
                friend.id = 12345;
                friend.z = 304.;
                run.host.push(friend);
            }
            fight.t += 1.;
            fight.direct_fire(run);
            assert_eq!(fight.battery.ready[1], [0.; 3]);
        });
        assert!(run.works.strikes.is_empty());
    }
}

#[test]
fn the_radio_rearms_and_a_win_ends_new_calls() {
    let mut run = section(Side::Ours);
    signal(&mut run);
    change(&mut run, |fight, run| {
        assert!(fight.spot(run, Side::Ours).is_none());
        fight.t += 90.;
        assert!(fight.spot(run, Side::Ours).is_some());
        fight.won = Some(fight.t);
    });
    signal(&mut run);
    assert_eq!(run.works.strikes.len(), 1);
}

#[test]
fn the_rail_is_on_the_mark_and_a_driver_can_escape_it() {
    for escaped in [true, false] {
        let mut run = section(Side::Theirs);
        let car = Vehicle::new(1001, Frame::Panther, None, [0., run.grade(0., 306.), 306.], 0.);
        run.vehicles.push(car);
        signal(&mut run);
        assert_eq!(run.works.strikes[0].piece, RAILCANNON);
        if escaped {
            run.vehicles[0].x += 20.;
        }
        wait(&mut run, 165);
        assert_eq!(run.vehicles[0].hp == car.full, escaped);
        assert_eq!(run.kills, 0);
    }
}

#[test]
fn a_lone_target_in_the_open_does_not_draw_artillery() {
    let mut run = section(Side::Theirs);
    change(&mut run, |fight, _| fight.friends.truncate(1));
    signal(&mut run);
    assert!(run.works.strikes.is_empty());
}

#[test]
fn the_squad_can_move_out_of_a_marked_area_before_impact() {
    for escaped in [true, false] {
        let mut run = section(Side::Theirs);
        signal(&mut run);
        if !escaped {
            stand(&mut run, [0., 301.]);
            run.player.y = run.grade(0., 301.) + 1.6;
        }
        let hp = run.player.hp;
        wait(&mut run, 210);
        assert_eq!(run.player.hp == hp, escaped);
    }
}

#[test]
fn a_battery_spends_one_salvo_and_reports_each_actual_landing() {
    let mut run = section(Side::Ours);
    change(&mut run, |fight, run| {
        fight.level = 4;
        // A massed target. The jet is ready too.
        let mut third = run.host[0].clone();
        third.id = 12345;
        third.x += 2.;
        run.host.push(third);
    });
    signal(&mut run);
    let [shot] = run.works.strikes.as_slice() else { panic!("one confirmed fire mission") };
    assert_eq!(shot.piece, BARRAGE);
    let ordnance::Work::Guns(ref salvo) = shot.work else { panic!("a salvo") };
    let centres: Vec<_> = salvo.imminent(12.).collect();
    assert_eq!(centres.len(), 3);
    assert_eq!(centres[0], [shot.at[0], shot.at[2]]);
    assert!(centres.iter().all(|&spot| apart(spot, centres[0]) <= ordnance::guns::BATTERY_REACH));
    assert_eq!(conquest(&run).battery.ready[0][0], 0.);
    assert!(conquest(&run).battery.ready[0][2] > 69.);
    wait(&mut run, 590);
    assert!(run.state_json().contains("\"landed\":[]"));
    for left in (0..3).rev() {
        wait(&mut run, if left == 2 { 1 } else { 60 });
        let strike = &run.works.strikes[0];
        let ordnance::Work::Guns(ref salvo) = strike.work else { panic!("still a salvo") };
        assert_eq!(salvo.imminent(12.).count(), left);
        let json = run.state_json();
        assert!(json.contains("\"landed\":[{") && json.contains("\"foot\":["));
    }
    wait(&mut run, 200);
    assert!(run.works.strikes.is_empty());
}

#[test]
fn battery_needs_clearance_for_the_outer_shell_too() {
    let mut run = section(Side::Ours);
    stand(&mut run, [18., 301.]);
    let army = conquest(&run);
    assert!(army.safe(&run, Side::Ours, ARTILLERY, [0., 301.]));
    assert!(!army.safe(&run, Side::Ours, BARRAGE, [0., 301.]));
}

#[test]
fn an_interrupted_radio_does_not_finish_a_call_after_recovery() {
    let mut run = section(Side::Theirs);
    change(&mut run, |fight, run| {
        fight.direct_fire(run);
        assert!(fight.battery.pending[1].is_some());
        fight.t += MARK * 0.5;
        run.host[0].rifle.as_mut().unwrap().suppressed = 0.12;
        fight.direct_fire(run);
        assert!(fight.battery.pending[1].is_none());
        fight.t += MARK * 0.5 + 0.01;
        run.host[0].rifle.as_mut().unwrap().suppressed = 0.;
        fight.direct_fire(run);
        assert_eq!(fight.battery.ready[1], [0.; 3]);
        assert!(run.works.strikes.is_empty());
    });
}

#[test]
fn a_wreck_hides_a_second_contact_and_an_empty_mark_costs_no_salvo() {
    let mut run = section(Side::Theirs);
    change(&mut run, |fight, run| {
        fight.friends[1].x = 6.;
        let mut wreck = Vehicle::new(910, Frame::Panther, None, [0., run.grade(0., 315.), 315.], 0.);
        wreck.wrecked = Some(run.t);
        run.vehicles.push(wreck);
        let targets = fight.targets(run, Side::Theirs);
        assert!(!fight.sees(run, &run.host[0], targets[0], None));
        assert!(fight.sees(run, &run.host[0], targets[1], None));
        assert!(fight.spot(run, Side::Theirs).is_none());
        run.vehicles.clear();
        fight.direct_fire(run);
        assert!(fight.battery.pending[1].is_some());
        fight.friends.clear();
        fight.t += MARK + 0.01;
        fight.direct_fire(run);
        assert!(run.works.strikes.is_empty());
        assert_eq!(fight.battery.ready[1], [0.; 3]);
    });
}

#[test]
fn wreck_smoke_prevents_spotting_and_interrupts_pending_calls() {
    for side in Side::BOTH {
        let mut run = section(side);
        change(&mut run, |fight, run| {
            fight.theater.enabled = true;
            let n = side as usize;
            fight.direct_fire(run);
            assert!(fight.battery.pending[n].is_some());
            fight.t += MARK * 0.5;
            fight.wreck_smoke(91, side, [0., run.grade(0., 315.), 315.]);
            assert!(fight.spot(run, side).is_none());
            fight.direct_fire(run);
            assert!(fight.battery.pending[n].is_none());
            assert!(run.works.strikes.is_empty());
            assert_eq!(fight.battery.ready[n], [0.; 3]);
        });
    }
}

#[test]
fn a_passing_vehicle_can_break_a_lock_before_it_clears_the_lane() {
    let mut run = section(Side::Theirs);
    change(&mut run, |fight, run| {
        fight.direct_fire(run);
        assert!(fight.battery.pending[1].is_some());
        fight.t += MARK * 0.5;
        run.vehicles.push(Vehicle::new(910, Frame::Panther, None, [0., run.grade(0., 315.), 315.], 0.));
        fight.direct_fire(run);
        assert!(fight.battery.pending[1].is_none());
        run.vehicles.clear();
        fight.t += MARK * 0.5 + 0.01;
        fight.direct_fire(run);
        assert!(run.works.strikes.is_empty());
    });
}

#[test]
fn a_track_in_the_blast_calls_for_evasion_and_boost_can_clear_it() {
    change(&mut begun(), |fight, run| {
        let spot = [0., 0., 0.];
        let mut car = Vehicle::new(780, Frame::Mastiff, None, spot, 0.);
        let edge = ordnance::blast::SLUG.edge;
        let point = [0., edge + car.frame.size()[2] - 0.05];
        fight.battery.warnings.push((Side::Theirs, point, edge));
        assert!(fight.incoming(Side::Ours, [0., 0.]).is_none());
        assert!(fight.incoming_hull(Side::Ours, &car).is_some());
        assert!(fight.incoming_hull(Side::Theirs, &car).is_none());
        car.y = edge + 1.;
        let hp = car.hp;
        run.vehicles.push(car);
        fight.impact(run, Side::Theirs, spot, &ordnance::blast::SLUG);
        assert_eq!(run.vehicle(780).unwrap().hp, hp);
        run.vehicles.last_mut().unwrap().y = 0.;
        fight.impact(run, Side::Theirs, spot, &ordnance::blast::SLUG);
        assert!(run.vehicle(780).unwrap().hp < hp);
    });
}
