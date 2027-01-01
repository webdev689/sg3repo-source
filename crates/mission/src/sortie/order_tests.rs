//! Orders go through the real packet reader, hands, actor registry and extraction lock.
use super::{Exit, FORM, Job, Land, Order, Run, Sortie, State, Task, Use};
use crate::conquest::tests::deployed;
use crate::land::ground::{self, Ground};
use crate::operation::Operation;
use crate::tables::Kind;
use alloc::vec::Vec;

fn yard() -> Land {
    Land::read(&ground::bytes(&Ground {
        west: -74,
        north: -74,
        side: 149,
        height: &|_, _| 0.,
        flags: &|_, _| 0,
        sides: &[(0., 70.), (90., 70.), (180., 70.), (270., 70.)],
        solids: &[],
    }))
    .expect("level ground")
}

fn chart(order: Order, flags: i32, level: i32) -> Vec<u8> {
    let mut values = alloc::vec![FORM, 319, 45, level, 0, 55000, 0, 0, -60000];
    values.push(2);
    for x in [-34000, 34000] {
        values.extend_from_slice(&[1, x, 26000, 1, x, 31000]);
    }
    values.extend_from_slice(&[0x4f52_4452, order as i32, 3]);
    let tasks: &[i32] = match order {
        Order::Brood => &[1, 0, 1, 1, 0, 0, 0],
        Order::Roots => &[1, 0, 1, 1, 3, 0, 0, 34000, 14000],
        Order::Battery => &[2, -24000, 0, -38000, 0, 3, 24000, 0, 0, 0, 0],
        Order::Convoy => &[3, 24000, 0, 2, -24000, 0, -38000, 0, 0, 0, 0],
        Order::Evac => &[3, -24000, 0, 3, 24000, 0, 0, 0, 0],
        _ => &[3, -24000, 0, 3, 24000, 0, 3, 0, 0],
    };
    values.extend_from_slice(tasks);
    values.extend_from_slice(&[0, 0, 0x4652_4e54, 1, 1, 0, 0x4146_5452, flags]);
    values.into_iter().flat_map(i32::to_le_bytes).collect()
}

fn field(order: Order, level: i32, flags: i32, act: impl FnOnce(&mut Sortie, &mut Run)) {
    let mut run = deployed(&mut yard(), &chart(order, flags, level));
    run.with_operation(|op, run| {
        let Operation::Sortie(sortie) = op else { panic!("not open") };
        assert_eq!(sortie.order, order);
        act(sortie, run);
    });
}

fn visit(run: &mut Run, job: Job) {
    run.reset_player(job.z, job.x + 2.5);
}

fn work(sortie: &mut Sortie, run: &mut Run, index: usize) {
    visit(run, sortie.jobs[index]);
    sortie.work(run, false, 0.02);
    sortie.work(run, true, 3.);
}

#[test]
fn squad_covers_active_work_before_a_nearer_open_job_and_ignores_locked_sites() {
    field(Order::Battery, 1, 0, |sortie, run| {
        let here = [1., 0.];
        assert_eq!(sortie.squad_objective(here), Some([24., 0.]));
        work(sortie, run, 0);
        assert_eq!(sortie.squad_objective(here), Some(sortie.jobs[0].to));
        run.reset_player(10., 1.);
        sortie.put_down(run);
        assert_eq!(sortie.jobs[0].cell, [1., 10.]);
        assert_eq!(sortie.squad_objective(here), Some(sortie.jobs[0].cell));
        work(sortie, run, 1);
        assert_eq!(sortie.squad_objective(here), Some(sortie.jobs[0].cell));
    });
}

#[test]
fn staged_orders_reject_an_unknown_kind_or_the_wrong_tools() {
    let mut chart = chart(Order::Hunt, 0, 1);
    // The word after the marker selects the order. None of these takes three stations.
    for selection in [0_i32, 1, 2, 3, 5, 6, 8] {
        chart[23 * 4..24 * 4].copy_from_slice(&selection.to_le_bytes());
        assert!(Sortie::read(&chart, &mut yard()).is_none());
    }
}

#[test]
fn one_relay_cannot_unlock_the_transmitter_and_a_held_key_cannot_work_two() {
    field(Order::Garrison, 1, 0, |sortie, run| {
        work(sortie, run, 2);
        assert_eq!(sortie.jobs[2].state, State::Open);
        work(sortie, run, 1);
        assert_eq!(sortie.jobs[1].state, State::Done);
        assert_eq!(sortie.raids.len(), 1, "playing the tape first raises the alarm");
        visit(run, sortie.jobs[0]);
        sortie.work(run, true, 3.);
        assert_eq!(sortie.jobs[0].state, State::Open);
        work(sortie, run, 0);
        assert_eq!(sortie.exit.phase, Exit::Locked);
        work(sortie, run, 2);
        assert_eq!(sortie.exit.phase, Exit::Ready);
    });
}

#[test]
fn the_watch_log_silences_the_tape_alarm() {
    field(Order::Garrison, 1, 0, |sortie, run| {
        work(sortie, run, 0);
        work(sortie, run, 1);
        assert!(sortie.raids.is_empty());
        work(sortie, run, 2);
        assert_eq!(sortie.exit.phase, Exit::Ready);
        assert!(!sortie.target_killed());
        assert!(!sortie.staged(2));
    });
}

#[test]
fn a_missing_field_team_has_a_reachable_backup_without_credit_for_rescue() {
    for order in [Order::Convoy, Order::Evac] {
        field(order, 1, 0, |sortie, run| {
            visit(run, sortie.jobs[0]);
            assert_eq!(sortie.offers(run), None);
            sortie.t = 1.1;
            sortie.assignment(run);
            assert_eq!(sortie.offers(run), Some(Use::Station(0)));
            work(sortie, run, 0);
            assert_eq!(sortie.jobs[0].state, State::Done);
            assert!(sortie.detail.fallback);
            assert!(!run.front.as_ref().expect("survey").engineers_rescued());
            assert_eq!(sortie.exit.phase, Exit::Locked);
        });
    }
}

#[test]
fn a_hunt_requires_the_marked_kill_and_can_recover_a_disappearing_target() {
    for level in 0..=4 {
        field(Order::Hunt, level, 0, |sortie, run| {
            for id in 0..3 {
                work(sortie, run, id);
            }
            assert_eq!(sortie.jobs[2].state, State::Running);
            assert!(!sortie.target_killed());
            assert_eq!(sortie.exit.phase, Exit::Locked);
            sortie.t = 3.;
            sortie.assignment(run);
            let target = sortie.detail.target.expect("lured");
            let foe = run.host.iter().find(|enemy| enemy.id == target).expect("marked");
            assert_eq!(foe.kind, if level < 2 { Kind::Husk } else { Kind::Bulwark });
            assert_eq!(sortie.squad_objective([0.; 2]), Some([foe.x, foe.z]));
            let other = run.spawn(foe.kind, -30., 22., 0.);
            run.host[other].hp = 0.;
            sortie.assignment(run);
            assert_eq!(sortie.exit.phase, Exit::Locked);
            assert!(!sortie.target_killed());
            run.host.retain(|enemy| enemy.id != target);
            sortie.assignment(run);
            assert_eq!(sortie.jobs[2].state, State::Open);
            assert_eq!(sortie.exit.phase, Exit::Locked);
            work(sortie, run, 2);
            sortie.t += 3.;
            sortie.assignment(run);
            let next = sortie.detail.target.expect("lured again");
            assert_ne!(next, target);
            run.host.iter_mut().find(|enemy| enemy.id == next).expect("new target").hp = 0.;
            sortie.assignment(run);
            assert_eq!(sortie.exit.phase, Exit::Ready);
            assert!(sortie.target_killed());
        });
    }
}

#[test]
fn two_colonies_then_a_contested_purge_and_power_from_an_expedition() {
    for (flags, seconds) in [(0, 32.), (1, 24.)] {
        field(Order::Brood, 2, flags, |sortie, run| {
            assert_eq!(sortie.jobs[2].left, seconds);
            sortie.camps[0].cleared = Some(0.);
            sortie.camps[1].cleared = Some(0.);
            sortie.tick(run, 0.01);
            work(sortie, run, 2);
            assert_eq!(sortie.jobs[2].state, State::Running);
            let attack = run.spawn(Kind::Husk, 4., 0., 0.);
            sortie.tick(run, 1.);
            assert_eq!(sortie.jobs[2].left, seconds);
            run.host[attack].hp = 0.;
            sortie.tick(run, 1.);
            assert_eq!(sortie.jobs[2].left, seconds - 1.);
        });
    }
}

#[test]
fn the_buried_camp_and_the_surface_camp_are_separate_orders() {
    field(Order::Roots, 1, 0, |sortie, run| {
        assert_eq!(sortie.detail.entry, Some([34., 14.]));
        assert_eq!(sortie.jobs[1].task, Task::Nest);
        assert_eq!(sortie.squad_objective([34., -10.]), sortie.detail.entry);
        assert_eq!(sortie.squad_objective([34., 14.]), Some([34., 31.]));
        sortie.camps[1].cleared = Some(0.);
        sortie.tick(run, 0.01);
        assert_eq!(sortie.jobs[1].state, State::Done);
        assert_eq!(sortie.squad_objective([34., 14.]), Some([-34., 31.]));
        work(sortie, run, 2);
        assert_eq!(sortie.exit.phase, Exit::Locked);
        sortie.camps[0].cleared = Some(0.);
        sortie.tick(run, 0.01);
        work(sortie, run, 2);
        assert_eq!(sortie.exit.phase, Exit::Ready);
    });
}

fn shuttle() -> Run {
    let mut packet = chart(Order::Evac, 0, 1);
    packet.truncate(packet.len() - 12);
    packet.extend([2_i32, -28000, -31000, 28000, -31000, 0x4146_5452, 0].into_iter().flat_map(i32::to_le_bytes));
    deployed(&mut yard(), &packet)
}

#[test]
fn an_escort_circling_a_blockage_cannot_reset_the_salvage_clock() {
    let mut detail = super::Detail::default();
    assert!(!detail.stalled(0., 120.));
    assert!(!detail.stalled(55., 115.));
    assert!(!detail.stalled(58., 120.));
    assert!(!detail.stalled(61., 115.));
    assert!(!detail.stalled(110., 120.));
    assert!(detail.stalled(115., 115.));
}

#[test]
fn waiting_elsewhere_cannot_skip_an_escort_but_a_stranded_team_has_a_way_out() {
    shuttle().with_operation(|op, run| {
        run.front_tick(op, 0.5);
        let ([x, z], _) = run.front.as_ref().expect("field team").refugee().expect("wounded");
        let Operation::Sortie(sortie) = op else { panic!("not open") };
        sortie.t = 180.;
        sortie.assignment(run);
        assert!(!sortie.detail.fallback);
        assert_eq!(sortie.squad_objective([x, z]), Some([x, z]));
        run.reset_player(z, x);
        run.player.motion.height = 6.;
        sortie.assignment(run);
        sortie.t += 65.;
        sortie.assignment(run);
        assert!(!sortie.detail.fallback);
        run.player.motion.height = 0.;
        sortie.assignment(run);
        sortie.t += 59.;
        sortie.assignment(run);
        assert!(!sortie.detail.fallback);
        sortie.t += 1.;
        sortie.assignment(run);
        assert!(sortie.detail.fallback);
        assert_eq!(sortie.jobs[0].state, State::Open);
        assert_eq!(sortie.squad_objective([-24., 0.]), Some([-24., 0.]));
        assert_eq!(sortie.exit.phase, Exit::Locked);
        work(sortie, run, 0);
        assert_eq!(sortie.jobs[0].state, State::Done);
        assert!(!run.front.as_ref().expect("team").engineers_rescued());
    });
}

#[test]
fn a_solo_soldier_can_finish_last_shuttle_after_the_wounded_engineer_dies() {
    shuttle().with_operation(|op, run| {
        run.front_tick(op, 0.5);
        let mut line = run.front.take().expect("field team");
        let ([x, z], status) = line.refugee().expect("casualty");
        assert!(status.is_none());
        let actor = line
            .line()
            .find(|soldier| (soldier.x - x).abs() < 1. && (soldier.z - z).abs() < 1.)
            .expect("wounded soldier")
            .id;
        line.strike_line(run, actor, 1000.);
        run.front = Some(line);
        run.front_tick(op, 2.);
        let Operation::Sortie(sortie) = op else { panic!("not open") };
        sortie.assignment(run);
        assert!(sortie.detail.fallback);
        assert_eq!(sortie.jobs[0].state, State::Open);
        for id in 0..3 {
            work(sortie, run, id);
        }
        assert_eq!(sortie.jobs[2].state, State::Running);
        sortie.jobs[2].left = 0.01;
        sortie.tick(run, 0.02);
        assert_eq!(sortie.exit.phase, Exit::Ready);
        assert!(!run.front.as_ref().expect("team").engineers_rescued());
    });
}

#[test]
fn the_cell_must_reach_its_socket_before_an_aligned_battery_can_charge() {
    field(Order::Battery, 1, 0, |sortie, run| {
        work(sortie, run, 1);
        work(sortie, run, 2);
        assert_eq!(sortie.jobs[2].state, State::Open);
        work(sortie, run, 0);
        assert!(sortie.laden(run.seat));
        let [x, z] = sortie.jobs[0].to;
        run.reset_player(z, x);
        sortie.work(run, false, 0.02);
        sortie.work(run, true, 3.);
        assert_eq!(sortie.jobs[0].state, State::Done);
        assert!(!sortie.laden(run.seat));
        work(sortie, run, 2);
        sortie.tick(run, 0.25);
        assert_eq!(sortie.jobs[2].left, 44.75);
        sortie.jobs[2].left = 0.01;
        sortie.tick(run, 0.02);
        assert_eq!(sortie.exit.phase, Exit::Ready);
    });
}
