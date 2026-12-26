//! Give the same force different orders on the same set of baked roads.
use super::*;
use crate::conquest::tests::{begun, change};
use crate::json::{Fingerprint, Text};

fn line(fight: &mut Conquest, faction: Gun) {
    fight.t = 10.;
    fight.colours[0] = faction;
    for (id, team) in fight.armies[0].sections.iter_mut().enumerate() {
        team.at = [0., 160.];
        team.goal = if id == 1 { 1 } else { 0 };
    }
}

#[test]
fn crimson_redirects_just_one_section_and_stops_when_the_point_falls() {
    change(&mut begun(), |fight, run| {
        line(fight, Gun::Crimson);
        let before = fight.armies[0].clone();
        fight.orders(run, Side::Ours, 0, 2);
        let army = &fight.armies[0];
        assert_eq!(army.target(0), 1);
        assert_eq!(army.target(1), 1);
        assert!(army.directed(0) && !army.directed(1));
        assert_eq!(
            (army.strength, army.most, army.sent, army.wave),
            (before.strength, before.most, before.sent, before.wave)
        );
        assert!(!fight.can_direct(run, Side::Ours, 2));
        fight.posts[1].holder = Some(Side::Ours);
        fight.review_directive(run, Side::Ours);
        assert!(fight.armies[0].directive.is_none());
        assert!(!fight.can_direct(run, Side::Ours, 2));
        fight.t += INTERVAL;
        assert!(fight.can_direct(run, Side::Ours, 2));
    });
}

#[test]
fn a_column_does_not_follow_a_lone_survivor_or_draw_a_third_section() {
    change(&mut begun(), |fight, run| {
        line(fight, Gun::Crimson);
        fight.armies[0].sections[1].count = 1;
        assert_eq!(fight.field_post(run, Side::Ours, 0, 2), None);
        fight.armies[0].sections[1].count = 2;
        fight.armies[0].sections[2].goal = 1;
        assert_eq!(fight.field_post(run, Side::Ours, 0, 2), None);
        fight.armies[0].sections[2].goal = 0;
        fight.armies[0].sections[0].at = fight.posts[2].at;
        assert_eq!(fight.field_post(run, Side::Ours, 0, 2), None);
    });
}

#[test]
fn saturnian_relief_ends_with_the_threat_or_its_deadline() {
    for secured in [true, false] {
        change(&mut begun(), |fight, run| {
            line(fight, Gun::Saturnian);
            fight.armies[0].sections[0].goal = 2;
            assert_eq!(fight.field_post(run, Side::Ours, 0, 2), None);
            fight.posts[0].near = [0., 2.];
            fight.orders(run, Side::Ours, 0, 2);
            assert_eq!(fight.bound(Side::Ours, 0).0, 0);
            assert!(fight.armies[0].directed(0));
            if secured {
                fight.posts[0].near = [1., 0.];
            } else {
                fight.t += COMMIT;
            }
            fight.review_directive(run, Side::Ours);
            assert!(fight.armies[0].directive.is_none());
        });
    }
}

#[test]
fn the_threatened_last_garrison_and_a_live_push_take_priority() {
    change(&mut begun(), |fight, run| {
        line(fight, Gun::Crimson);
        fight.armies[0].sections[0].push = Some((2, fight.t + 2., true));
        assert_eq!(fight.field_post(run, Side::Ours, 0, 2), None);
        fight.t += 3.;
        fight.orders(run, Side::Ours, 0, 2);
        assert!(fight.armies[0].directed(0));
        fight.posts[0].tend([0., 1.], fight.t, 1.);
        fight.review_directive(run, Side::Ours);
        assert!(fight.armies[0].directive.is_none());
        fight.t += INTERVAL;
        assert!(!fight.can_direct(run, Side::Ours, 0));
    });
}

#[test]
fn a_disrupted_force_does_not_recycle_a_special_order() {
    change(&mut begun(), |fight, run| {
        line(fight, Gun::Crimson);
        for case in 0..6 {
            let mut field = fight.clone();
            field.orders(run, Side::Ours, 0, 2);
            assert!(field.armies[0].directed(0));
            match case {
                0 => field.armies[0].sections[0].count = 1,
                1 => field.armies[0].sections[0].goal = 2,
                2 => field.armies[0].strength = field.armies[0].full * 0.12,
                3 => field.won = Some(field.t),
                4 => field.armies[0].sections[1].goal = 2,
                _ => field.posts[0].holder = None,
            }
            field.review_directive(run, Side::Ours);
            assert!(field.armies[0].directive.is_none());
            assert!(!field.can_direct(run, Side::Ours, 1));
        }
    });
}

#[test]
fn a_capturing_section_cannot_be_redirected_even_with_its_centre_outside() {
    change(&mut begun(), |fight, run| {
        line(fight, Gun::Crimson);
        fight.posts[2].near[0] = 1.;
        let man = &mut fight.friends[0];
        [man.x, man.z] = fight.posts[2].at;
        assert_eq!(fight.committed(run, Side::Ours, 0), Some(2));
        fight.orders(run, Side::Ours, 0, 2);
        assert_eq!(fight.bound(Side::Ours, 0).0, 2);
        assert!(fight.armies[0].directive.is_none());
    });
}

#[test]
fn the_room_compares_both_orders_but_the_page_sees_just_the_allied_assignment() {
    change(&mut begun(), |fight, _| {
        let show = |fight: &Conquest| {
            let mut text = Text::default();
            fight.write_directive(&mut Writer::new(&mut text));
            let mut print = Fingerprint::default();
            fight.write_directive(&mut Writer::new(&mut print));
            (text.0, print.0)
        };
        let (_, original) = show(fight);
        fight.direct(Side::Theirs, 2, 3, Some(1));
        let (text, hidden) = show(fight);
        assert!(text.is_empty());
        assert_ne!(original, hidden);
        fight.direct(Side::Ours, 1, 0, Some(2));
        assert_eq!(show(fight).0, r#""directive":{"section":1,"post":0}"#);
        fight.won = Some(fight.t);
        assert!(show(fight).0.is_empty());
    });
}

#[test]
fn a_saturnian_guard_needs_two_live_witnesses_or_an_alarm_at_a_held_post() {
    change(&mut begun(), |fight, run| {
        line(fight, Gun::Saturnian);
        let [x, z] = fight.posts[0].at;
        let sighting = |fight: &mut Conquest, gap, time| {
            fight.friends[0].march.as_mut().unwrap().report = Some(([x + gap, z], time));
        };
        fight.friends[1].march.as_mut().unwrap().report = Some(([x + 36., z], run.t));
        assert_eq!(fight.field_post(run, Side::Ours, 0, 2), None);
        for (gap, when) in [(65., run.t), (32., run.t - 4.)] {
            sighting(fight, gap, when);
            assert_eq!(fight.field_post(run, Side::Ours, 0, 2), None);
        }
        sighting(fight, 32., run.t);
        fight.orders(run, Side::Ours, 0, 2);
        assert!(fight.armies[0].directed(0));
        assert_eq!(fight.bound(Side::Ours, 0).0, 0);
        fight.posts[0].holder = None;
        fight.review_directive(run, Side::Ours);
        assert!(fight.armies[0].directive.is_none());
    });
}

#[test]
fn every_foundry_fields_the_same_opening_force_at_each_difficulty() {
    use crate::conquest::tests::{deployed, land, orders};
    use crate::conquest::{GARRISON, LEVELS};
    use crate::tables::FACTION_KEYS;

    let mut ground = land(5);
    for (level, rules) in LEVELS.iter().enumerate() {
        for attacks in [true, false] {
            let mut bytes = orders(7, level as i32, attacks);
            let garrison = if attacks { Side::Theirs } else { Side::Ours };
            bytes[28..32].copy_from_slice(&(garrison as i32 + 1).to_le_bytes());
            let start = deployed(&mut ground, &bytes);
            let mut reference = None;
            for ours in FACTION_KEYS {
                for theirs in FACTION_KEYS.into_iter().filter(|&faction| faction != ours) {
                    change(&mut start.clone(), |fight, run| {
                        fight.colours = [ours, theirs];
                        fight.open(run);
                        fight.count(run);
                        let forces = Side::BOTH.map(|side| {
                            let army = fight.army(side);
                            let extra = if side == garrison { GARRISON } else { 0. };
                            assert_eq!(army.full, rules.strength[side as usize] + extra);
                            assert_eq!(army.most, rules.most[side as usize]);
                            let positions: Vec<_> = fight.soldiers(run, side).map(|man| [man.x, man.z]).collect();
                            assert!(!positions.is_empty());
                            (army.clone(), positions, fight.tempo(side))
                        });
                        assert_eq!(reference.get_or_insert_with(|| forces.clone()), &forces);
                    });
                }
            }
        }
    }
}
