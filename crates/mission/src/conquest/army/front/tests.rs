//! Routes and orders over the same mission ground as the march and capture tests.
use super::super::super::tests::{begun, change};
use super::*;

#[test]
fn crossings_stay_off_flags_and_leave_the_extraction_road_alone() {
    change(&mut begun(), |fight, run| {
        let land = run.land.as_deref().unwrap();
        assert!(fight.crossings.len() >= 3);
        let exit = [fight.exit.x, fight.exit.z];
        assert_eq!(land.by_road(&fight.roads[fight.posts.len()], exit), 0.);
        for (i, crossing) in fight.crossings.iter().enumerate() {
            let at = crossing.at;
            assert!(fight.posts.iter().all(|post| apart(post.at, at) >= 55.));
            assert!(land.free(at[0], at[1], 0.45) && land.reaches(at[0], at[1]));
            let road = &fight.roads[fight.patrol_road(i)];
            assert!(fight.posts.iter().all(|post| land.by_road(road, post.at).is_finite()));
        }
    });
}

#[test]
fn losing_a_flank_never_sends_both_wings_down_the_same_road() {
    change(&mut begun(), |fight, _| {
        fight.level = 4;
        assert!(fight.opening_route(0).is_none());
        for missing in [0, 1, 2] {
            fight.crossings =
                (0..5).filter(|sector| *sector != missing).map(|sector| Crossing { at: [0., 0.], sector }).collect();
            assert_ne!(fight.opening_route(1).unwrap().route, fight.opening_route(2).unwrap().route);
        }
    });
}

#[test]
fn an_empty_crossing_is_released_and_never_contests_a_flag() {
    change(&mut begun(), |fight, run| {
        fight.level = 4;
        let order = fight.opening_route(1).unwrap();
        let to = fight.crossings[order.route].at;
        let team = &mut fight.armies[0].sections[1];
        team.goal = 2;
        team.patrol = Some(order);
        team.at = to;
        fight.orders(run, Side::Ours, 1, 2);
        assert_eq!(fight.bound(Side::Ours, 1).1, to);
        fight.t += 10.;
        fight.orders(run, Side::Ours, 1, 2);
        assert_eq!(fight.bound(Side::Ours, 1).1, fight.posts[2].at);
        assert_eq!(fight.posts[2].holder, None);
        assert!(fight.armies[0].sections[1].back > fight.t);
    });
}

#[test]
fn only_live_reports_call_support_and_a_lost_spawn_recalls_it() {
    change(&mut begun(), |fight, run| {
        fight.level = 4;
        let order = fight.opening_route(1).unwrap();
        let to = fight.crossings[order.route].at;
        fight.armies[0].sections[1].patrol = Some(order);
        fight.friends[0].march.as_mut().unwrap().report = Some((to, run.t - 7.));
        assert_eq!(fight.reports(run, Side::Ours, to), 0.);
        fight.friends[0].march.as_mut().unwrap().report = Some((to, run.t));
        fight.orders(run, Side::Ours, 1, 2);
        assert!(fight.armies[0].sections[1].patrol.unwrap().support);
        for post in &mut fight.posts {
            post.holder = Some(Side::Theirs);
        }
        fight.orders(run, Side::Ours, 1, 2);
        assert!(fight.armies[0].sections[1].patrol.is_none());
    });
}

#[test]
fn one_soldier_on_the_flag_keeps_a_dispersed_section_in_the_capture() {
    change(&mut begun(), |fight, run| {
        fight.level = 4;
        let route = fight.opening_route(1).unwrap();
        let mark = fight.posts[1].at;
        fight.posts[1].near[0] = 1.;
        let team = &mut fight.armies[0].sections[1];
        team.patrol = Some(route);
        team.at = fight.posts[0].at;
        let soldier = fight.friends.iter_mut().find(|man| man.march.is_some_and(|march| march.section == 1)).unwrap();
        [soldier.x, soldier.z] = mark;
        soldier.march.as_mut().unwrap().patient = None;
        assert_eq!(fight.goal(run, Side::Ours, 1), 1);
        fight.orders(run, Side::Ours, 1, 1);
        assert!(fight.armies[0].sections[1].patrol.is_none());
        assert_eq!(fight.bound(Side::Ours, 1).1, mark);
    });
}

#[test]
fn a_late_push_pairs_available_sections_and_leaves_the_wing_alone() {
    change(&mut begun(), |fight, run| {
        fight.level = 4;
        fight.armies[0].sections[2].patrol = fight.opening_route(2);
        for team in &mut fight.armies[0].sections[..2] {
            team.patrol = None;
            team.at = fight.posts[1].at;
            team.orders = 0.;
        }
        assert_eq!(fight.counterattack(run, Side::Ours), None);
        fight.t = 60.;
        let (goal, pair) = fight.counterattack(run, Side::Ours).unwrap();
        assert_eq!(goal, 1);
        assert!(pair.contains(&0) && pair.contains(&1));
        fight.command(run, 0.01);
        for id in pair {
            assert_eq!(fight.bound(Side::Ours, id).1, fight.posts[1].at);
            assert_eq!(fight.pressing(Side::Ours, id, 1), id == 0);
            assert!(!fight.pressing(Side::Ours, id, 2));
        }
        assert!(!fight.pressing(Side::Ours, 2, 1));
        fight.t += 3.;
        assert!(!fight.pressing(Side::Ours, 0, 1));
        assert!(fight.pressing(Side::Ours, 1, 1));
        fight.t += 6.;
        assert!(!fight.pressing(Side::Ours, 0, 1));
        for post in &mut fight.posts {
            post.holder = Some(Side::Ours);
        }
        assert!(fight.counterattack(run, Side::Ours).is_none());
    });
}

#[test]
fn flag_contacts_are_not_reports_of_a_second_fight() {
    change(&mut begun(), |fight, run| {
        let here = fight.posts[1].at;
        fight.friends[0].march.as_mut().unwrap().report = Some((here, run.t));
        assert_eq!(fight.reports(run, Side::Ours, [here[0] + 58., here[1]]), 0.);
    });
}

#[test]
fn impossible_reinforcement_does_not_spend_the_wave_or_stack_soldiers() {
    change(&mut begun(), |fight, run| {
        let before = (fight.friends.len(), fight.armies[0].sent);
        assert_eq!(fight.muster(run, Side::Ours, 0, [9000., 9000.], 4, true), 0);
        assert_eq!((fight.friends.len(), fight.armies[0].sent), before);
    });
}

#[test]
fn jovian_takes_an_open_wing_on_a_route_where_the_default_would_go_inland() {
    change(&mut begun(), |fight, run| {
        fight.t = 12.;
        // Compare each surveyed approach to C with and without the preference, on the same roads.
        for row in 0..14 {
            for col in 0..14 {
                fight.armies[0].sections[0].at = [f64::from(col * 20 - 140), f64::from(row * 20 + 5)];
                fight.armies[0].next_directive = 100.;
                let Some((base, false)) = fight.sortie(run, Side::Ours, 0, 2) else { continue };
                fight.armies[0].next_directive = 5.;
                let Some((wing, true)) = fight.sortie(run, Side::Ours, 0, 2) else { continue };
                if matches!(fight.crossings[base.route].sector, 1 | 2) {
                    continue;
                }
                assert!(matches!(fight.crossings[wing.route].sector, 1 | 2));
                fight.orders(run, Side::Ours, 0, 2);
                assert!(fight.armies[0].directed(0));
                assert_eq!(fight.bound(Side::Ours, 0).1, fight.crossings[wing.route].at);
                assert_eq!(fight.armies[0].target(0), 2);
                // Normal fields have three sections. A second patrol would leave too few for the posts.
                assert!(fight.sortie(run, Side::Ours, 1, 2).is_none());
                return;
            }
        }
        panic!("the wing preference changed no routes");
    });
}

#[test]
fn dorset_can_redirect_a_quiet_patrol_but_cannot_extend_its_watch() {
    change(&mut begun(), |fight, run| {
        fight.t = 40.;
        fight.colours[0] = Gun::Dorset;
        let route = fight.crossings.iter().position(|point| point.sector == 1).unwrap();
        let other = fight.crossings.iter().position(|point| point.sector == 2).unwrap();
        let sighting = fight.crossings[route].at;
        let section = &mut fight.armies[0].sections[0];
        section.goal = 1;
        section.at = [0., 120.];
        section.patrol = Some(Patrol { route: other, arrived: None, support: false, until: 51. });
        let witness = |fight: &mut Conquest, when| {
            fight.friends[0].march.as_mut().unwrap().report = Some((sighting, when));
        };
        witness(fight, run.t - 4.);
        fight.orders(run, Side::Ours, 0, 1);
        assert_eq!(fight.bound(Side::Ours, 0).1, fight.crossings[other].at);
        assert!(!fight.armies[0].directed(0));
        witness(fight, run.t);
        fight.orders(run, Side::Ours, 0, 1);
        assert_eq!(fight.bound(Side::Ours, 0).1, sighting);
        assert!(fight.armies[0].directed(0));
        assert_eq!(fight.armies[0].sections[0].patrol.unwrap().until, 51.);
        fight.t = 51.;
        fight.orders(run, Side::Ours, 0, 1);
        fight.review_directive(run, Side::Ours);
        assert_eq!(fight.bound(Side::Ours, 0).1, fight.posts[1].at);
        assert!(!fight.armies[0].directed(0));
        assert!(fight.armies[0].sections[0].back >= fight.t + 15.);
    });
}

#[test]
fn a_dead_witness_and_a_sighting_in_the_ring_cannot_launch_a_scout_order() {
    change(&mut begun(), |fight, run| {
        fight.t = 40.;
        fight.colours[0] = Gun::Dorset;
        fight.armies[0].sections[0].at = [0., 120.];
        for dead in [false, true] {
            let to = if dead { fight.crossings[0].at } else { fight.posts[1].at };
            let witness = &mut fight.friends[0];
            witness.march.as_mut().unwrap().report = Some((to, run.t));
            if dead {
                witness.hp = 0.;
            }
            assert!(!fight.sortie(run, Side::Ours, 0, 1).is_some_and(|(_, directed)| directed));
        }
    });
}

// Keep the regular test roads, troop placement and starting flags. Enable the same roles
// a current five-post order assigns, without waiting for a whole battle to reach each alarm.
fn encirclement(fight: &mut Conquest) {
    fight.theater.enabled = true;
    fight.theater.variant = 4;
    fight.theater.assign(None);
    fight.t = 10.;
    for post in &mut fight.posts {
        post.near = [0.; 2];
    }
    for section in &mut fight.armies[1].sections {
        section.patrol = None;
        section.orders = 1.;
        section.goal = 4;
    }
}

#[test]
fn a_neutral_objective_under_pressure_calls_both_sections_on_one_order() {
    change(&mut begun(), |fight, run| {
        encirclement(fight);
        let enemy = Side::Theirs;
        assert_eq!(fight.counterattack(run, enemy), None);
        let [x, z] = fight.posts[2].at;
        (run.player.x, run.player.z) = (x, z);
        let (post, pair) = fight.counterattack(run, enemy).expect("C is being taken");
        assert_eq!(post, 2);
        let before = (fight.armies[1].sent, fight.armies[1].strength);
        fight.armies[1].sections[pair[0]].orders = 0.;
        fight.command(run, 0.01);
        for id in pair {
            let section = &fight.armies[1].sections[id];
            assert_eq!(section.goal, post);
            assert_eq!(section.push.map(|push| push.1), Some(fight.t + 8.));
        }
        assert_eq!(fight.armies[1].sections[pair[1]].orders, 0.99);
        assert_eq!((fight.armies[1].sent, fight.armies[1].strength), before);
        fight.theater.event = 2;
        fight.theater.target = 2;
        assert_eq!(fight.counterattack(run, enemy), None, "no orders into Fleetfall");
    });
}

#[test]
fn a_counteroffensive_turns_back_to_save_the_last_garrison() {
    change(&mut begun(), |fight, run| {
        encirclement(fight);
        let enemy = Side::Theirs;
        fight.theater.counter = true;
        for post in &mut fight.posts[..4] {
            *post = Post::new(post.at, Some(Side::Ours));
        }
        assert_eq!(fight.counterattack(run, enemy).unwrap().0, 3);
        assert_eq!(fight.relief_goal(run, enemy, 0), 3);
        fight.posts[3] = Post::new(fight.posts[3].at, Some(enemy));
        assert_eq!(fight.priority_post(run, enemy), None, "the counterattack recovered D");
        fight.posts[3] = Post::new(fight.posts[3].at, Some(Side::Ours));
        for section in &mut fight.armies[1].sections {
            section.goal = 3;
        }
        fight.posts[4].tend([2., 0.], fight.t, 1.);
        assert_eq!(fight.counterattack(run, enemy).unwrap().0, 4);
        assert_eq!(fight.relief_goal(run, enemy, 0), 4);
        fight.posts[4] = Post::new(fight.posts[4].at, Some(Side::Ours));
        assert_eq!(fight.counterattack(run, enemy).unwrap().0, 3);
        fight.theater.counter = false;
        assert!(fight.counterattack(run, enemy).is_some(), "a sweep can still be broken");
        fight.won = Some(fight.t);
        assert!(fight.counterattack(run, enemy).is_none());
    });
}

#[test]
fn earlier_pairs_and_wave_intervals_are_for_current_enemy_orders_only() {
    change(&mut begun(), |fight, run| {
        let enemy = Side::Theirs;
        fight.t = 30.;
        assert!(fight.counterattack(run, enemy).is_none());
        assert_eq!(fight.wave_gap(enemy, true, true), 9.);
        encirclement(fight);
        for (level, start, normal, depleted, fallback) in [
            (0, 55., 9., 9., 9. * 1.7),
            (1, 26., 7.5, 5.5, 10.5),
            (2, 20., 6.5, 4.5, 9.),
            (3, 20., 6.5, 4.5, 9.),
            (4, 20., 6.5, 4.5, 9.),
        ] {
            fight.level = level;
            fight.t = start - 0.1;
            assert!(fight.counterattack(run, enemy).is_none());
            fight.t = start;
            assert!(fight.counterattack(run, enemy).is_some());
            assert_eq!(fight.wave_gap(enemy, true, false), normal);
            assert_eq!(fight.wave_gap(enemy, true, true), depleted);
            assert_eq!(fight.wave_gap(enemy, false, true), fallback);
        }
        fight.level = 1;
        assert!(fight.counterattack(run, Side::Ours).is_none());
        assert_eq!(fight.wave_gap(Side::Ours, true, true), 9.);
        assert_eq!(fight.wave_gap(Side::Ours, false, true), 9. * 1.7);
    });
}

#[test]
fn normal_relief_needs_two_active_soldiers_near_the_target_and_a_safe_approach() {
    change(&mut begun(), |fight, run| {
        encirclement(fight);
        let (enemy, home, point) = (Side::Theirs, fight.posts[4].at, fight.posts[2].at);
        fight.t = 70.;
        for soldier in &mut run.host[..2] {
            (soldier.x, soldier.z) = (point[0] + 41., point[1]);
        }
        assert!(fight.approach(run, enemy, home, point, false).is_none());
        run.host[0].x -= 3.;
        assert!(fight.approach(run, enemy, home, point, false).is_none());
        run.host[1].x -= 3.;
        assert!(fight.approach(run, enemy, home, point, true).is_none());
        let at = (0..10).find_map(|_| fight.approach(run, enemy, home, point, false)).expect("a supported approach");
        assert!((56. ..=80.).contains(&apart(at, point)));
        assert!(fight.posts.iter().all(|post| apart(at, post.at) > 38.));
        (run.player.x, run.player.z) = (at[0] + 61., at[1]);
        assert!(!fight.clear_relief(run, enemy, at));
        fight.level = 0;
        assert!(fight.approach(run, enemy, home, point, false).is_none());
    });
}
