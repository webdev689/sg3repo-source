//! A short open approach with a post at each end. Use a high ground datum so cover, tracers and suppression
//! cannot accidentally measure from the world's origin.
use super::*;
use crate::conquest::{
    FORM, March,
    tests::{change, conquest, deployed, ticks},
};
use crate::events::Held;
use crate::faction::Impact;
use crate::land::ground::{self, Bytes, Ground, Solid};
use crate::ordnance::{ARTILLERY, LOCK};
use crate::parts::Trace;
use crate::rank::Rank;
use crate::tables::Gun;
use crate::vehicle::{Frame, Vehicle};

const FLOOR: f64 = 21.;

fn field(solids: &[Solid]) -> Run {
    let bytes = ground::bytes(&Ground {
        west: -60,
        north: -60,
        side: 121,
        height: &|_, _| FLOOR,
        flags: &|_, _| 0,
        sides: &[(0., 60.), (90., 60.), (180., 60.), (270., 60.)],
        solids,
    });
    let mut land = Land::read(&bytes).expect("test ground");
    let mut out = Bytes::default();
    for value in [FORM, 7, 90, 1, 1, 3, 1, 0] {
        out.whole(value);
    }
    for at in [0., -42., 0., -52., 30.] {
        out.metres(at);
    }
    out.whole(3);
    for (x, z, side) in [(0., -45., 1), (38., 0., 0), (0., 45., 2)] {
        out.metres(x);
        out.metres(z);
        out.whole(side);
    }
    out.whole(0);
    out.whole(0);
    let mut run = deployed(&mut land, &out.0);
    ticks(&mut run, 1, Held::default());
    change(&mut run, |fight, run| {
        run.host.clear();
        fight.friends.clear();
    });
    run
}

fn recruit(run: &mut Run, class: Class, side: Side, [x, z]: Point) -> Enemy {
    let index = run.enlist(class, Rank::Minor, x, z, 0.);
    let mut soldier = run.host.remove(index);
    soldier.march = Some(March::new(side, 0, soldier.id));
    soldier.status = Status::Idle;
    soldier.t = 3.;
    soldier.cool = 0.;
    soldier
}

#[test]
fn sections_split_both_flanks_and_cover_them_then_close_ranks_after_a_loss() {
    let mut run = field(&[]);
    for class in [Class::Light, Class::Light, Class::Light, Class::Heavy] {
        let soldier = recruit(&mut run, class, Side::Theirs, [0., 0.]);
        run.host.push(soldier);
    }
    let tasks = |run: &Run, i: usize| {
        let soldier = &run.host[i];
        conquest(run).section(run, soldier, &soldier.rifle.unwrap(), &soldier.march.unwrap()).0
    };
    assert_eq!(tasks(&run, 0), Task::Assault);
    assert_eq!(tasks(&run, 1), Task::Flank(1.));
    assert_eq!(tasks(&run, 2), Task::Flank(-1.));
    assert_eq!(tasks(&run, 3), Task::Support);
    run.host[3].rifle.as_mut().unwrap().class = Class::Scout;
    assert_eq!(tasks(&run, 3), Task::Watch);
    run.host[0].hp = 0.;
    assert_eq!(tasks(&run, 1), Task::Assault);
    run.host[1].hp = 0.;
    run.host[2].hp = 0.;
    assert_eq!(tasks(&run, 3), Task::Assault);
}

#[test]
fn the_same_target_draws_the_flankers_to_opposite_sides_of_a_clear_approach() {
    let mut run = field(&[]);
    change(&mut run, |fight, run| {
        let foe = recruit(run, Class::Light, Side::Theirs, [0., 0.]);
        let mark = [0., -24.];
        let land = run.land.as_deref().unwrap();
        for sign in [1., -1.] {
            let orders = Orders {
                task: Task::Flank(sign),
                against: mark,
                post: [0., -45.],
                road: 0,
                holding: false,
                pinned: false,
                base: None,
            };
            let spot = fight.bounds(run, land, &foe, &foe.march.unwrap(), orders).unwrap();
            assert!(spot[0] * sign < -1. && spot[1] < 0., "wrong side or retreating {spot:?}");
        }
    });
}

#[test]
fn a_sighting_reaches_only_nearby_section_members_and_never_grants_a_shot_through_cover() {
    let mut run = field(&[(1, [0., FLOOR, -7.], [6., 3., 1.], 0.)]);
    let target = recruit(&mut run, Class::Light, Side::Ours, [0., -15.]);
    let mut scout = recruit(&mut run, Class::Scout, Side::Theirs, [12., 0.]);
    let mut rifleman = recruit(&mut run, Class::Light, Side::Theirs, [0., 0.]);
    let mut gun = rifleman.rifle.unwrap();
    change(&mut run, |fight, run| {
        fight.friends.push(target.clone());
        let mut report = scout.march.unwrap();
        fight.look(run, &scout, Class::Scout, &mut report);
        assert_eq!(report.mark, Some(target.id));
        scout.march = Some(report);
        run.host.push(scout);
        let mut orders = rifleman.march.unwrap();
        fight.look(run, &rifleman, gun.class, &mut orders);
        assert_eq!(orders.mark, None);
        let recall = |run: &Run, orders: &March| fight.section(run, &rifleman, &gun, orders).1;
        assert_eq!(recall(run, &orders), Some([0., -15.]));
        run.host[0].x = 40.;
        assert_eq!(recall(run, &orders), None);
        run.host[0].x = 12.;
        orders.section = 1;
        assert_eq!(recall(run, &orders), None);
        orders.section = 0;
        run.t += 4.;
        assert_eq!(recall(run, &orders), None);
        // The target takes cover between the last look and this shot.
        orders.mark = Some(target.id);
        fight.skirmish(run, &mut rifleman, &mut gun, orders);
        assert_eq!(gun.fired, None);
        run.land.as_mut().unwrap().field.ram(0, [0., FLOOR + 1., -7.], [0., -1.], run.t);
        fight.skirmish(run, &mut rifleman, &mut gun, orders);
        assert_eq!(gun.fired, Some(run.t));
        assert_eq!(gun.launch, [0., FLOOR + MUZZLE, 0.]);
        assert_ne!(gun.impact, Some(Impact::Surface));
        rifleman.rifle = Some(gun);
        rifleman.x += 1.;
        run.host.push(rifleman);
    });
    assert!(run.state_json().contains("\"launch\":[0,22.42,0]"));
    run.t += 0.26;
    assert!(!run.state_json().contains("\"launch\":"));
}

#[test]
fn a_pinned_soldier_takes_the_shielded_face_and_drops_it_when_the_wall_falls() {
    let mut run = field(&[(1, [0., FLOOR, -7.], [6., 2.2, 0.8], 0.22)]);
    change(&mut run, |fight, run| {
        let foe = recruit(run, Class::Light, Side::Theirs, [0., 0.]);
        let mark = [0., -19.];
        let land = run.land.as_deref().unwrap();
        let orders = Orders {
            task: Task::Assault,
            against: mark,
            post: [0., -45.],
            road: 0,
            holding: false,
            pinned: true,
            base: None,
        };
        let spot = fight.bounds(run, land, &foe, &foe.march.unwrap(), orders).unwrap();
        assert!(land.straight([0., 0.], spot, RADIUS));
        let eye = [mark[0], FLOOR + MUZZLE, mark[1]];
        assert!(!land.sees(&run.damage, eye, [spot[0], FLOOR + CHEST, spot[1]]), "unprotected at {spot:?}");
        run.land.as_mut().unwrap().field.ram(0, [0., FLOOR + 1., -7.], [0., -1.], run.t);
        assert!(Conquest::walls(run.land.as_deref().unwrap(), [0., 0.], mark).iter().all(Option::is_none));
    });
}

#[test]
fn near_misses_and_friendly_blockers_are_relative_to_the_soldiers_feet() {
    let mut run = field(&[]);
    let mut foe = recruit(&mut run, Class::Light, Side::Theirs, [0., -21.]);
    let blocker = recruit(&mut run, Class::Light, Side::Theirs, [0., -32.]);
    run.host.push(blocker);
    let mut gun = foe.rifle.unwrap();
    // Reset the staggered think delay for an immediate decision.
    gun.lower(&mut foe, 0.);
    foe.rifle = Some(gun);
    run.rifleman(&mut foe, 1. / 60.);
    assert_ne!(foe.status, Status::Attack, "a friendly was in the way");
    run.host.clear();
    gun.lower(&mut foe, 0.);
    foe.rifle = Some(gun);
    run.rifleman(&mut foe, 1. / 60.);
    assert_eq!(foe.status, Status::Attack);
    run.trace = Some(Trace {
        x: 0.,
        y: FLOOR + 1.2,
        z: -12.,
        born: run.t,
        beam: false,
        kind: Gun::Dorset,
        impact: false,
        organic: false,
    });
    run.rifleman(&mut foe, 1. / 60.);
    assert_ne!(foe.status, Status::Attack);
    assert!(foe.rifle.unwrap().suppressed > 0.);
}

#[test]
fn an_incoming_strike_breaks_aim_and_makes_a_soldier_run_before_impact() {
    let mut run = field(&[]);
    let mut foe = recruit(&mut run, Class::Light, Side::Theirs, [0., -20.]);
    foe.status = Status::Attack;
    foe.age = 0.1;
    run.begin_piece(&crate::support::Flight { slot: ARTILLERY, x: 0., z: -15., yaw: run.player.yaw, age: LOCK });
    change(&mut run, |fight, run| fight.direct_fire(run));
    assert!(run.in_danger(&foe));
    run.host.push(foe);
    ticks(&mut run, 45, Held::default());
    let foe = &run.host[0];
    assert_eq!(foe.status, Status::Walk);
    assert!(foe.z < -23.);
    assert_eq!(foe.rifle.unwrap().fired, None);
    assert_eq!(run.player.hp, 100.);
}

#[test]
fn a_moving_hull_causes_a_sidestep_and_a_stopped_one_does_not() {
    let mut run = field(&[]);
    let foe = recruit(&mut run, Class::Scout, Side::Theirs, [0.5, -6.]);
    let mut car = Vehicle::new(500, Frame::Panther, None, [0., FLOOR, 0.], 0.);
    car.motion.speed = 8.;
    run.vehicles.push(car);
    let danger = conquest(&run).danger(&run, &foe, foe.march.unwrap()).unwrap();
    let spot = Conquest::flee(&run, run.land.as_deref().unwrap(), &foe, danger).unwrap();
    assert!(spot[0] > 2. && (spot[1] + 6.).abs() < 0.1);
    run.vehicles[0].motion.speed = 0.;
    assert!(!run.in_danger(&foe));
    run.vehicles[0].motion.speed = -8.;
    assert!(!run.in_danger(&foe));
}

#[test]
fn higher_difficulties_shorten_decisions_only_for_the_opposing_sections() {
    let mut run = field(&[]);
    change(&mut run, |fight, _| {
        let mut previous = f64::INFINITY;
        for level in 0..5 {
            fight.level = level;
            assert_eq!(fight.tempo(Side::Ours), 1.);
            assert!(fight.tempo(Side::Theirs) < previous);
            previous = fight.tempo(Side::Theirs);
        }
    });
}

#[test]
fn a_crossing_hull_intercepts_the_round_and_its_wreck_still_hides_the_soldier() {
    let mut run = field(&[]);
    let from = [0., FLOOR + MUZZLE, 0.];
    let to = [0., FLOOR + CHEST, -28.];
    let ray = core::array::from_fn(|i| to[i] - from[i]);
    assert!(Conquest::infantry_sight(&run, from, to));
    // Put the distant hull first so clipping depends on distance, not iteration order.
    for (id, z) in [(51, -22.), (52, -8.)] {
        run.vehicles.push(Vehicle::new(id, Frame::Panther, None, [0., FLOOR, z], 0.));
    }
    assert_eq!(Conquest::first_hit(&run, None, from, ray).1, Some(52));
    assert_eq!(Conquest::first_hit(&run, Some(52), from, ray).1, Some(51));
    run.vehicles[0].x = 10.;
    run.vehicles[1].wrecked = Some(run.t);
    assert!(!Conquest::infantry_sight(&run, from, to));
    run.vehicles[1].x = 10.;
    assert!(Conquest::infantry_sight(&run, from, to));
}

#[test]
fn a_heavy_covers_the_runner_and_a_light_takes_over_when_the_heavy_is_pinned() {
    let mut run = field(&[]);
    let target = recruit(&mut run, Class::Light, Side::Ours, [0., -22.]);
    change(&mut run, |fight, run| {
        fight.friends.push(target);
        for (class, x) in [(Class::Light, -3.), (Class::Light, 0.), (Class::Heavy, 3.)] {
            let mut foe = recruit(run, class, Side::Theirs, [x, 0.]);
            let mut orders = foe.march.unwrap();
            fight.look(run, &foe, class, &mut orders);
            foe.march = Some(orders);
            run.host.push(foe);
        }
        let duty = |run: &Run, i: usize| {
            let foe = &run.host[i];
            fight.section(run, foe, &foe.rifle.unwrap(), &foe.march.unwrap()).2
        };
        run.host[1].status = Status::Walk;
        assert!(duty(run, 2).cover);
        assert_eq!(duty(run, 1).base, Some([3., 0.]));
        assert!(!duty(run, 0).cover);
        run.host[2].rifle.as_mut().unwrap().suppressed = 0.7;
        assert!(duty(run, 0).cover);
        assert_eq!(duty(run, 1).base, Some([-3., 0.]));
        run.host[0].rifle.as_mut().unwrap().reloading = true;
        assert!(duty(run, 1).cover);
        run.t += 1.;
        assert!(!duty(run, 1).cover, "nobody still sees the contact");
    });
}

#[test]
fn a_flanker_with_a_second_angle_already_open_closes_the_distance() {
    let mut run = field(&[]);
    change(&mut run, |fight, run| {
        let foe = recruit(run, Class::Light, Side::Theirs, [-12., 0.]);
        let orders = Orders {
            task: Task::Flank(1.),
            against: [0., -24.],
            post: [0., -45.],
            road: 0,
            holding: false,
            pinned: false,
            base: Some([0., 0.]),
        };
        let spot = fight.bounds(run, run.land.as_deref().unwrap(), &foe, &foe.march.unwrap(), orders).unwrap();
        assert!(apart(spot, orders.against) < apart([foe.x, foe.z], orders.against) - 2., "circling at {spot:?}");
        assert!(spot[0] < -5., "collapsed onto the first rifle's line at {spot:?}");
    });
}

#[test]
fn only_a_close_heavy_miss_pins_and_the_major_holds_his_ground() {
    let mut run = field(&[]);
    let mut foe = recruit(&mut run, Class::Heavy, Side::Theirs, [0., 0.]);
    let target = recruit(&mut run, Class::Light, Side::Ours, [0., -23.]);
    let mut orders = foe.march.unwrap();
    orders.mark = Some(target.id);
    change(&mut run, |fight, run| {
        fight.friends.push(target);
        for (class, rank, seed, pinned) in [
            (Class::Light, Rank::Minor, 2, false),
            (Class::Heavy, Rank::Minor, 7, false),
            (Class::Heavy, Rank::Major, 2, false),
            (Class::Heavy, Rank::Minor, 2, true),
        ] {
            fight.friends[0].rank = rank;
            fight.random.state = seed;
            foe.cool = 0.;
            let mut gun = Rifle::new(foe.id, class);
            fight.skirmish(run, &mut foe, &mut gun, orders);
            assert_eq!(gun.fired, Some(run.t));
            assert_eq!(gun.impact, None);
            assert_eq!(fight.friends[0].rifle.unwrap().suppressed > 0., pinned);
        }
    });
}

#[test]
fn a_sliding_panther_sends_the_infantry_across_its_travel_instead_of_under_its_wheels() {
    let mut run = field(&[]);
    let foe = recruit(&mut run, Class::Light, Side::Theirs, [6., -0.5]);
    let mut car = Vehicle::new(50, Frame::Panther, None, [0., FLOOR, 0.], 0.);
    car.motion.slip = 8.;
    run.vehicles.push(car);
    let danger = conquest(&run).danger(&run, &foe, foe.march.unwrap()).unwrap();
    let to = Conquest::flee(&run, run.land.as_deref().unwrap(), &foe, danger).unwrap();
    assert!(to[1] < -3. && (to[0] - 6.).abs() < 0.1, "sidestep to {to:?}");
    run.vehicles[0].motion.slip = -8.;
    assert!(!run.in_danger(&foe));
}

#[test]
fn enemy_mastiff_bursts_break_aim_near_the_actual_round_and_friendly_ones_do_not() {
    let mut run = field(&[]);
    let mut foe = recruit(&mut run, Class::Light, Side::Theirs, [0., -20.]);
    let mut walker = Vehicle::new(52, Frame::Mastiff, None, [0., FLOOR, 0.], 0.);
    walker.turret.mark = [0.6, FLOOR + CHEST, -20.];
    run.vehicles.push(walker);
    assert!(!run.in_danger(&foe));
    run.vehicles[0].turret.fired = Some(run.t);
    run.vehicles[0].hostile = true;
    assert!(!run.in_danger(&foe));
    run.vehicles[0].hostile = false;
    assert!(run.in_danger(&foe));
    foe.status = Status::Attack;
    run.rifleman(&mut foe, 1. / 60.);
    assert_eq!(foe.status, Status::Walk);
    assert!(foe.x < 0.);
    run.t += 0.5;
    assert!(!run.in_danger(&foe));
}

#[test]
fn a_recovered_rifleman_reconsiders_cover_without_waiting_for_the_old_bound() {
    let mut run = field(&[]);
    change(&mut run, |fight, run| {
        let mut foe = recruit(run, Class::Light, Side::Theirs, [0., 0.]);
        fight.friends.push(recruit(run, Class::Light, Side::Ours, [0., -22.]));
        let orders = foe.march.as_mut().unwrap();
        orders.spot = Some([0., 9.]);
        orders.pinned = true;
        orders.goal = fight.bound(Side::Theirs, 0).0;
        orders.rests = fight.t + 5.;
        orders.engaged = true;
        orders.looks = 0.18;
        let mut gun = foe.rifle.unwrap();
        fight.advance(run, &mut foe, &mut gun, 1. / 60.);
        let orders = foe.march.unwrap();
        assert!(!orders.pinned);
        assert_ne!(orders.spot, Some([0., 9.]));
    });
}

#[test]
fn a_friend_long_held_up_by_a_crate_climbs_it_and_is_not_set_down_somewhere_else() {
    let mut run = field(&[(0, [0., FLOOR, -6.45], [6., 1.2, 2.], 0.)]);
    let mut ally = recruit(&mut run, Class::Light, Side::Ours, [0., -5.]);
    assert!(run.land.as_ref().unwrap().reaches(ally.x, ally.z), "he stands in the open");
    let march = ally.march.as_mut().unwrap();
    (march.spot, march.looks, march.stuck) = (Some([0., -12.]), 99., 0.6);
    change(&mut run, |fight, run| {
        fight.friends.push(ally);
        let mut highest = FLOOR;
        for tick in 0..60 * 5 {
            let was = [fight.friends[0].x, fight.friends[0].z];
            fight.climb_down(run);
            fight.friends_act(run, 1. / 60.);
            let ally = &fight.friends[0];
            let went = apart(was, [ally.x, ally.z]);
            assert!(went < 0.3, "{went} m in tick {tick}, at a height of {}", ally.lift - FLOOR);
            highest = max(highest, ally.lift);
        }
        assert!(highest > FLOOR + 1.1 && fight.friends[0].z < -8., "{highest}, {}", fight.friends[0].z);
    });
}

#[test]
fn a_new_medic_drops_the_old_firing_position_and_must_arrive_before_tending() {
    use crate::squad::{Cause, Kits};
    let mut run = field(&[]);
    run.muster(&Kits::default());
    run.back(true);
    run.harm(Cause::Gunfire, 0., 0., 1000.);
    assert!(run.fallen());
    change(&mut run, |fight, run| {
        let mut ally = recruit(run, Class::Light, Side::Ours, [0., 0.]);
        ally.march.as_mut().unwrap().spot = Some([9., 0.]);
        fight.friends.push(ally);
        fight.send_medics(run);
        let orders = fight.friends[0].march.unwrap();
        assert_eq!(orders.patient, Some(0));
        assert!(orders.spot.is_none());
        assert!(!orders.tends);
    });
    assert!(run.medic(0).is_none());
}

#[test]
fn five_contacts_behind_a_wall_cannot_mask_a_visible_flanker() {
    let mut run = field(&[(1, [0., FLOOR, -7.], [6., 3., 1.], 0.)]);
    change(&mut run, |fight, run| {
        let scout = recruit(run, Class::Scout, Side::Theirs, [0., 0.]);
        for x in [-2., -1., 0., 1., 2.] {
            fight.friends.push(recruit(run, Class::Light, Side::Ours, [x, -12.]));
        }
        let mut orders = scout.march.unwrap();
        fight.look(run, &scout, Class::Scout, &mut orders);
        assert!(orders.mark.is_none());
        let flanker = recruit(run, Class::Light, Side::Ours, [25., 0.]);
        let id = flanker.id;
        fight.friends.push(flanker);
        fight.look(run, &scout, Class::Scout, &mut orders);
        assert_eq!(orders.mark, Some(id));
    });
}

#[test]
fn a_hull_on_one_floor_of_a_bridge_is_nothing_to_the_soldiers_on_the_other() {
    let bridge = field(&[(8, [0., FLOOR + 4., 0.], [12., 1., 60.], 0.)]);
    let (under, over) = (FLOOR, FLOOR + 5.);
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        for (hull, feet) in [(under, over), (over, under), (under, under), (over, over)] {
            let (mut run, car) = (bridge.clone(), Vehicle::new(500, frame, None, [0., hull, 0.], 0.));
            let mut soldier = recruit(&mut run, Class::Light, Side::Ours, [0.5, 0.]);
            soldier.lift = feet;
            change(&mut run, |fight, run| {
                fight.friends.push(soldier);
                fight.gives_way(run, &car);
            });
            let soldier = &conquest(&run).friends[0];
            let said = format!("{frame:?} at {hull} and a soldier at {feet}, now at {}", soldier.x);
            assert_eq!((soldier.x == 0.5, soldier.lift), (hull != feet, feet), "{said}");
        }
        // Whoever crosses the deck passes over one parked below, and goes round one on it.
        for (hull, clear) in [(under, true), (over, false)] {
            let mut run = bridge.clone();
            run.vehicles.push(Vehicle::new(500, frame, None, [0., hull, 0.], 0.));
            assert_eq!(Conquest::off_hulls(&run, [0.5, 0.]), clear, "{frame:?} at {hull}");
        }
    }
}

#[test]
fn a_precise_rifle_can_engage_the_squad_at_fifty_metres_and_still_gives_the_full_warning() {
    let mut run = field(&[]);
    let mut foe = recruit(&mut run, Class::Scout, Side::Theirs, [0., 8.]);
    let mut gun = foe.rifle.unwrap();
    gun.equip(4);
    gun.lower(&mut foe, 0.);
    foe.rifle = Some(gun);
    run.rifleman(&mut foe, 1. / 60.);
    assert_eq!(foe.status, Status::Attack);
    let issue = gun.issue();
    assert!(issue.range > 50. && Class::Scout.issue().range < 50.);
    foe.age = issue.ready - 0.01;
    run.rifleman(&mut foe, 1. / 60.);
    assert_eq!(foe.rifle.unwrap().fired, None);
    foe.age = issue.ready;
    run.rifleman(&mut foe, 1. / 60.);
    assert_eq!(foe.rifle.unwrap().fired, Some(run.t));
    assert_ne!(foe.status, Status::Attack);
}

#[test]
fn both_lines_hold_fire_when_a_friendly_crosses_and_reacquire_at_their_actual_range() {
    for side in Side::BOTH {
        let mut run = field(&[]);
        change(&mut run, |fight, run| {
            let mut shooter = recruit(run, Class::Heavy, side, [0., 0.]);
            let blocker = recruit(run, Class::Light, side, [0., -12.]);
            let target = recruit(run, Class::Light, side.other(), [0., -36.]);
            let id = target.id;
            if side == Side::Ours {
                fight.friends.push(blocker);
                run.host.push(target);
            } else {
                run.host.push(blocker);
                fight.friends.push(target);
            }
            let mut gun = shooter.rifle.unwrap();
            gun.equip(2);
            shooter.rifle = Some(gun);
            let mut orders = shooter.march.unwrap();
            orders.mark = Some(id);
            fight.skirmish(run, &mut shooter, &mut gun, orders);
            assert_eq!(gun.fired, None);
            fight.look(run, &shooter, Class::Heavy, &mut orders);
            assert_eq!(orders.mark, None);
            if side == Side::Ours {
                fight.friends[0].x = 4.;
            } else {
                run.host[0].x = 4.;
            }
            gun.equip(3);
            shooter.rifle = Some(gun);
            shooter.cool = 0.;
            orders.mark = Some(id);
            fight.skirmish(run, &mut shooter, &mut gun, orders);
            assert_eq!(gun.fired, None, "the automatic support gun is out of range");
            gun.equip(2);
            shooter.rifle = Some(gun);
            fight.look(run, &shooter, Class::Heavy, &mut orders);
            assert_eq!(orders.mark, Some(id));
            fight.skirmish(run, &mut shooter, &mut gun, orders);
            assert_eq!(gun.fired, Some(run.t));
            assert_eq!(shooter.cool, gun.issue().interval);
        });
    }
}

#[test]
fn a_section_staggers_its_magazine_changes_under_cover_and_forgoes_them_under_a_rush() {
    let mut run = field(&[]);
    let mut foe = recruit(&mut run, Class::Scout, Side::Theirs, [0., 0.]);
    let mut cover = recruit(&mut run, Class::Heavy, Side::Theirs, [3., 0.]);
    let mut gun = foe.rifle.unwrap();
    gun.equip(4);
    for _ in 0..3 {
        gun.spend(&mut foe, 0.);
    }
    assert!(gun.needs_magazine());
    let mut orders = foe.march.unwrap();
    orders.report = Some(([0., -24.], run.t));
    assert!(!conquest(&run).can_reload(&run, &foe, &gun, &orders));
    cover.status = Status::Attack;
    run.host.push(cover);
    assert!(conquest(&run).can_reload(&run, &foe, &gun, &orders));
    run.host[0].rifle.as_mut().unwrap().reloading = true;
    assert!(!conquest(&run).can_reload(&run, &foe, &gun, &orders));
    run.host[0].rifle.as_mut().unwrap().reloading = false;
    orders.report = Some(([0., -6.], run.t));
    assert!(!conquest(&run).can_reload(&run, &foe, &gun, &orders));
    gun.change_magazine(&mut foe);
    assert!(run.reloads(&foe, &mut gun, 0.01));
    foe.cool = 0.;
    assert!(!run.reloads(&foe, &mut gun, 0.01));
    assert!(!gun.needs_magazine());
}

#[test]
fn a_section_rounds_a_gap_too_narrow_for_a_rifleman_and_a_parked_tank() {
    let walls = [-6.3, 6.3].map(|x| (1, [x, FLOOR, -8.], [12., 5., 1.], 0.));
    let skew = [(1, [0., FLOOR, -8.], [11.4, 5., 1.], 0.45)];
    // A tank beside a wall can hide a bend in the road. The first clear point beyond it may be
    // behind the wall, or the inside pair of hull corners may be too close to the wall to follow.
    let bend = [(1, [-5., FLOOR, -8.], [12., 5., 1.], 0.)];
    let tight = [(1, [-6., FLOOR, -8.], [12., 5., 1.], 0.)];
    for (solids, tank) in [
        (&walls[..], None),
        (&skew[..], None),
        (&[][..], Some([0., -6.])),
        (&bend[..], Some([3.7, -8.])),
        (&tight[..], Some([3., -8.])),
    ] {
        let mut run = field(solids);
        if let Some([x, z]) = tank {
            run.vehicles.push(Vehicle::new(500, Frame::Meerkat, None, [x, FLOOR, z], 0.));
        }
        change(&mut run, |fight, run| {
            // Keep the order fixed on the north post. Only the soldiers decide how to get there.
            fight.armies[0] = crate::conquest::Army::new(12., 4);
            for i in 0..5 {
                let mut ally = recruit(run, Class::Light, Side::Ours, [(f64::from(i) - 2.) * 1.5, 2.]);
                ally.id = 400 + i;
                fight.friends.push(ally);
            }
            for _ in 0..60 * 15 {
                fight.t += 1. / 60.;
                run.t += 1. / 60.;
                fight.friends_act(run, 1. / 60.);
                for ally in &fight.friends {
                    let at = [ally.x, ally.z];
                    assert!(run.land.as_ref().unwrap().free(ally.x, ally.z, RADIUS), "inside cover {at:?}");
                    assert!(Conquest::off_hulls(run, at), "inside a tank {at:?}");
                }
            }
            for ally in &fight.friends {
                assert!(ally.z < -24., "held at {:?} by {solids:?}, tank {tank:?}", [ally.x, ally.z]);
            }
        });
    }
}

#[test]
fn crew_and_infantry_cut_the_same_screen_without_firing_through_the_next_wall() {
    let mut run = field(&[
        (1, [0., FLOOR, 0.], [3., 2., 0.4], 0.),
        (0, [0., FLOOR, 2.], [3., 2., 0.4], 0.),
        (1, [0., FLOOR, 4.], [3., 2., 0.4], 0.),
    ]);
    let from = [0., FLOOR + 1., -4.];
    let ray = [0., 0., 10.];
    change(&mut run, |fight, run| {
        let state = |run: &Run| run.land.as_ref().unwrap().field.state();
        let whole = state(run);
        let first = fight.field_round(run, None, from, ray, 0);
        assert_eq!(whole, state(run), "a shell cannot break cover before landing");
        assert!(first.0 < 0.4);
        for force in [1, 2, 1] {
            assert_eq!(fight.field_round(run, None, from, ray, force), first);
        }
        assert!(!run.land.as_ref().unwrap().field.stands(0));
        let opened = state(run);
        let wall = fight.field_round(run, None, from, ray, 4);
        assert!(wall.0 > 0.5 && wall.0 < 0.6);
        assert_eq!(state(run), opened);
    });
}
