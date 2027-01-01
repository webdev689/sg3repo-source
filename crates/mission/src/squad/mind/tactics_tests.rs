//! Watch the soldiers act on the same field and clock as a mission. Freeze only the enemies' feet.
use super::*;
use crate::Options;
use crate::foes::spoor::{Entry, Spoor};
use crate::land::{field, ground};
use crate::operation::Operation;
use crate::parts::{Spot, Volley};
use crate::squad::Kits;
use crate::tick::DT;
use crate::vehicle::{Frame, Vehicle};

const HERE: [f64; 2] = [0., 150.];

fn field_with(solids: &[ground::Solid], count: usize) -> Run {
    let mut run = Run::at_title(None, Options::default(), 21);
    let mut land = field::land(solids);
    let sortie = Operation::read(&field::orders(1), &mut land).unwrap();
    run.deploy(land, sortie);
    run.muster(&Kits { mates: field::kits(count), ..Default::default() });
    run.host.clear();
    run.player.x = -3.;
    let mates = &mut run.squad.as_mut().unwrap().mates;
    for (index, mate) in mates.iter_mut().enumerate() {
        mate.body.x = 4. * index as f64;
        mate.body.z = HERE[1];
        mate.mind.looks = 0.;
    }
    run
}

fn spawn(run: &mut Run, kind: Kind, [x, z]: [f64; 2]) -> usize {
    let index = run.spawn(kind, x, z, 0.);
    run.host[index].t = 1.;
    run.host[index].hp = 99.;
    run.host[index].full = 99.;
    index
}

fn step(run: &mut Run, ticks: usize) {
    for _ in 0..ticks {
        run.t += DT;
        run.tick_squad(false, DT);
    }
}

fn pick(run: &Run) -> Option<usize> {
    run.squad.as_ref().unwrap().pick(run, 0)
}

fn first(run: &Run) -> &Mate {
    &run.squad.as_ref().unwrap().mates[0]
}

#[test]
fn the_mark_expires_and_a_close_rush_takes_precedence_even_before_that() {
    let mut run = field_with(&[], 1);
    let near = spawn(&mut run, Kind::Husk, [-3., 144.]);
    let far = spawn(&mut run, Kind::Husk, [6., 136.]);
    let mark = run.host[far].id;
    assert_eq!(pick(&run), Some(near));
    run.squad.as_mut().unwrap().mates[0].focus = Some((mark, 7.));
    assert_eq!(pick(&run), Some(far));
    run.host[near].x = 0.;
    run.host[near].z = 148.;
    assert_eq!(pick(&run), Some(near));
    run.host[near].z = 144.;
    assert_eq!(pick(&run), Some(far));
    run.t = 7.;
    assert_eq!(pick(&run), Some(near));
    step(&mut run, 1);
    assert!(first(&run).focus.is_none());
    run.squad.as_mut().unwrap().mates[0].focus = Some((mark, 12.));
    run.host[far].hp = 0.;
    step(&mut run, 13);
    assert!(first(&run).focus.is_none());
}

#[test]
fn a_rescuer_is_covered_before_the_nearest_ordinary_target() {
    let mut run = field_with(&[], 2);
    let near = spawn(&mut run, Kind::Husk, [0., 145.]);
    let danger = spawn(&mut run, Kind::Husk, [8., 148.]);
    run.host[danger].prey = 2;
    assert_eq!(pick(&run), Some(near));
    run.squad.as_mut().unwrap().mates[1].errand = Some(0);
    assert_eq!(pick(&run), Some(danger));
}

#[test]
fn a_clear_lane_beats_a_blocked_mark_and_no_shot_can_wake_a_sleeping_ward() {
    let mut run = field_with(&[], 1);
    let near = spawn(&mut run, Kind::Husk, [0., 142.]);
    let far = spawn(&mut run, Kind::Husk, [5., 139.]);
    let mark = run.host[near].id;
    run.squad.as_mut().unwrap().mates[0].focus = Some((mark, 7.));
    assert_eq!(pick(&run), Some(near));
    (run.player.x, run.player.z) = (0., 147.);
    assert_eq!(pick(&run), Some(far));
    run.player.x = -3.;
    run.host[near].spoor = Some(Spoor::new(1, [0., 12., 142.], Entry::Dormant));
    assert_eq!(pick(&run), Some(far));
    run.host[far].hp = 0.;
    step(&mut run, 90);
    assert_eq!(pick(&run), None);
    assert!(first(&run).trace.is_none());
}

#[test]
fn a_screened_rifle_steps_to_a_second_angle_before_firing() {
    let mut run = field_with(&[], 1);
    (run.player.x, run.player.z) = (0., 147.);
    spawn(&mut run, Kind::Husk, [0., 136.]);
    step(&mut run, 2);
    assert!(first(&run).trace.is_none());
    assert_eq!(first(&run).mind.bound.unwrap().why, Purpose::Sidestep);
    step(&mut run, 47);
    assert!(first(&run).body.x.abs() > 0.8);
    assert!(first(&run).trace.is_some());
}

#[test]
fn a_wall_or_parked_hull_blocks_a_marked_shot() {
    for wall in [true, false] {
        let walls = [(0, [0., 12., 145.], [6., 5., 0.5], 0.)];
        let mut run = field_with(if wall { &walls } else { &[] }, 1);
        let id = spawn(&mut run, Kind::Husk, [0., 138.]);
        let mate = &mut run.squad.as_mut().unwrap().mates[0];
        mate.order = Order::Hold([0., 12., 150.]);
        mate.focus = Some((run.host[id].id, 7.));
        if !wall {
            run.vehicles.push(Vehicle::new(10, Frame::Mastiff, None, [0., 12., 145.], 0.));
        }
        assert_eq!(pick(&run), None);
        step(&mut run, 90);
        assert!(first(&run).trace.is_none());
    }
}

#[test]
fn a_wounded_rifleman_takes_a_real_wall_and_treats_the_wound() {
    let mut run = field_with(&[(0, [2.8, 12., 149.], [2.8, 4., 0.5], 0.)], 1);
    spawn(&mut run, Kind::Soldier, [0., 135.]);
    let mate = &mut run.squad.as_mut().unwrap().mates[0];
    mate.patches = 1;
    mate.body.hp = 27.;
    step(&mut run, 1);
    assert_eq!(first(&run).mind.bound.unwrap().why, Purpose::Cover);
    step(&mut run, 68);
    let mate = first(&run);
    assert!(mate.body.x > 1.3 && mate.body.hp > 27.);
    assert_eq!(mate.patches, 0);
    assert!(!run.land.as_ref().unwrap().sees(&run.damage, mate.eye(), [0., 13., 135.]));
}

#[test]
fn a_guard_leaves_the_shock_lane_and_returns_to_the_ordered_post() {
    let mut run = field_with(&[], 1);
    let post = Order::Hold([0., 12., 150.]);
    run.squad.as_mut().unwrap().mates[0].order = post;
    let boss = spawn(&mut run, Kind::Bulwark, [0., 140.]);
    run.host[boss].volley = Some(Volley {
        tracks: alloc::vec![[Spot { x: 0., z: 140. }, Spot { x: 0., z: 153. }]],
        radius: 1.3,
        phase: 1,
        power: 26.,
        start: 0.,
        finish: 1.,
    });
    step(&mut run, 45);
    assert!(first(&run).body.x.abs() > 1.3);
    assert_eq!(first(&run).order, post);
    step(&mut run, 160);
    assert!(apart(first(&run).at(), HERE) < 0.9);
    assert_eq!(first(&run).order, post);
}

#[test]
fn stagger_short_magazines_but_never_wait_on_an_empty_one() {
    let mut run = field_with(&[], 2);
    for mate in &mut run.squad.as_mut().unwrap().mates {
        mate.rounds = 1;
    }
    step(&mut run, 1);
    assert_eq!(first(&run).action, Action::Reload);
    assert_ne!(run.squad.as_ref().unwrap().mates[1].action, Action::Reload);
    run.squad.as_mut().unwrap().mates[1].rounds = 0;
    step(&mut run, 1);
    assert_eq!(run.squad.as_ref().unwrap().mates[1].action, Action::Reload);
}

#[test]
fn an_aimed_rifle_gets_room_even_between_fights() {
    let mut run = field_with(&[], 1);
    (run.player.x, run.player.z, run.player.yaw, run.aim) = (0., 153., 0., 1.);
    step(&mut run, 1);
    assert_eq!(first(&run).mind.bound.unwrap().why, Purpose::Sidestep);
    step(&mut run, 28);
    assert!(first(&run).body.x.abs() > 0.9);
}

#[test]
fn a_guard_stays_clear_until_the_advertised_grenade_impact() {
    use crate::assault::{Cast, library::Move};
    let mut run = field_with(&[], 1);
    let guard = Order::Hold([0., 12., 150.]);
    run.squad.as_mut().unwrap().mates[0].order = guard;
    let soldier = spawn(&mut run, Kind::Soldier, [0., 134.]);
    let cast = Cast::base(&run.host[soldier], Move::Grenade, 0., 0, [0., 12., 150.]);
    run.host[soldier].intent.cast = Some(alloc::boxed::Box::new(cast));
    step(&mut run, 91);
    assert!(apart(first(&run).at(), HERE) > Move::Grenade.spec().radius);
    assert_eq!(first(&run).order, guard);
    run.host.clear();
    step(&mut run, 130);
    assert!(apart(first(&run).at(), HERE) < 0.9);
}

#[test]
fn a_dodge_expires_upstairs_even_when_the_stair_guide_owns_steering() {
    let mut run = field_with(&[], 1);
    run.stand_on(crate::land::vertical::tests::tower(0.));
    (run.player.x, run.player.z, run.player.motion.height, run.player.y) = (0., 4.6, 0., 1.61);
    let mate = &mut run.squad.as_mut().unwrap().mates[0];
    (mate.body.x, mate.body.z, mate.body.motion.height, mate.body.y) = (2.6, -3.6, 6.4, 8.01);
    mate.order = Order::Hold([2.6, 6.4, -3.6]);
    mate.mind.bound = Some(Bound { to: mate.at(), until: run.t + DT, why: Purpose::Dodge });
    assert!(!mate.mind.can_spot());
    step(&mut run, 2);
    assert!(first(&run).body.motion.height > 6.);
    assert!(first(&run).mind.can_spot());
}

#[test]
fn a_crowd_behind_one_wall_does_not_hide_a_visible_flank_or_interrupt_an_open_burst() {
    let mut run = field_with(&[(0, [0., 12., 146.], [6., 5., 0.5], 0.)], 1);
    for index in 0..10 {
        spawn(&mut run, Kind::Husk, [0., 144. - f64::from(index) * 0.2]);
    }
    let flank = spawn(&mut run, Kind::Husk, [14., 150.]);
    assert_eq!(pick(&run), Some(flank));
    let mate = &mut run.squad.as_mut().unwrap().mates[0];
    mate.mind.target = Some(run.host[flank].id);
    // The old target remains visible even when a higher scoring mob also fills that direction.
    run.host[flank].x = 12.;
    run.host[flank].z = 137.;
    assert_eq!(pick(&run), Some(flank));
}

#[test]
fn a_short_range_guard_does_not_lock_onto_a_mark_outside_firing_range() {
    let mut run = field_with(&[], 1);
    let far = spawn(&mut run, Kind::Husk, [0., 115.]);
    let mate = &mut run.squad.as_mut().unwrap().mates[0];
    mate.kit = crate::armory::Loadout::new(crate::tables::Gun::Dorset, 7, 0).unwrap();
    mate.order = Order::Hold([0., 12., 150.]);
    mate.focus = Some((run.host[far].id, 12.));
    assert_eq!(pick(&run), None);
    let close = spawn(&mut run, Kind::Husk, [4., 139.]);
    assert_eq!(pick(&run), Some(close));
    run.host[far].z = 136.;
    assert_eq!(pick(&run), Some(far));
}

#[test]
fn a_guard_picks_one_safe_destination_between_overlapping_shock_lanes() {
    let mut run = field_with(&[], 1);
    run.squad.as_mut().unwrap().mates[0].order = Order::Hold([0., 12., 150.]);
    for x in [0., 3.4] {
        let boss = spawn(&mut run, Kind::Bulwark, [x, 140.]);
        run.host[boss].volley = Some(Volley {
            tracks: alloc::vec![[Spot { x, z: 140. }, Spot { x, z: 154. }]],
            radius: 1.3,
            phase: 1,
            power: 26.,
            start: 0.,
            finish: 1.,
        });
    }
    step(&mut run, 1);
    let bound = first(&run).mind.bound.unwrap();
    assert_eq!(bound.why, Purpose::Dodge);
    assert!(run.host.iter().all(|foe| !foe.volley.as_ref().unwrap().warns(bound.to, 0.45)));
    step(&mut run, 12);
    assert_eq!(first(&run).mind.bound, Some(bound));
}

#[test]
fn a_following_rifle_catches_up_under_fire_and_a_forced_look_stays_staggered() {
    let mut run = field_with(&[], 2);
    run.player.x = -9.;
    spawn(&mut run, Kind::Husk, [0., 140.]);
    step(&mut run, 1);
    let mates = &run.squad.as_ref().unwrap().mates;
    assert!(mates[0].mind.target.is_some());
    assert!(mates[0].sprint && mates[0].body.vx < 0.);
    assert!(mates[0].mind.looks > mates[1].mind.looks);
}

#[test]
fn losing_a_target_between_looks_stops_a_burst_immediately() {
    let mut run = field_with(&[], 1);
    let id = spawn(&mut run, Kind::Husk, [0., 142.]);
    let mate = &mut run.squad.as_mut().unwrap().mates[0];
    let before = mate.rounds;
    mate.mind.looks = 0.1;
    mate.mind.target = Some(run.host[id].id);
    mate.mind.aimed = 1.;
    mate.mind.pull = 2;
    run.host[id].appearance = 0.;
    run.host[id].t = -0.3;
    step(&mut run, 1);
    assert_eq!(first(&run).rounds, before);
    assert_eq!(first(&run).mind.target, None);
    assert_eq!(first(&run).mind.pull, 0);
}

#[test]
fn a_dressing_begun_before_a_lift_is_finished_under_the_load() {
    let mut run = field_with(&[], 2);
    run.drop_mate(1);
    let mate = &mut run.squad.as_mut().unwrap().mates[0];
    (mate.body.hp, mate.mind.mending) = (40., Some(0.1));
    run.command(crate::Command::Evacuate);
    step(&mut run, 420);
    let squad = run.squad.as_ref().unwrap();
    assert!(squad.carries(squad.mates[0].slot));
    assert!(first(&run).body.hp > 40. && first(&run).mind.mending.is_none());
}

#[test]
fn memory_changes_fire_and_formation_but_never_overrides_a_mark_or_hold() {
    use crate::soldier::{Role, Style, Tactics};
    let mut run = field_with(&[], 1);
    run.player.z = 150.;
    let near = spawn(&mut run, Kind::Husk, [0., 144.]);
    run.host[near].prey = 1;
    let danger = spawn(&mut run, Kind::Husk, [-4., 143.]);
    run.host[danger].prey = 0;
    let before = run.squad.as_mut().unwrap();
    before.mates[0].soldier.role = Some(Role::Scout);
    assert_eq!(pick(&run), Some(near));
    let mut squad = run.squad.take().unwrap();
    let orders = Tactics {
        priority: 0,
        plans: [0; 3],
        style: Style::Guard,
        caution: 80,
        resolve: 42,
        rescue: 90,
        focus: 50,
        drill: None,
    };
    squad.mates[0].soldier.tactics = Some(orders);
    assert_eq!(squad.pick(&run, 0), Some(danger));
    let guard = squad.goal(&run, 0, None);
    squad.mates[0].soldier.tactics = Some(Tactics { style: Style::Flank, ..orders });
    let flank = squad.goal(&run, 0, None);
    assert!(apart(guard.at, flank.at) > 1.);
    squad.mates[0].soldier.tactics = Some(orders);
    squad.mates[0].focus = Some((run.host[near].id, 7.));
    assert_eq!(squad.pick(&run, 0), Some(near));
    squad.mates[0].order = Order::Hold([3., 12., 146.]);
    assert_eq!(squad.goal(&run, 0, None).at, [3., 146.]);
}

#[test]
fn two_equally_trained_volunteers_change_places_after_a_loss() {
    use crate::soldier::{Role, Style, Tactics};
    for (rescue, expected) in [(0, 0), (100, 1)] {
        let mut run = field_with(&[], 2);
        run.player.z = 150.;
        let squad = run.squad.as_mut().unwrap();
        squad.mates[1].body.x = 0.2;
        for mate in &mut squad.mates {
            mate.soldier.role = Some(Role::Scout);
        }
        squad.mates[1].soldier.tactics = Some(Tactics {
            priority: 0,
            plans: [0; 3],
            style: Style::Support,
            caution: 50,
            resolve: 50,
            rescue,
            focus: 50,
            drill: None,
        });
        run.drop_player();
        step(&mut run, 1);
        assert_eq!(run.squad.as_ref().unwrap().mates[expected].errand, Some(0));
    }
}

#[path = "drill_tests.rs"]
mod drill_tests;
#[path = "learning_tests.rs"]
mod learning_tests;

#[test]
fn a_crowd_that_slides_about_at_a_gate_has_it_opened_once_the_way_out_closes() {
    let mut run = field_with(&[], 3);
    let squad = run.squad.as_mut().unwrap();
    for mate in &mut squad.mates {
        (mate.mind.moving, mate.mind.stuck) = (true, 0.);
    }
    assert_eq!(squad.stopped(false).count(), 0);
    assert_eq!(squad.stopped(true).count(), 3);
    squad.mates[0].mind.moving = false;
    assert_eq!(squad.stopped(true).count(), 2, "whoever has arrived opens nothing");
}
