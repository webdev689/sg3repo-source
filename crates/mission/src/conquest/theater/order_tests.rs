//! Exercise both victory paths without relying on movement, visibility or bot aim.
use super::super::tests::{change, conquest, deployed, land, orders, stand};
use super::super::{DRAIN, Exit, GARRISON, LEVELS, Outcome, Post, SWEEP};
use super::tests::starting;
use super::{Conquest, Run, Side, Writer};
use crate::tick::DT;

fn flags(fight: &mut Conquest, ours: u32) {
    for (i, flag) in fight.posts.iter_mut().enumerate() {
        let side = if ours & (1 << i) != 0 { Side::Ours } else { Side::Theirs };
        *flag = Post::new(flag.at, Some(side));
    }
}

fn direct(fight: &mut Conquest, run: &mut Run, at: usize) {
    stand(run, fight.posts[at].at);
    fight.tend_posts(run, DT);
}

fn packet(fight: &Conquest) -> String {
    let mut text = crate::json::Text::default();
    let mut out = Writer::new(&mut text);
    fight.write_theater(&mut out);
    text.0
}

#[test]
fn encirclement_requires_the_squad_then_the_far_flank_even_on_defense() {
    let mut run = starting(4);
    change(&mut run, |fight, run| {
        fight.attacks = false;
        fight.level = 1;
        flags(fight, 0b00111);
        direct(fight, run, 1);
        fight.settle(run, 45.);
        assert!(!fight.theater.counter && fight.won.is_none());
        let start = packet(fight);
        for field in [r#""required":7"#, r#""rally":4"#, r#""present":false"#, r#""secured":true"#] {
            assert!(start.contains(field), "{field}");
        }
        direct(fight, run, 2);
        fight.settle(run, 14.);
        direct(fight, run, 0);
        fight.settle(run, 1.);
        assert_eq!(fight.theater.held, 0.);
        direct(fight, run, 2);
        fight.settle(run, 15.);
        assert!(fight.theater.counter);
        assert_eq!(fight.counter_post(), Some(3));
        assert_eq!(fight.theater.held, 0.);
        assert_eq!(fight.exit.phase, Exit::Locked);
        assert!(packet(fight).contains(r#""required":15"#));
        direct(fight, run, 1);
        fight.settle(run, 30.);
        assert!(fight.won.is_none(), "D is still theirs");
        flags(fight, 0b01111);
        direct(fight, run, 3);
        fight.settle(run, 19.);
        fight.posts[0].near[1] = 0.5;
        fight.settle(run, 1.);
        assert_eq!(fight.theater.held, 0.);
        fight.posts[0].near[1] = 0.;
        fight.settle(run, 19.);
        fight.theater.blocked |= 1 << 2;
        fight.settle(run, 1.);
        assert_eq!(fight.theater.held, 0.);
        fight.theater.blocked = 0;
        for _ in 0..1199 {
            fight.settle(run, DT);
        }
        assert!(fight.won.is_none());
        fight.settle(run, DT);
        assert_eq!(fight.exit.phase, Exit::Ready);
        assert!(fight.armies[1].strength > 0.);
        let frozen = fight.clone();
        fight.settle(run, 100.);
        assert_eq!(*fight, frozen);
    });
}

#[test]
fn each_order_advances_once_and_has_a_solo_finish_besides_a_sweep() {
    for (variant, start, at, duration, end, last) in [
        (1, 0b01110, 1, 8., 0b01100, 2),
        (2, 0b01010, 1, 10., 0b11000, 4),
        (3, 0b01110, 2, 12., 0b11100, 3),
        (4, 0b00111, 2, 15., 0b01111, 1),
    ] {
        let mut run = starting(variant);
        change(&mut run, |fight, run| {
            flags(fight, start);
            if variant < 3 {
                assert!(fight.locked(4));
                assert_eq!(fight.line_at(run, 4, 1., 0.).2, 0.);
                assert_eq!(fight.theater.blocked & (1 << 4), 0, "a lock is not a Lattice breach");
            }
            fight.armies[0].strength -= 18.;
            let left = fight.armies[0].strength;
            direct(fight, run, at);
            assert!(!fight.objective_won(duration - DT));
            assert!(!fight.theater.counter);
            assert!(!fight.objective_won(DT));
            if variant == 1 {
                for i in 2..=3 {
                    assert_eq!(fight.theater.sector, i);
                    assert!(fight.locked(4));
                    assert!(!fight.objective_won(10.), "standing behind the line");
                    direct(fight, run, i);
                    assert!(!fight.objective_won(8.));
                }
                assert_eq!(fight.armies[0].strength, left + 10.);
            } else {
                assert_eq!(fight.armies[0].strength, left);
            }
            assert!(fight.theater.counter && !fight.locked(4));
            assert_eq!(fight.theater.held, 0.);
            flags(fight, end);
            direct(fight, run, last);
            assert!(packet(fight).contains(r#""present":true"#));
            fight.settle(run, 19.);
            assert_eq!(fight.exit.phase, Exit::Locked);
            fight.settle(run, 1.);
            assert_eq!(fight.exit.phase, Exit::Ready);
            assert_eq!(fight.armies[0].sweep, 0.);
        });
    }
}

#[test]
fn invasion_defenders_must_secure_c_to_protect_the_landing_wave() {
    for success in [true, false] {
        change(&mut starting(3), |fight, run| {
            fight.attacks = false;
            flags(fight, if success { 7 } else { 3 });
            let total = fight.armies[0].full;
            fight.t = 90.;
            assert!(fight.objective_target(2));
            assert!(!fight.objective_target(1));
            for _ in 0..3 {
                fight.t += DT;
                fight.progress_theater(run, DT);
            }
            assert_eq!(fight.theater.beachhead, success);
            assert_eq!(fight.armies[0].strength, if success { total } else { total - 15. });
        });
    }
}

#[test]
fn the_order_cannot_veto_depletion_a_sweep_or_defeat() {
    for variant in 0..7 {
        for (won, swept) in [(true, false), (false, false), (true, true), (false, true)] {
            change(&mut starting(variant), |fight, run| {
                fight.level = 1;
                flags(fight, if swept { if won { 31 } else { 0 } } else { 3 });
                if !swept {
                    fight.armies[usize::from(won)].strength = 0.;
                }
                fight.settle(run, SWEEP);
                assert_eq!(fight.exit.phase == Exit::Ready, won);
                assert_eq!(fight.outcome == Some(Outcome::Lost), !won);
            });
        }
    }
}

#[test]
fn modern_and_legacy_budgets_are_distinct_and_garrison_is_added_once() {
    let mut terrain = land(5);
    for (variant, total) in [(0, [232., 276.]), (5, [356., 400.])] {
        let mut bytes = orders(7, 1, false);
        bytes[28..32].copy_from_slice(&1_i32.to_le_bytes());
        for value in [0x0043_5101_i32, variant, 0] {
            bytes.extend(value.to_le_bytes());
        }
        let run = deployed(&mut terrain, &bytes);
        let fight = conquest(&run);
        assert_eq!(fight.armies.each_ref().map(|a| a.full), [total[0] + GARRISON, total[1]]);
        assert_eq!(fight.theater.reserves(0, Side::Ours), if variant == 5 { 150. } else { 20. });
        let mut last = 0.;
        for (level, cfg) in LEVELS.iter().enumerate().skip(1) {
            let [ours, theirs] =
                Side::BOTH.map(|side| cfg.strength[side as usize] + fight.theater.reserves(level, side));
            assert!(theirs / ours > last);
            last = theirs / ours;
        }
    }
    let old = deployed(&mut terrain, &orders(7, 1, false));
    assert_eq!(conquest(&old).armies.each_ref().map(|a| a.full), [110., 130.]);
}

#[test]
fn a_flag_lead_charges_only_the_difference_and_supplies_never_revive_a_broken_army() {
    change(&mut starting(0), |fight, run| {
        flags(fight, 7);
        let initial = fight.armies.each_ref().map(|a| a.strength);
        for _ in 0..60 {
            fight.settle(run, 1.);
        }
        assert_eq!(fight.armies[0].strength, initial[0]);
        assert!((fight.armies[1].strength - (initial[1] - DRAIN * 60.)).abs() < 1e-9);
        fight.supply(Side::Theirs, 5.);
        assert_eq!(fight.armies[1].strength, initial[1]);
        fight.armies[1].strength = 0.;
        fight.supply(Side::Theirs, 5.);
        fight.settle(run, DT);
        assert_eq!(fight.exit.phase, Exit::Ready);
    });
}

#[test]
fn a_relief_team_respects_the_locked_front_and_fleetfall() {
    change(&mut starting(1), |fight, _| {
        flags(fight, 1);
        let target = fight.posts[1].at;
        assert_eq!(fight.relief_post(target, 2.), Some(target));
        assert_eq!(fight.relief_post(fight.posts[4].at, 2.), None);
        fight.theater.event = 2;
        fight.theater.target = 1;
        fight.theater.impact = false;
        assert_eq!(fight.relief_post(target, 2.), None);
        fight.theater.impact = true;
        assert_eq!(fight.relief_post(target, 2.), Some(target));
    });
}

#[test]
fn a_relief_team_takes_what_the_order_wants_then_rallies_where_it_wants_them() {
    change(&mut starting(1), |fight, _| {
        // The order wants the first three posts, and the squad at the last of them.
        fight.theater.variant = 4;
        let posts = [0, 1, 2].map(|id| fight.posts[id].at);
        flags(fight, 0b001);
        assert_ne!(fight.relief_post(posts[0], f64::INFINITY), Some(posts[0]), "it is ours already");
        flags(fight, 0b011);
        assert_ne!(fight.relief_post(posts[1], f64::INFINITY), Some(posts[1]), "it is ours already");
        flags(fight, 0b111);
        assert_eq!(fight.relief_post(posts[0], f64::INFINITY), Some(posts[2]));
    });
}
