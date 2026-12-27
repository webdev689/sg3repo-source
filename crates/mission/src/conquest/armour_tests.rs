//! The vehicles of a fight for ground, on the tests' own land and lane.
use super::super::tests::{POSTS, begun, change, conquest, deployed, land, orders, quiet, stand, ticks};
use super::*;
use crate::events::Held;
use crate::extraction::Phase as Exit;
use crate::ordnance::{ARTILLERY, BEAM, RAILCANNON, STRAFE};
use crate::parts::HitKind;
use crate::tables::Gun;

const USE: Held = Held {
    x: 0.,
    z: 0.,
    turn: 0.,
    tilt: 0.,
    sprint: false,
    aim: false,
    fire: false,
    interact: true,
    brake: false,
    mend: false,
};
const FIRE: Held = Held { fire: true, interact: false, ..USE };
const FAR: [f64; 2] = [-300., -300.];

/// A quiet field with one vehicle on it, down and running, and the squad's one soldier well out of the way.
fn with(frame: Frame, side: Side, along: f64) -> (Run, u32) {
    let mut run = begun();
    stand(&mut run, FAR);
    let id = send(&mut run, frame, side, along);
    (run, id)
}

fn send(run: &mut Run, frame: Frame, side: Side, along: f64) -> u32 {
    change(run, |fight, run| {
        fight.armour.pool = None;
        let lane = fight.armour.lane.as_ref().expect("a lane");
        let mut fall = Fall { frame, side, spot: lane.at(along), yaw: lane.heading(along, side.way()), at: run.t };
        if !fall.clear(run) {
            let near = (1..=20).flat_map(|n| [along + f64::from(n), along - f64::from(n)]);
            fall =
                near.map(|on| Fall { spot: lane.at(on), ..fall }).find(|fall| fall.clear(run)).expect("a clear drop");
        }
        fight.armour.falls.push(fall);
    });
    quiet(run, LANDS + LEAVES + 0.1, Held::default());
    run.vehicles.last().expect("a vehicle").id
}

fn car(run: &Run, id: u32) -> Vehicle {
    *run.vehicle(id).expect("the vehicle")
}

fn crew(run: &Run, id: u32) -> Crew {
    *conquest(run).armour.crews.iter().find(|crew| crew.id == id).expect("a crew")
}

/// The player at the vehicle's gun.
fn manned(run: &mut Run, id: u32) {
    let hull = car(run, id);
    let [x, _, z] = hull.point([hull.frame.size()[0] + 0.8, 0., 0.]);
    stand(run, [x, z]);
    quiet(run, 0.6, USE);
    assert_eq!(run.gunner.map(|gunner| gunner.car), Some(id), "E takes the gun");
    quiet(run, 0.1, Held::default());
}

/// Turns the player's look onto a point as the page would.
fn look_at(run: &mut Run, at: [f64; 3]) {
    let eye = run.gunner.map_or([run.player.x, run.player.y, run.player.z], |gunner| gunner.sights.eye);
    let line: [f64; 3] = core::array::from_fn(|i| at[i] - eye[i]);
    run.player.yaw = libm::atan2(line[0], -line[2]);
    run.player.pitch = libm::atan2(line[1], hypot(&[line[0], line[2]]));
}

#[test]
fn whoever_holds_the_motor_pool_has_a_panther_sent_and_another_once_it_is_lost() {
    let mut run = begun();
    stand(&mut run, FAR);
    let pool = conquest(&run).armour.pool.expect("a post by the lane");
    quiet(&mut run, FIRST + 5., Held::default());
    assert!(run.vehicles.is_empty(), "nobody holds it yet");
    change(&mut run, |fight, _| fight.posts[pool.post] = super::super::Post::new(POSTS[pool.post].0, Some(Side::Ours)));
    quiet(&mut run, FIRST + LANDS + 0.2, Held::default());
    let [panther] = run.vehicles[..] else { panic!("one Panther, not {}", run.vehicles.len()) };
    assert_eq!((panther.frame, panther.side, panther.hostile), (Frame::Panther, Some(run_colours(&run)[0]), false));
    quiet(&mut run, AGAIN + 5., Held::default());
    assert_eq!(run.vehicles.len(), 1, "one at a time");
    let before = conquest(&run).armies[0].strength;
    change(&mut run, |_, run| run.vehicles[0].hp = 0.);
    quiet(&mut run, 0.1, Held::default());
    assert!(!run.vehicles[0].alive());
    assert!(before - conquest(&run).armies[0].strength >= costs(Frame::Panther), "it costs its army");
    quiet(&mut run, BURNS + 1., Held::default());
    assert!(run.vehicles.is_empty(), "the wreck is cleared");
    quiet(&mut run, AGAIN - BURNS + LANDS, Held::default());
    assert_eq!(run.vehicles.len(), 1, "and another comes");
}

fn run_colours(run: &Run) -> [crate::tables::Gun; 2] {
    conquest(run).colours
}

#[test]
fn an_army_at_half_its_strength_sends_its_meerkat_once_but_never_theirs_on_the_first_difficulty() {
    for (level, theirs) in [(0, 0), (1, 1)] {
        let mut run = if level == 1 {
            begun()
        } else {
            let mut run = deployed(&mut land(5), &orders(7, level, true));
            ticks(&mut run, 1, Held::default());
            run
        };
        stand(&mut run, FAR);
        change(&mut run, |fight, _| {
            for army in &mut fight.armies {
                army.strength *= 0.49;
            }
        });
        quiet(&mut run, LANDS + 0.2, Held::default());
        let count = |run: &Run, hostile: bool| {
            run.vehicles.iter().filter(|car| car.frame == Frame::Meerkat && car.hostile == hostile).count()
        };
        assert_eq!((count(&run, false), count(&run, true)), (1, theirs), "difficulty {level}");
        change(&mut run, |_, run| run.vehicles.iter_mut().for_each(|car| car.hp = 0.));
        quiet(&mut run, BURNS + 5., Held::default());
        assert!(run.vehicles.iter().all(|car| car.frame == Frame::Panther), "each goes once");
    }
}

#[test]
fn a_meerkat_comes_down_clear_of_a_vehicle_at_its_end_of_the_lane() {
    let (run, _) = with(Frame::Panther, Side::Ours, 20.);
    let long = conquest(&run).armour.lane.as_ref().expect("a lane").long();
    let (mut run, id) = with(Frame::Panther, Side::Ours, long - END);
    stand(&mut run, FAR);
    change(&mut run, |fight, _| fight.armies[1].strength *= 0.49);
    quiet(&mut run, LANDS + 0.2, Held::default());
    let tank = run.vehicles.iter().find(|car| car.frame == Frame::Meerkat).expect("a tank");
    let here = car(&run, id);
    assert!(apart([tank.x, tank.z], [here.x, here.z]) > 16., "room between the two");
}

#[test]
fn a_driver_goes_on_to_the_next_post_that_is_not_theirs_and_stops_short_of_it() {
    let (mut run, id) = with(Frame::Panther, Side::Ours, 20.);
    let (mut fastest, mut last) = (0., car(&run, id));
    let mut most = 0.;
    for _ in 0..60 * 60 {
        quiet(&mut run, 1. / 60., Held::default());
        let now = car(&run, id);
        fastest = max(fastest, now.motion.speed);
        most = max(most, apart([last.x, last.z], [now.x, now.z]) * 60.);
        assert!((now.y - run.floor(now.x, now.z)).abs() < 1.2, "on the ground");
        assert!(now.motion.slip.abs() < 7. && now.motion.pitch.abs() < 0.7 && now.motion.roll.abs() < 0.7);
        last = now;
    }
    assert!((5.0..=14.).contains(&fastest), "{fastest}");
    assert!(most < 15., "it never jumps across the field: {most}");
    let fight = conquest(&run);
    let open = fight.posts.iter().filter(|post| post.holder != Some(Side::Ours));
    let near = open.map(|post| apart(post.at, [last.x, last.z])).fold(f64::MAX, min);
    assert!((11.0..17.).contains(&near), "it waits {near} m off the post, at ({}, {})", last.x, last.z);
    assert!(last.motion.speed.abs() < 0.2);
}

#[test]
fn a_vehicle_of_the_squads_side_stops_for_the_squad_and_pushes_nobody_into_the_ground() {
    let (mut run, id) = with(Frame::Panther, Side::Ours, 20.);
    let ahead = car(&run, id).point([0., 0., -16.]);
    stand(&mut run, [ahead[0], ahead[2]]);
    quiet(&mut run, 8., Held::default());
    let hull = car(&run, id);
    assert!(hull.gap(run.player.x, run.player.z) > 0.6, "it stops short");
    assert!(hull.motion.speed.abs() < 0.3);
    assert_eq!(run.player.hp, 100.);
    let stood = [run.player.x, run.player.z];
    quiet(&mut run, 18., Held::default());
    let away = car(&run, id);
    assert!(away.gap(stood[0], stood[1]) > 15., "the crew can pass an idle commander");
    assert!(apart(stood, [run.player.x, run.player.z]) < 0.5, "the driver went around the soldier");
}

#[test]
fn an_enemy_vehicle_at_speed_knocks_a_soldier_aside_and_hurts_them_once() {
    let (mut run, id) = with(Frame::Panther, Side::Theirs, 300.);
    let mut hurt = 0.;
    for _ in 0..60 * 20 {
        let hull = car(&run, id);
        let ahead = hull.point([0.2, 0., -5.]);
        if hull.motion.speed > 7. && hurt == 0. {
            stand(&mut run, [ahead[0], ahead[2]]);
            let height = run.floor(ahead[0], ahead[2]);
            run.player.motion = crate::traversal::Motion::standing(height);
            for _ in 0..90 {
                change(&mut run, |fight, run| {
                    fight.friends.clear();
                    run.host.clear();
                    fight.armour.crews[0].cool = 9.;
                });
                ticks(&mut run, 1, Held::default());
            }
            hurt = 100. - run.player.hp;
            assert!(!car(&run, id).covers(run.player.x, run.player.z, 0.2), "out of its way");
        }
        quiet(&mut run, 1. / 60., Held::default());
    }
    assert_eq!(hurt, KNOCKS, "once");
}

#[test]
fn a_panther_warns_before_it_fires_and_somebody_running_across_its_aim_is_missed() {
    let mut taken = [0.; 2];
    for runs in [false, true] {
        let (mut run, id) = with(Frame::Panther, Side::Theirs, 250.);
        let hull = car(&run, id);
        let land = run.land.clone().expect("a land");
        // A place in the open that its gun can see.
        let eye = hull.gun().0;
        let open = (0..36).map(|n| f64::from(n) * 0.17).find_map(|turn| {
            let (x, z) = (hull.x + 26. * libm::sin(turn), hull.z - 26. * libm::cos(turn));
            let sees = |k: f64| {
                let (x, z) = (x + k * libm::cos(turn), z + k * libm::sin(turn));
                land.free(x, z, 0.5) && land.sees(&run.damage, eye, [x, land.height(x, z) + 1.2, z])
            };
            (-9..=9).all(|k| sees(f64::from(k))).then_some(([x, z], turn))
        });
        let ([x, z], turn) = open.expect("open ground");
        let mut warned = 0.;
        for tick in 0..60 * 14 {
            // To and fro at a jog.
            let side = if runs { (libm::fmod(f64::from(tick) / 60. * 4.4, 36.) - 18.).abs() - 9. } else { 0. };
            let at = [x + side * libm::cos(turn), z + side * libm::sin(turn)];
            stand(&mut run, at);
            run.player.y = land.height(at[0], at[1]) + 1.61;
            change(&mut run, |fight, run| {
                fight.friends.clear();
                run.host.clear();
            });
            run.player.hp = 100.;
            ticks(&mut run, 1, Held::default());
            if crew(&run, id).duty == Duty::Warn {
                warned += 1. / 60.;
            }
            if run.player.hp < 100. {
                assert!(warned > 0.9, "not before its warning");
                taken[usize::from(runs)] += 100. - run.player.hp;
            }
        }
    }
    assert!(taken[0] > 60., "standing still is punished: {taken:?}");
    assert!(taken[1] < taken[0] * 0.55, "running is not: {taken:?}");
}

#[test]
fn a_meerkats_shell_goes_where_whoever_it_is_after_was_and_its_breech_is_open_after() {
    let (mut run, id) = with(Frame::Meerkat, Side::Theirs, 250.);
    assert_eq!(car(&run, id).plate, SHUT);
    let target = send(&mut run, Frame::Panther, Side::Ours, 215.);
    let mut opened = false;
    let before = car(&run, target).hp;
    for _ in 0..60 * 12 {
        quiet(&mut run, 1. / 60., Held::default());
        if crew(&run, id).duty == Duty::Open {
            opened = true;
            assert_eq!(car(&run, id).plate, 1., "open to a round");
        }
        if car(&run, target).hp < before - 40. {
            break;
        }
    }
    assert!(opened, "it fired");
    assert!(car(&run, target).hp < before - 40., "and hit what stood still");
}

#[test]
fn a_commander_takes_a_gun_drives_and_gets_out_beside_it() {
    let (mut run, id) = with(Frame::Panther, Side::Ours, 30.);
    run.harm(Cause::Gunfire, 0., 0., 10.);
    manned(&mut run, id);
    assert!(run.incoming.is_empty() && run.from.is_none(), "a wound is not hull damage");
    let from = car(&run, id);
    quiet(&mut run, 3., Held { z: 1., interact: false, ..USE });
    assert!(from.local(car(&run, id).x, car(&run, id).z)[1] > 12., "W drives it on");
    quiet(&mut run, 3., Held { z: -1., interact: false, ..USE });
    let here = car(&run, id);
    quiet(&mut run, 2., Held { z: -1., interact: false, ..USE });
    assert!(here.local(car(&run, id).x, car(&run, id).z)[1] < -5., "and S back");
    quiet(&mut run, 2., Held { brake: true, ..Held::default() });
    assert!(car(&run, id).motion.speed.abs() < 0.1, "the brake holds it still");
    let hull = car(&run, id);
    assert!(apart([run.player.x, run.player.z], [hull.x, hull.z]) < 1.);
    run.command(crate::Command::Frag);
    assert_eq!(run.action, crate::parts::Action::Idle, "nothing but the gun");
    quiet(&mut run, 0.6, USE);
    assert!(run.gunner.is_none(), "E gets out");
    let gap = hull.gap(run.player.x, run.player.z);
    assert!((0.4..2.).contains(&gap), "beside it: {gap}");
    assert!((run.player.y - run.floor(run.player.x, run.player.z) - 1.61).abs() < 0.05, "on their feet");
}

#[test]
fn a_turret_cuts_soldiers_down_and_wears_a_hull() {
    let (mut run, id) = with(Frame::Panther, Side::Ours, 30.);
    let foe = send(&mut run, Frame::Panther, Side::Theirs, 52.);
    manned(&mut run, id);
    let before = car(&run, foe).hp;
    for _ in 0..60 * 3 {
        let hull = car(&run, foe);
        look_at(&mut run, [hull.x, hull.y + 1.2, hull.z]);
        quiet(&mut run, 1. / 60., FIRE);
    }
    assert!(car(&run, foe).hp < before - 25., "{} of {before}", car(&run, foe).hp);
    assert_ne!(run.hit_kind, HitKind::None);
    let kills = run.kills;
    let place = car(&run, id).point([0., 0., -14.]);
    change(&mut run, |fight, run| {
        run.vehicles.retain(|car| car.id == id);
        fight.armour.crews.retain(|crew| crew.id == id);
        run.host.clear();
        let at = run.enlist(crate::rank::Class::Light, crate::rank::Rank::Minor, place[0], place[2], 0.);
        run.host[at].march = Some(super::super::March::new(Side::Theirs, 0, run.host[at].id));
    });
    for _ in 0..60 * 3 {
        let foe = [run.host[0].x, run.host[0].lift + 1.1, run.host[0].z];
        look_at(&mut run, foe);
        run.player.hp = 100.;
        change(&mut run, |fight, _| fight.armies.iter_mut().for_each(super::super::army::Army::rest));
        ticks(&mut run, 1, FIRE);
    }
    assert_eq!(run.kills, kills + 1);
}

#[test]
fn a_gun_a_commander_takes_runs_out_and_getting_out_brings_it_no_more() {
    let (mut run, id) = with(Frame::Meerkat, Side::Ours, 30.);
    manned(&mut run, id);
    change(&mut run, |_, run| run.car(id).expect("the vehicle").turret.spent = 30);
    quiet(&mut run, 0.1, Held::default());
    quiet(&mut run, 0.6, USE);
    assert!(run.gunner.is_none(), "out of it");
    quiet(&mut run, 0.1, Held::default());
    manned(&mut run, id);
    assert_eq!(car(&run, id).turret.spent, 30, "still one");
    quiet(&mut run, 12., FIRE);
    assert_eq!(car(&run, id).turret.spent, 31, "its last round, and no more");
}

/// The same occupied Panther under rifle fire, with and without a radio link to the ship.
fn watched_panther(radio: bool) -> (Run, u32, bool) {
    let (mut run, id) = with(Frame::Panther, Side::Ours, 30.);
    manned(&mut run, id);
    let place = car(&run, id).point([14., 0., 0.]);
    change(&mut run, |fight, run| {
        if !radio {
            fight.radio_silence();
        }
        for off in [-2., 2.] {
            let at = run.enlist(crate::rank::Class::Light, crate::rank::Rank::Minor, place[0], place[2] + off, 0.);
            run.host[at].march = Some(super::super::March::new(Side::Theirs, 0, run.host[at].id));
        }
    });
    let (mut aimed, mut rail) = (false, false);
    // Two riflemen walking about it take some half a minute to call the ship.
    for _ in 0..60 * if radio { 45 } else { 20 } {
        change(&mut run, |fight, run| {
            fight.friends.clear();
            fight.armies.iter_mut().for_each(super::super::army::Army::rest);
            run.host.iter_mut().for_each(|foe| foe.hp = foe.full);
        });
        ticks(&mut run, 1, Held::default());
        aimed |= run.host.iter().any(|foe| foe.status == crate::parts::Status::Attack);
        rail |= run.works.strikes.iter().any(|strike| {
            strike.piece == RAILCANNON && matches!(strike.by, crate::ordnance::Caller::Observer(Side::Theirs, _))
        });
        if rail {
            break;
        }
    }
    assert!(aimed);
    (run, id, rail)
}

#[test]
fn riflemen_aim_at_whoever_has_a_vehicles_gun_and_its_hull_takes_it() {
    let (run, id, rail) = watched_panther(false);
    assert!(!rail);
    let hull = car(&run, id);
    let lost = hull.full - hull.hp;
    assert!((4.0..80.).contains(&lost), "{lost} of {}", hull.full);
    assert_eq!(run.player.hp, 100.);
}

#[test]
fn those_riflemen_can_call_the_railcannon_on_a_stationary_driver() {
    let (mut run, id, rail) = watched_panther(true);
    assert!(rail, "a visible stationary Panther merits a railcannon strike");
    // Give that order its full lock and descent, keeping the same driver stationary and the reinforcement queue closed.
    for _ in 0..60 * 3 {
        if !car(&run, id).alive() || !run.works.strikes.iter().any(|strike| strike.piece == RAILCANNON) {
            break;
        }
        change(&mut run, |fight, _| fight.armies.iter_mut().for_each(super::super::army::Army::rest));
        ticks(&mut run, 1, Held::default());
    }
    assert!(!car(&run, id).alive() && run.gunner.is_none(), "hull {}, time {}", car(&run, id).hp, run.t);
}

#[test]
fn a_commander_in_a_vehicle_that_is_destroyed_is_thrown_out_hurt_and_alive() {
    let (mut run, id) = with(Frame::Panther, Side::Ours, 30.);
    manned(&mut run, id);
    run.harm(Cause::Gunfire, 0., 0., 60.);
    assert_eq!(run.player.hp, 100., "the hull takes what hits them");
    run.player.hp = 30.;
    change(&mut run, |fight, run| {
        run.batter_hull(id, 500., [0., 0.], true);
        fight.bury(run);
    });
    assert!(run.gunner.is_none() && !run.fallen());
    assert!((run.player.hp - LEFT).abs() < 1e-9);
    assert_eq!(run.incoming.len(), 1, "only the ejection hurt the soldier");
    assert_eq!(run.incoming[0].loss, 30. - LEFT);
}

#[test]
fn a_rifle_a_frag_and_a_strike_wear_an_enemys_hull_and_never_their_own_sides() {
    for (side, harmed) in [(Side::Theirs, true), (Side::Ours, false)] {
        let (mut run, id) = with(Frame::Panther, side, 40.);
        let full = car(&run, id).hp;
        let hull = car(&run, id);
        let [x, _, z] = hull.point([9., 0., 0.]);
        stand(&mut run, [x, z]);
        run.player.y = run.floor(x, z) + 1.61;
        look_at(&mut run, [hull.x, hull.y + 1.2, hull.z]);
        run.act = 9.;
        run.shoot();
        assert_eq!(car(&run, id).hp < full, harmed, "a round");
        let after = car(&run, id).hp;
        run.blast_hulls([hull.x, hull.y + 0.3, hull.z], 4.8, 130.);
        assert_eq!(car(&run, id).hp < after - 100., harmed, "a blast");
    }
}

/// Calls a piece down at a place and holds the vehicle where it is until all of it is over.
fn called(run: &mut Run, piece: u32, [x, z]: [f64; 2], seconds: f64) {
    let still = run.vehicles[0];
    run.begin_piece(&crate::support::Flight { slot: piece, age: crate::ordnance::LOCK, x, z, yaw: run.player.yaw });
    for _ in 0..(seconds * 60.) as u32 {
        (run.vehicles[0].x, run.vehicles[0].z, run.vehicles[0].yaw) = (still.x, still.z, still.yaw);
        quiet(run, 1. / 60., Held::default());
    }
}

#[test]
fn every_strike_harms_an_enemys_vehicle_and_never_their_own_sides() {
    for (piece, off, least) in [(ARTILLERY, 0., 400.), (STRAFE, 6., 20.), (BEAM, 10., 300.), (RAILCANNON, 20., 680.)] {
        for side in Side::BOTH {
            let (mut run, id) = with(Frame::Meerkat, side, 40.);
            let hull = car(&run, id);
            called(&mut run, piece, [hull.x, hull.z + off], 13.);
            let lost = hull.hp - run.vehicle(id).map_or(0., |car| car.hp);
            if side == Side::Theirs {
                assert!(lost >= least, "piece {piece} took {lost}");
                assert!(run.works.strikes.iter().all(|strike| strike.age > 0.));
            } else {
                assert_eq!(lost, 0., "piece {piece} on their own");
            }
        }
    }
}

#[test]
fn a_beaten_army_leaves_only_wrecks() {
    let (mut run, id) = with(Frame::Panther, Side::Theirs, 250.);
    change(&mut run, |fight, _| fight.armies[1].strength = 0.);
    ticks(&mut run, 2, Held::default());
    assert_eq!(conquest(&run).exit.phase, Exit::Ready);
    assert!(!car(&run, id).alive());
}

#[test]
fn the_weapons_brought_down_harm_an_enemys_vehicle_and_never_their_own_sides() {
    for (gun, seconds) in [(Gun::Lobber, 5.), (Gun::Flamethrower, 8.)] {
        for side in Side::BOTH {
            let (mut run, id) = with(Frame::Meerkat, side, 40.);
            let hull = car(&run, id);
            let [x, _, z] = hull.point([10., 0., 0.]);
            run.load(gun, gun.arms().mag);
            run.gun = Some(gun);
            for _ in 0..(seconds * 60.) as u32 {
                run.player.hp = 100.;
                (run.vehicles[0].x, run.vehicles[0].z, run.vehicles[0].yaw) = (hull.x, hull.z, hull.yaw);
                stand(&mut run, [x, z]);
                look_at(&mut run, [hull.x, hull.y + 1.2, hull.z]);
                quiet(&mut run, 1. / 60., FIRE);
            }
            let lost = hull.hp - run.vehicle(id).map_or(0., |car| car.hp);
            if gun == Gun::Lobber {
                assert_eq!(run.rounds(gun), Some(0), "the whole drum was fired");
            }
            if side == Side::Ours {
                assert_eq!(lost, 0., "{gun:?} on their own");
            } else if gun == Gun::Lobber {
                // Each of six grenades can take at most 40, less where the burst is off the plate.
                assert!((180.0..=240.).contains(&lost), "a drum took {lost}");
            } else {
                assert!(lost >= 60., "{gun:?} took {lost}");
            }
        }
    }
}

/// A flat firing range, no surveyed road. One full-height wall lies on the direct approach to C.
fn range(frame: Frame, wall: bool) -> (Run, u32) {
    use crate::land::Land;
    use crate::land::ground::{self, Ground};

    let solids = [(0, [140., -1., 155.], [22., 6., 3.], 0.)];
    let bytes = ground::bytes(&Ground {
        west: -360,
        north: -360,
        side: 181,
        height: &|_, _| 0.,
        flags: &|_, _| 0,
        sides: &[(0., 354.), (90., 354.), (180., 354.), (270., 354.)],
        solids: if wall { &solids } else { &[] },
    });
    let mut ground = Land::read(&bytes).expect("range");
    // A four-metre sample describes this flat 720 m field exactly. The wall keeps its full collision shape.
    ground.step = 4.;
    let mut run = deployed(&mut ground, &orders(7, 1, true));
    ticks(&mut run, 1, Held::default());
    stand(&mut run, FAR);
    change(&mut run, |fight, run| {
        let places: Vec<_> = fight.posts.iter().map(|post| post.at).collect();
        fight.armour = Armour::new(&[], &places, true);
        fight.armour.falls.push(Fall { frame, side: Side::Ours, spot: [140., 192.], yaw: 0., at: run.t });
    });
    quiet(&mut run, LANDS + LEAVES + 0.1, Held::default());
    let id = run.vehicles.first().expect("a vehicle without a lane").id;
    (run, id)
}

#[test]
fn a_commander_steers_both_ways_with_an_independent_gun_and_a_real_handbrake() {
    let (mut run, id) = range(Frame::Panther, false);
    manned(&mut run, id);
    run.player.yaw = 0.;
    let start = car(&run, id);
    let mut other = run.clone();
    for (drive, side) in [(&mut run, 1.), (&mut other, -1.)] {
        quiet(drive, 2.1, Held { x: side, z: 0.7, ..Held::default() });
        let hull = car(drive, id);
        let [across, ahead] = start.local(hull.x, hull.z);
        assert!(across * side > 3. && ahead > 3., "crossed {across}, advanced {ahead}");
        assert!(side * hull.yaw > 0.5 && hull.turret.yaw.abs() < 0.1, "the turret tracks the sight");
        assert!(hull.roam.is_none(), "the called-vehicle loop must leave the crew alone");
        let pace = hull.motion.speed;
        quiet(drive, 0.35, Held { sprint: true, ..Held::default() });
        assert!(car(drive, id).motion.speed < pace - 1.);
        assert!(crew(drive, id).gear.expect("detached running gear").condition.dirt > 0.);
        let wire = drive.state_json();
        assert!(wire.contains("\"gear\":{") && wire.contains("\"hand\":true"));
    }
}

#[test]
fn tracks_pivot_in_place_and_the_squad_climbs_out_only_after_braking() {
    let (mut run, id) = range(Frame::Meerkat, false);
    manned(&mut run, id);
    let start = car(&run, id);
    quiet(&mut run, 1.4, Held { x: 1., ..Held::default() });
    let turned = car(&run, id);
    assert!(turned.yaw - start.yaw > 0.75);
    assert!(apart([start.x, start.z], [turned.x, turned.z]) < 0.5);
    assert!(turned.motion.travel[0] * turned.motion.travel[1] < 0.);
    quiet(&mut run, 2., Held { z: 1., ..Held::default() });
    assert!(car(&run, id).motion.speed > 5.);
    change(&mut run, |fight, run| fight.dismount(run));
    assert!(run.gunner.is_some());
    quiet(&mut run, 1., Held { brake: true, ..Held::default() });
    quiet(&mut run, 0.6, USE);
    assert!(run.gunner.is_none());
}

#[test]
fn field_vehicles_cannot_pass_through_intact_buildings_or_the_edge() {
    let (mut run, id) = range(Frame::Panther, true);
    manned(&mut run, id);
    quiet(&mut run, 5., Held { z: 1., ..Held::default() });
    let stopped = car(&run, id);
    assert!(stopped.z > 158. && stopped.z < 162., "stopped at {}", stopped.z);
    assert!(crew(&run, id).gear.expect("detached running gear").condition.sides[0] > 0.);
    quiet(&mut run, 31., Held { z: -1., ..Held::default() });
    let edge = car(&run, id);
    assert!(edge.z > 349. && edge.z + edge.frame.size()[2] <= 354.001, "edge at {}", edge.z);
}

#[test]
fn an_unmanned_panther_finds_a_way_round_a_building_to_cover_a_post() {
    let (mut run, id) = range(Frame::Panther, true);
    let mut off = 0.;
    for _ in 0..80 {
        quiet(&mut run, 0.25, Held::default());
        let hull = car(&run, id);
        off = max(off, (hull.x - 140.).abs());
        assert!(hull.x < 128. || hull.x > 152. || (hull.z - 155.).abs() >= 2.5, "stayed out of the building");
    }
    let last = car(&run, id);
    let near = apart([last.x, last.z], POSTS[2].0);
    assert!(off > 12. && near < 17., "went {off} m around, {near} m left ({}, {})", last.x, last.z);
    assert!(last.motion.speed.abs() < 0.5);
}

#[test]
fn a_damaged_pool_crew_tracks_directional_damage_and_rechecks_a_blocked_drop() {
    let (mut run, id) = range(Frame::Panther, false);
    manned(&mut run, id);
    let hull = car(&run, id);
    let [x, _, z] = hull.point([9., 0., 0.]);
    run.batter_hull(id, 40., [x, z], false);
    quiet(&mut run, 0.1, Held::default());
    let [front, right, rear, left] = crew(&run, id).gear.expect("detached running gear").condition.sides;
    assert!(right > 0.3 && front + rear + left == 0.);
    change(&mut run, |fight, run| {
        fight.armour.tanks[1] = true;
        fight.armour.falls.push(Fall {
            frame: Frame::Meerkat,
            side: Side::Theirs,
            spot: [hull.x, hull.z],
            yaw: 0.,
            at: run.t - LANDS,
        });
    });
    quiet(&mut run, 0.1, Held::default());
    assert_eq!(run.vehicles.len(), 1);
    assert!(!conquest(&run).armour.tanks[1], "the blocked tank can be ordered again");
    let pool = conquest(&run).armour.motor_pool().expect("pool on open ground");
    change(&mut run, |fight, _| {
        fight.posts[pool] = super::super::Post::new(POSTS[pool].0, Some(Side::Theirs));
    });
    quiet(&mut run, FIRST + LANDS + 0.25, Held::default());
    assert!(run.vehicles.iter().any(|car| car.hostile && car.frame == Frame::Panther));
}

#[test]
fn field_guns_follow_the_suspended_hull_and_point_back_at_the_world_target() {
    for frame in [Frame::Panther, Frame::Meerkat] {
        let mut car = Vehicle::new(7, frame, Some(Gun::Jovian), [0.; 3], -0.9);
        car.fielded = true;
        car.motion.pitch = 0.12;
        car.motion.roll = -0.18;
        let target = [18., 7., -32.];
        for _ in 0..120 {
            car.aim(target, 1. / 60.);
        }
        let (from, line) = (car.muzzle(), car.gun().1);
        let ray: [f64; 3] = core::array::from_fn(|i| target[i] - from[i]);
        let alignment = (0..3).map(|i| line[i] * ray[i]).sum::<f64>() / hypot(&ray);
        assert!(alignment > 0.99999, "off the sight on a slope: {alignment}");
    }
}

#[test]
fn a_crew_can_break_from_its_duel_when_a_real_strike_is_called() {
    let (mut run, id) = with(Frame::Meerkat, Side::Theirs, 250.);
    let hull = car(&run, id);
    let [x, _, z] = hull.point([0., 0., -4.]);
    run.begin_piece(&crate::support::Flight { slot: ARTILLERY, x, z, yaw: run.player.yaw, age: crate::ordnance::LOCK });
    let mut guard = crew(&run, id);
    guard.duty = Duty::Open;
    change(&mut run, |fight, run| {
        let rest = fight.driving_orders(run, &mut guard, &hull, 1. / 60.);
        assert!(rest.brake);
        fight.direct_fire(run);
        let evade = fight.driving_orders(run, &mut guard, &hull, 1. / 60.);
        assert!(!evade.brake && evade.throttle.abs() == 1., "get clear of the impact zone");
    });
}

#[test]
fn a_crew_circling_in_a_pocket_reassigns_to_another_post() {
    let (mut run, id) = with(Frame::Meerkat, Side::Theirs, 300.);
    let hull = car(&run, id);
    change(&mut run, |fight, run| {
        let mut crew = *fight.armour.crews.iter().find(|one| one.id == id).expect("a driver");
        crew.driver = Driver::default();
        let mut first = None;
        for n in 0..26 {
            let mut moving = hull;
            moving.x += if n % 2 == 0 { 2. } else { -2. };
            moving.motion.speed = 3.;
            run.t += 0.5;
            fight.t += 0.5;
            fight.driving_orders(run, &mut crew, &moving, 0.5);
            if n == 0 {
                first = crew.driver.post;
            }
        }
        assert!(first.is_some() && crew.driver.post.is_some());
        assert_ne!(crew.driver.post, first);
    });
}

#[test]
fn grim_stages_forward_sections_only_on_clear_approaches_and_one_escort_per_army() {
    let mut run = deployed(&mut land(5), &orders(7, 4, true));
    ticks(&mut run, 1, Held::default());
    let fight = conquest(&run);
    assert_eq!(fight.aims(), 4);
    for (side, count) in [(Side::Ours, 24), (Side::Theirs, 28)] {
        assert_eq!(fight.soldiers(&run, side).count(), count);
        // Only the vanguard takes the direct road. The two wings have independent paths and
        // muster short of their own crossing or at a safe post when the approach is blocked.
        let direct = fight.bound(side, 0).0;
        assert!(direct < fight.posts.len() && fight.posts[direct].holder != Some(side));
        let [left, right] = [1, 2].map(|id| fight.bound(side, id).0);
        assert!(left > fight.posts.len() && right > fight.posts.len() && left != right);
        for man in fight.soldiers(&run, side).take(12) {
            let team = man.march.unwrap().section;
            let to = fight.bound(side, team).1;
            let at = [man.x, man.z];
            let home = fight.posts.iter().any(|post| post.holder == Some(side) && apart(post.at, at) < 10.);
            assert!(home || (35.0..75.0).contains(&apart(at, to)));
            assert_eq!(fight.around(&run, side.other(), [man.x, man.z], 34.), 0.);
        }
        assert_eq!(fight.around(&run, side, POSTS[2].0, 28.), 0.);
    }
    change(&mut run, |fight, run| {
        fight.t = 5.01;
        fight.send_vehicles(run, 0.);
        assert_eq!(fight.armour.falls.len(), 2);
        // Even if a pool call beats a delayed escort, a second call must not stack on top of it.
        fight.armour.escorts = [false; 2];
        fight.t += 1.1;
        run.t += 1.1;
        fight.send_vehicles(run, 0.);
        assert_eq!(fight.armour.falls.len(), 2);
        run.t += LANDS + 0.01;
        fight.land_vehicles(run);
        fight.t += LANDS + 0.01;
        fight.send_vehicles(run, 0.);
        assert!(fight.armour.falls.is_empty());
        for side in Side::BOTH {
            assert_eq!(fight.armour.crews.iter().filter(|crew| crew.side == side).count(), 1);
        }
        for a in &mut fight.armies {
            a.strength *= 0.71;
        }
        fight.send_vehicles(run, 0.);
        assert_eq!(fight.armour.falls.len(), 2);
        assert!(fight.armour.falls.iter().all(|fall| fall.frame == Frame::Meerkat));
    });
}

#[test]
fn a_clear_pad_facing_a_wall_is_not_a_departure_route() {
    let (run, _) = range(Frame::Panther, true);
    let fall = Fall { frame: Frame::Panther, side: Side::Ours, spot: [140., 164.], yaw: 0., at: run.t };
    assert!(fall.clear(&run));
    assert!(!fall.departure(&run));
    assert!(Fall { yaw: core::f64::consts::PI, ..fall }.departure(&run));
}

#[path = "empty_tests.rs"]
mod empty;
#[path = "mastiff_tests.rs"]
mod mastiff;

#[test]
fn a_hidden_section_does_not_screen_a_visible_flanker_from_the_gunner() {
    let (mut run, id) = range(Frame::Panther, true);
    let mut gunner = crew(&run, id);
    gunner.looks = 0.;
    change(&mut run, |fight, run| {
        for x in 138..143 {
            run.enlist(crate::rank::Class::Light, crate::rank::Rank::Minor, f64::from(x), 147., 0.);
        }
        let at = run.enlist(crate::rank::Class::Light, crate::rank::Rank::Minor, 193., 192., 0.);
        let visible = run.host[at].id;
        fight.crew_fires(run, &mut gunner, 1. / 60.);
        assert_eq!(gunner.mark, Some(Mark::Soldier(visible)));
    });
}

#[test]
fn taking_a_gun_inherits_the_crews_reload_and_what_is_left_of_its_rounds() {
    let (mut run, id) = range(Frame::Meerkat, false);
    let mut gunner = crew(&run, id);
    gunner.duty = Duty::Warn;
    gunner.age = 2.;
    gunner.aim = car(&run, id).point([0., 1., -42.]);
    change(&mut run, |fight, run| fight.crew_fires(run, &mut gunner, 1. / 60.));
    assert_eq!(gunner.duty, Duty::Open);
    assert_eq!(car(&run, id).turret.spent, 1, "the crew's own shell");
    manned(&mut run, id);
    assert!(run.pull(id).is_none());
    quiet(&mut run, 2., FIRE);
    assert_eq!(car(&run, id).turret.spent, 2);
}
