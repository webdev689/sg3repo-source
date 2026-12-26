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
