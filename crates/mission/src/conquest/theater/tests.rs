//! The fixtures are ordinary room orders plus the same three little-endian words as conquestGround.
use super::*;
use crate::conquest::post::Post;
use crate::conquest::tests::{built, change, conquest, deployed, height, land, orders, stand, ticks};
use crate::events::Held;

fn bytes(variant: i32, scars: i32) -> Vec<u8> {
    let mut bytes = orders(7, 2, true);
    for value in [0x0043_5101, variant, scars] {
        bytes.extend(value.to_le_bytes());
    }
    bytes
}

pub(super) fn starting(variant: i32) -> Run {
    static BASE: std::sync::OnceLock<Run> = std::sync::OnceLock::new();
    let mut run = BASE.get_or_init(|| deployed(&mut land(5), &bytes(0, 0))).clone();
    change(&mut run, |fight, _| {
        let mut field =
            Theater::read(&mut Reader(&bytes(variant, 0)[orders(7, 2, true).len()..]), 7, 5).expect("valid trailer");
        field.assign(fight.armour.motor_pool());
        *fight.theater = field;
    });
    run
}

fn take(fight: &mut Conquest, index: usize, holder: Option<Side>) {
    fight.posts[index] = Post::new(fight.posts[index].at, holder);
}

#[test]
fn trailer_is_strict_and_older_orders_stay_playable() {
    let mut place = land(5);
    let old = orders(7, 2, true);
    assert!(!Conquest::read(&old, &mut place).expect("legacy").theater.enabled);
    for bad in [
        bytes(7, 0),
        bytes(0, -1),
        bytes(0, 1 << 24),
        bytes(0, 0)[..old.len() + 11].to_vec(),
        [bytes(0, 0), vec![1]].concat(),
    ] {
        assert!(Conquest::read(&bad, &mut place).is_none());
    }
    for seed in 1..100 {
        for pool in [None, Some(0), Some(2), Some(4)] {
            let mut field =
                Theater::read(&mut Reader(&bytes(seed % 7, 0)[old.len()..]), seed as u32, 5).expect("orders");
            field.assign(pool);
            if let Some(i) = pool {
                assert_eq!(field.roles[i], 2);
            }
            field.roles.sort_unstable();
            field.roles.dedup();
            assert_eq!(field.roles.len(), 5);
        }
    }
}

#[test]
fn introductory_sectors_relays_and_escape_require_continuous_control() {
    for variant in 1..=4 {
        let mut run = starting(variant);
        change(&mut run, |fight, _| {
            fight.level = 0;
            let ours = Some(Side::Ours);
            assert!(!fight.objective_won(30.));
            if variant == 1 {
                assert!(fight.locked(2));
                for index in 1..=3 {
                    assert_eq!(fight.theater.sector, index);
                    assert!(!fight.locked(index));
                    take(fight, index, ours);
                    assert!(!fight.objective_won(7.));
                    assert_eq!(fight.objective_won(1.), index == 3);
                }
            } else if variant == 2 {
                assert!(fight.locked(4));
                take(fight, 1, ours);
                assert!(fight.locked(4));
                take(fight, 3, ours);
                assert!(!fight.locked(4));
                take(fight, 4, ours);
                assert!(fight.objective_won(10.));
            } else {
                take(fight, 1, ours);
                take(fight, 2, ours);
                if variant == 3 {
                    assert!(!fight.objective_won(12.));
                    take(fight, 3, ours);
                }
                assert!(!fight.objective_won(9.));
                take(fight, 2, None);
                assert!(!fight.objective_won(1.));
                take(fight, 2, ours);
                assert!(!fight.objective_won(8.));
                assert!(fight.objective_won(7.));
            }
        });
    }
}

#[test]
fn contested_flags_break_the_twenty_second_sweep_for_either_army() {
    for side in Side::BOTH {
        let mut run = starting(0);
        change(&mut run, |fight, run| {
            stand(run, [1000., 1000.]);
            for i in 0..5 {
                take(fight, i, Some(side));
            }
            let n = side as usize;
            let enemy = side.other() as usize;
            fight.settle(run, 19.);
            assert_eq!(fight.armies[n].sweep, 19.);

            fight.posts[2].near[enemy] = 0.5;
            fight.settle(run, 1.);
            assert_eq!(fight.armies[n].sweep, 0.);
            fight.posts[2].near[enemy] = 0.;
            let mut pressure = [0.; 2];
            pressure[enemy] = 1.;
            fight.posts[2].tend(pressure, 1., 1.);
            assert!(fight.posts[2].slips());
            fight.settle(run, 1.);
            assert_eq!(fight.armies[n].sweep, 0.);

            take(fight, 2, Some(side));
            fight.theater.blocked = 1 << 2;
            fight.settle(run, 1.);
            assert_eq!(fight.armies[n].sweep, 0.);
            fight.theater.blocked = 0;
            if side == Side::Theirs {
                stand(run, fight.posts[2].at);
                fight.settle(run, 1.);
                assert_eq!(fight.armies[n].sweep, 0.);
                stand(run, [1000., 1000.]);
            }
            assert!(fight.won.is_none() && fight.outcome.is_none());
            fight.settle(run, 20.);
            assert_eq!(fight.won.is_some(), side == Side::Ours);
            assert_eq!(fight.outcome.is_some(), side == Side::Theirs);
        });
    }
}

#[test]
fn fleetfall_warns_both_sides_once_and_reports_fresh_damage() {
    let mut run = starting(0);
    change(&mut run, |fight, run| {
        // Keep one shield. A second working generator would invalidate the outage fixture.
        fight.theater.roles = vec![0, 1, 7, 3, 4];
        fight.theater.event = 2;
        fight.theater.ends = 25.;
        fight.theater.target = 2;
        fight.theater.scars = (1 << 10) | (1 << 20) | (1 << 23);
        assert!(fight.reinforcement_rate(Side::Ours) < 1.);
        assert!(fight.rearm(Side::Theirs, 1) > 1.);
        fight.t = 9.99;
        fight.incidents(run);
        assert_eq!(fight.theater.broken, 0);
        let at = fight.posts[2].at;
        fight.direct_fire(run);
        for side in Side::BOTH {
            assert_eq!(fight.incoming(side, at), Some((at, 30.)));
        }
        fight.t = 10.;
        fight.incidents(run);
        fight.direct_fire(run);
        for side in Side::BOTH {
            assert!(fight.incoming(side, at).is_none());
        }
        fight.record_field(run);
        let pits = run.damage.craters().len();
        fight.t = 13.;
        fight.incidents(run);
        assert_eq!(pits, run.damage.craters().len());
        let report = fight.field_report().expect("recorded");
        assert_ne!(report & (1 << 2), 0);
        assert_eq!(report >> 11, 1);
        take(fight, 2, Some(Side::Ours));
        assert!(!fight.shielded(Side::Ours, fight.posts[2].at));
        fight.theater.damaged = 0;
        assert!(fight.shielded(Side::Ours, fight.posts[2].at));
        fight.theater.event = 5;
        assert!(!fight.controls(Side::Ours, 7));
    });
}

#[test]
fn overlapping_and_replacement_craters_affect_the_field_once_per_impact() {
    use crate::destruction::Pit;
    let mut run = starting(0);
    change(&mut run, |fight, run| {
        let pit = |x, z, radius| Pit { x, z, radius, depth: 1., lip: 0.3, to: None };
        let [x, z] = fight.posts[2].at;
        fight.crossings[0].at = [x, z];
        // A small cut beyond the post expands as a second shell lands in it.
        run.damage.dig_pit(pit(220., 220., 0.9));
        run.damage.dig_pit(pit(x + 6., z, 1.));
        fight.record_field(run);
        assert_eq!(fight.theater.damaged, 0);
        run.damage.dig_pit(pit(x + 6., z, 4.));
        run.damage.dig_pit(pit(260., 260., 1.));
        fight.record_field(run);
        assert!(fight.bridge_blocked());
        assert_eq!(fight.theater.damaged, 1 << 2);

        // Fill the crater buffer, repair the post, and force two evictions in one tick.
        // The old crater remains on the map but should not damage the repair again.
        for i in 0..93 {
            run.damage.dig_pit(pit(f64::from(i), 300., 2.));
        }
        fight.record_field(run);
        fight.theater.damaged = 0;
        let [x, z] = fight.posts[1].at;
        run.damage.dig_pit(pit(x, z, 4.));
        run.damage.dig_pit(pit(240., 240., 3.));
        assert_eq!(run.damage.craters().len(), 96);
        fight.record_field(run);
        assert_eq!(fight.theater.damaged, 1 << 1);
        assert_eq!(fight.theater.broken, (1 << 1) | (1 << 2));
    });
}

#[test]
fn lattice_blocks_both_flags_and_does_not_occupy_an_enemy_slot() {
    let mut run = starting(6);
    change(&mut run, |fight, run| {
        fight.t = 21.;
        fight.incidents(run);
        assert_eq!(fight.theater.event, 6);
        assert!(!run.host.is_empty());
        let at = fight.posts[2].at;
        let beast = &mut run.host[0];
        (beast.x, beast.z, beast.t) = (at[0], at[1], 2.);
        assert_eq!(fight.soldiers(run, Side::Theirs).count(), 0);
        assert_eq!(fight.line_at(run, 2, 0., 3.).2, 0.);
        assert_eq!(fight.line_at(run, 2, 3., 0.).2, 0.);
        fight.theater.variant = 3;
        for i in 1..=3 {
            take(fight, i, Some(Side::Ours));
        }
        assert!(!fight.objective_won(12.));
        assert_eq!(fight.theater.held, 0.);
        fight.theater.contacts.push((run.host[0].id, Side::Ours, 42));
        fight.theater.withdraw();
        assert!(fight.quarry_at(run, run.host[0].id).is_none());
        assert_eq!(fight.theater.blocked, 0);
    });
}

#[test]
fn replay_keeps_identical_arms_and_both_scales_of_total_war() {
    let mut run = deployed(&mut land(5), &bytes(5, 0));
    ticks(&mut run, 1, Held::default());
    let fight = conquest(&run);
    let deployed: usize = fight.theater.groups.iter().map(|reserve| reserve.count() as usize).sum::<usize>()
        + fight.friends.len()
        + run.host.len();
    assert_eq!(deployed, 16 + 20 + 6 + 8 + 8 + 2 * 18 * 4);
    let mut replay = run.clone();
    ticks(&mut run, 120, Held::default());
    ticks(&mut replay, 120, Held::default());
    assert!(conquest(&run) == conquest(&replay));
    assert!(conquest(&run).theater.groups.iter().any(|reserve| reserve.at != reserve.from));
}

#[test]
fn invasion_counts_the_final_beachhead_tick_and_charges_a_miss_once() {
    use crate::tick::DT;
    for deadline in [(0..5400).fold(0., |t, _| t + DT), 90. + 1e-11] {
        for on_time in [true, false] {
            let mut run = starting(3);
            change(&mut run, |fight, run| {
                let before = fight.armies[0].strength;
                fight.t = deadline;
                fight.progress_theater(run, DT);
                assert_eq!(fight.armies[0].strength, before);
                if on_time {
                    take(fight, 1, Some(Side::Ours));
                }
                fight.t += DT;
                fight.progress_theater(run, DT);
                take(fight, 1, Some(Side::Ours));
                fight.t += DT;
                fight.progress_theater(run, DT);
                assert_eq!(fight.theater.beachhead, on_time);
                assert_eq!(fight.armies[0].strength, if on_time { before } else { before - 15. });
            });
        }
    }
}

#[test]
fn low_tickets_advance_the_battle_and_a_supply_drop_cannot_rewind_it() {
    let mut run = starting(3);
    change(&mut run, |fight, run| {
        fight.t = 24.;
        fight.progress_theater(run, 0.5);
        assert_eq!(fight.theater.phase, 1);
        fight.t = 90.15;
        let before = fight.armies[0].strength;
        fight.progress_theater(run, 0.5);
        assert_eq!(fight.armies[0].strength, before - 15.);
        fight.t = 120.;
        fight.progress_theater(run, 0.5);
        assert_eq!(fight.theater.phase, 2);
        fight.armies[0].strength = fight.armies[0].full * 0.2;
        fight.progress_theater(run, 0.5);
        assert_eq!(fight.theater.phase, 3);
        fight.armies[0].strength = 6.;
        fight.progress_theater(run, 0.5);
        fight.supply(Side::Ours, 999.);
        fight.progress_theater(run, 0.5);
        assert_eq!(fight.theater.phase, 4);
        assert_eq!(fight.armies[0].strength, fight.armies[0].full);
    });
}

#[test]
fn the_rear_guard_helps_a_wounded_soldier_until_the_pair_is_hit() {
    let mut run = starting(0);
    change(&mut run, |fight, run| {
        let point = super::super::tests::LANDING;
        assert_eq!(fight.muster(run, Side::Ours, 0, point, 2, false), 2);
        for (index, soldier) in fight.friends.iter_mut().enumerate() {
            soldier.x = point[0];
            soldier.z = point[1] + index as f64;
            soldier.lift = run.floor(soldier.x, soldier.z);
            soldier.t = 1.;
        }
        fight.friends[1].hp = fight.friends[1].full * 0.25;
        fight.t = 15.;
        fight.escorts(run, 1. / 60.);
        assert!(fight.assisted(fight.friends[1].id));
        assert!(fight.friends[1].z < point[1] + 1.);
        fight.friends[0].hurt = 0.1;
        fight.escorts(run, 1. / 60.);
        assert!(!fight.assisted(fight.friends[1].id));
    });
}

#[test]
fn reserves_materialise_once_and_wait_for_room_in_the_active_line() {
    let mut run = starting(5);
    change(&mut run, |fight, run| {
        fight.open_reserves(run);
        for group in fight.theater.groups.iter_mut().filter(|group| group.side == Side::Ours) {
            group.at = super::super::tests::LANDING;
        }
        fight.advance_reserves(run);
        let present = fight.friends.len();
        assert_eq!(present, 30);
        let count = |fight: &Conquest| {
            fight
                .theater
                .groups
                .iter()
                .filter(|group| group.side == Side::Ours)
                .map(|group| group.count() as usize)
                .sum::<usize>()
                + fight.friends.len()
        };
        assert_eq!(count(fight), 72);
        fight.advance_reserves(run);
        assert_eq!(count(fight), 72);
        assert_eq!(fight.friends.len(), 30);
    });
}

#[test]
fn personal_and_field_calls_share_a_hand_but_do_not_replace_one_another() {
    use crate::ordnance::{LOBBER, MASTIFF, STRAFE, WALKING};
    use crate::support::SUPPLY;
    let mut run = deployed(&mut land(5), &bytes(5, 0));
    for slot in [MASTIFF, LOBBER, STRAFE, WALKING, SUPPLY] {
        assert!(run.can_select(slot));
        run.call_piece(slot);
        assert_eq!(run.support.selected, slot);
        run.disarm();
    }
    assert!(!run.can_select(crate::ordnance::BEAM));
}

#[test]
fn a_direct_shot_materialises_only_the_member_struck() {
    let mut run = starting(5);
    change(&mut run, |fight, run| {
        fight.open_reserves(run);
        fight.theater.groups.retain(|reserve| reserve.side == Side::Theirs);
        fight.theater.groups.truncate(1);
        let reserve = &mut fight.theater.groups[0];
        reserve.at = [0., 326.];
        reserve.from = reserve.at;
    });
    run.player.x = 0.;
    run.player.z = 330.;
    run.player.y = run.grade(0., 330.) + 1.5;
    run.player.yaw = 0.;
    run.player.pitch = 0.;
    run.action = crate::parts::Action::Idle;
    let before = run.host.len();
    assert!(run.reserve_target(3.).is_none());
    assert!(run.reserve_target(5.).is_some());
    run.shoot();
    assert_eq!(run.host.len(), before + 1);
    assert!(run.host[before].rifle.is_some());
    assert_eq!(conquest(&run).theater.groups[0].alive, 0b1110);
    assert!(run.hit > 0.);
}

#[test]
fn a_bomb_debits_only_hostile_reserves_and_cannot_kill_them_twice() {
    let mut run = starting(5);
    change(&mut run, |fight, run| {
        fight.open_reserves(run);
        let at = [0., 326.];
        for side in Side::BOTH {
            let reserve = fight.theater.groups.iter_mut().find(|reserve| reserve.side == side).unwrap();
            reserve.at = at;
            reserve.from = at;
        }
        let initial = fight.armies.each_ref().map(|a| a.strength);
        for _ in 0..2 {
            fight.impact(run, Side::Ours, [0., run.soil(0., 326.), 326.], &crate::ordnance::blast::ARTILLERY);
            assert_eq!(fight.armies[0].strength, initial[0]);
            assert_eq!(fight.armies[1].strength, initial[1] - 4.);
        }
    });
}

#[test]
fn reserve_sections_reach_their_posts_on_rolling_ground() {
    let mut run = starting(5);
    stand(&mut run, [0., -362.]);
    change(&mut run, |fight, run| {
        fight.open_reserves(run);
        fight.theater.groups.retain(|group| group.side == Side::Ours);
        for _ in 0..300 {
            fight.t += 0.5;
            fight.advance_reserves(run);
        }
        assert_eq!(fight.theater.groups.len(), 18);
        let stalled: Vec<_> = fight
            .theater
            .groups
            .iter()
            .enumerate()
            .filter_map(|(id, group)| {
                let goal = fight.posts[group.goal].at;
                let gap = apart(goal, group.at);
                (gap >= 8.).then_some((id, group.at, goal, gap))
            })
            .collect();
        assert!(stalled.is_empty(), "stalled sections (id, position, post, metres left): {stalled:?}");
    });
}

#[test]
fn a_section_on_its_way_out_of_a_post_passes_one_on_its_way_in() {
    // Walls all round the first post, but for a passage 3 m wide.
    let wall = |x: f64, z: f64, wide, deep| (0, [x, height(x, z) - 3., z], [wide, 9., deep], 0.);
    let walls = [
        wall(20., 224., 34., 1.),
        wall(4., 241., 1., 34.),
        wall(36., 241., 1., 34.),
        wall(11., 254., 15., 8.),
        wall(29., 254., 15., 8.),
    ];
    let mut run = deployed(&mut built(5, &walls), &bytes(5, 0));
    stand(&mut run, [0., -362.]);
    change(&mut run, |fight, run| {
        fight.open_reserves(run);
        fight.theater.groups.retain(|group| group.side == Side::Ours);
        fight.theater.groups.truncate(2);
        for (group, (at, goal)) in fight.theater.groups.iter_mut().zip([([20., 249.], 1), ([20., 260.], 0)]) {
            (group.at, group.from, group.goal) = (at, at, goal);
        }
        let (mut out, mut arrived) = (false, false);
        for _ in 0..60 {
            fight.t += 0.5;
            fight.advance_reserves(run);
            out |= apart(fight.theater.groups[0].at, fight.posts[0].at) > 24.;
            arrived |= apart(fight.theater.groups[1].at, fight.posts[0].at) < 8.;
        }
        let at = [0, 1].map(|n| fight.theater.groups[n].at);
        assert!(out && arrived, "face to face in the entrance: {at:?}");
    });
}
