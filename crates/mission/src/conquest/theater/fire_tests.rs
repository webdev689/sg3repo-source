//! What each weapon of a battle does to the Lattice and to the second line, whoever fires it.
use super::tests::starting;
use super::*;
use crate::conquest::tests::change;
use crate::rank::Rank;
use crate::tables::Kind;
use crate::vehicle::{Frame, Vehicle};

const AT: [f64; 2] = [0., 300.];

/// A battle with nobody of either army on foot, and one creature of the breach where the test wants it.
fn breached() -> Run {
    let mut run = starting(6);
    change(&mut run, |fight, run| {
        fight.friends.clear();
        run.host.clear();
        run.hatch(Kind::Husk, Rank::Minor, AT[0], AT[1], 0.);
        run.host[0].t = 1.;
        run.host[0].lift = run.soil(AT[0], AT[1]);
    });
    run
}

fn hull(run: &mut Run, frame: Frame, side: Side, [x, z]: [f64; 2]) -> Vehicle {
    run.n += 1;
    let mut hull = Vehicle::new(run.n, frame, None, [x, run.soil(x, z), z], 0.);
    (hull.hostile, hull.fielded) = (side == Side::Theirs, true);
    run.vehicles.push(hull);
    hull
}

#[test]
fn a_field_shell_hurts_the_lattice_whoever_fired_it_and_pays_only_a_commander() {
    for (side, seat) in [(Side::Ours, Some(0)), (Side::Ours, None), (Side::Theirs, None)] {
        let mut run = breached();
        let gun = hull(&mut run, Frame::Meerkat, side, [40., 300.]);
        let kills = run.kills;
        change(&mut run, |fight, run| {
            let y = run.soil(AT[0], AT[1]) + 1.;
            fight.lob(run, gun.id, [AT[0], y + 6., AT[1]], [AT[0], y, AT[1]], seat);
            run.t += 5.;
            fight.shells_land(run);
        });
        assert!(run.host[0].hp <= 0., "{side:?} {seat:?}");
        assert_eq!(run.kills - kills, u32::from(seat.is_some()));
    }
}

#[test]
fn a_field_vehicle_at_speed_runs_down_the_lattice_and_one_at_a_crawl_does_not() {
    for (side, speed, cost) in [(Side::Ours, 11., 8.), (Side::Theirs, 5., 6.), (Side::Ours, 1., 0.)] {
        let mut run = breached();
        let mut car = hull(&mut run, Frame::Panther, side, AT);
        car.motion.speed = speed;
        *run.car(car.id).unwrap() = car;
        run.host[0].hurt = 0.16;
        let kills = run.kills;
        change(&mut run, |fight, run| {
            fight.join_line(run, side, 0, AT, 0.);
            let ally = fight.soldiers(run, side).next().unwrap().hp;
            fight.clear_way(run, &car, side);
            assert_eq!(fight.soldiers(run, side).next().unwrap().hp, ally);
        });
        assert_eq!(run.host[0].hp <= 0., cost > 0., "{side:?} at {speed}");
        assert_eq!(car.hp - run.vehicle(car.id).unwrap().hp, cost);
        assert_eq!(run.kills, kills, "the army owns its kills");
    }
}

#[test]
fn a_commandeered_tank_pays_for_each_ram_once_and_credits_its_driver() {
    let mut run = breached();
    let mut tank = hull(&mut run, Frame::Meerkat, Side::Ours, AT);
    tank.motion.speed = 11.;
    tank.plate = 0.25;
    *run.car(tank.id).unwrap() = tank;
    run.take_gun(tank.id);
    let kills = run.kills;
    let second = run.hatch(Kind::Husk, Rank::Minor, AT[0] + 0.8, AT[1], 0.);
    let foe = &mut run.host[second];
    (foe.hp, foe.full, foe.lift) = (100., 100., tank.y);
    change(&mut run, |fight, run| {
        fight.clear_way(run, &tank, Side::Ours);
        let after = *run.vehicle(tank.id).unwrap();
        assert_eq!(tank.hp - after.hp, 16.);
        assert!(after.motion.speed < tank.motion.speed);
        assert_eq!(run.kills, kills + 1);
        let foe = &mut run.host[second];
        (foe.x, foe.z, foe.lift, foe.hurt) = (tank.x, tank.z, tank.y, 0.);
        let remaining = foe.hp;
        assert!(remaining > 0. && remaining < 100.);
        fight.clear_way(run, &after, Side::Ours);
        assert_eq!(run.vehicle(tank.id).unwrap().hp, after.hp);
        assert_eq!(run.host[second].hp, remaining);
    });
}

#[test]
fn field_armour_takes_claws_and_locked_beams_without_a_second_projectile_hit() {
    use crate::conquest::tests::LANDING;
    use crate::squad::Cause;
    use crate::tick::DT;
    for (frame, blows) in [(Frame::Panther, 1.), (Frame::Meerkat, 2.)] {
        let mut run = breached();
        run.host.clear();
        let car = hull(&mut run, frame, Side::Ours, LANDING);
        assert!(car.roam.is_none());
        run.take_gun(car.id);
        let pilot = run.player.hp;
        // The field crew has already resolved conventional fire on the hull.
        for cause in [Cause::Gunfire, Cause::Blast] {
            run.harm(cause, car.x, car.z - 6., 50.);
        }
        assert_eq!(run.vehicle(car.id).unwrap().hp, car.hp);
        for offset in [-0.9, 0., 0.9] {
            let index = run.hatch(Kind::Husk, Rank::Minor, car.x + offset, car.z - frame.size()[2] - 0.75, 0.);
            run.host[index].cool = 0.;
        }
        for _ in 0..32 {
            run.t += DT;
            run.pursue(DT);
        }
        assert_eq!(car.hp - run.vehicle(car.id).unwrap().hp, blows * 13., "{frame:?}");
        run.host.clear();
        run.hatch_flicker(Rank::Minor, car.x, car.z - 7.5, 0.);
        for _ in 0..120 {
            run.t += DT;
            run.pursue(DT);
        }
        assert_eq!(car.hp - run.vehicle(car.id).unwrap().hp, blows * 13. + 25., "{frame:?}");
        assert_eq!(run.player.hp, pilot);
    }
}

/// The same field with one whole section of a side in place of the creature.
fn reserved(side: Side) -> Run {
    let mut run = starting(5);
    change(&mut run, |fight, run| {
        fight.open_reserves(run);
        fight.friends.clear();
        run.host.clear();
        fight.theater.groups.retain(|group| group.side == side);
        fight.theater.groups.truncate(1);
        fight.theater.groups[0].at = AT;
        fight.theater.groups[0].from = AT;
    });
    run
}

fn whole(run: &Run) -> u32 {
    crate::conquest::tests::conquest(run).theater.groups[0].count()
}

#[test]
fn a_field_shell_takes_the_other_armys_reserves_and_their_tickets() {
    for (side, seat) in [(Side::Ours, Some(0)), (Side::Ours, None), (Side::Theirs, None)] {
        let mut run = reserved(side.other());
        let gun = hull(&mut run, Frame::Meerkat, side, [40., 300.]);
        change(&mut run, |fight, run| {
            let y = run.soil(AT[0], AT[1]) + 1.;
            let before = fight.armies.each_ref().map(|army| army.strength);
            fight.lob(run, gun.id, [AT[0], y + 6., AT[1]], [AT[0], y, AT[1]], seat);
            run.t += 5.;
            fight.shells_land(run);
            let lost = 4 - fight.theater.groups[0].count();
            assert!(lost > 0, "{side:?} {seat:?}");
            assert_eq!(fight.armies[side.other() as usize].strength, before[side.other() as usize] - f64::from(lost));
            assert_eq!(fight.armies[side as usize].strength, before[side as usize]);
        });
    }
}

#[test]
fn every_gun_and_burst_of_the_squads_brings_whoever_it_hits_in_the_second_line_into_the_fight() {
    use crate::ordnance::lobber::{Burst, GRENADE, SHELL};
    use crate::vehicle::arms::{Arms, Trigger};
    use crate::vehicle::roam::Roam;
    let bursts = |run: &mut Run, shot| {
        let at = [AT[0], run.soil(AT[0], AT[1]) + 0.3, AT[1]];
        run.lob_bursts(Burst { at, way: [0., 1., 0.], met: None, line: [0., -1., 0.] }, shot);
    };
    let from_ahead = |run: &mut Run, frame, arms: Option<Arms>| {
        let mut car = hull(run, frame, Side::Ours, [AT[0], AT[1] + 12.]);
        car.roam = arms.map(|arms| Roam::new(arms, 0));
        let (muzzle, chest) = (car.muzzle(), run.soil(AT[0], AT[1]) + 1.2);
        (car.x, car.y) = (car.x + AT[0] - muzzle[0], car.y + chest - muzzle[1]);
        car
    };
    type Shot<'a> = (&'a str, &'a dyn Fn(&mut Run));
    let weapons: [Shot<'_>; 6] = [
        ("launcher", &|run| bursts(run, &GRENADE)),
        ("cannon", &|run| bursts(run, &SHELL)),
        ("frag", &|run| {
            let (x, y, z) = (AT[0], run.soil(AT[0], AT[1]) + 0.2, AT[1]);
            run.frag = Some(crate::parts::Frag {
                grenade: crate::parts::Grenade::default(),
                origin: [x, y, z],
                born: run.t - crate::tables::FRAG_FUSE,
                hits: Vec::new(),
                out: true,
                x,
                y,
                z,
                vx: 0.,
                vy: 0.,
                vz: 0.,
                yaw: 0.,
                pitch: 0.,
                age: 0.,
                seed: 0.,
                ticks: 0,
            });
            run.update_frag();
        }),
        ("Panther", &|run| {
            let car = from_ahead(run, Frame::Panther, None);
            run.roof_round(&car, [0., 0., -1.], 60.);
        }),
        ("autocannon", &|run| {
            let car = from_ahead(run, Frame::Meerkat, Some(Arms::Autocannon));
            run.launch_round(&car, Trigger::Pilot(0), None);
            run.fly_rounds(20. / Arms::Autocannon.gun().speed);
        }),
        ("Fletcher", &|run| {
            let mut pass = run.strafe_pass([AT[0], run.soil(AT[0], AT[1]), AT[1]], 0., 7);
            for tick in 0..240 {
                run.strafe(&mut pass, f64::from(tick) / 60., 1. / 60.);
            }
        }),
    ];
    for (name, fire) in weapons {
        let mut run = reserved(Side::Theirs);
        fire(&mut run);
        assert!(!run.host.is_empty(), "{name} brings nobody in");
        assert_eq!(run.host.len() as u32 + whole(&run), 4, "{name} moves each man once");
        assert!(run.host.iter().any(|foe| foe.hp < foe.full), "{name} hurts nobody");
    }
}

#[test]
fn a_section_and_the_soldiers_it_can_see_wear_each_other_down_at_a_post() {
    for side in Side::BOTH {
        let mut run = reserved(side);
        let post = change_with(&mut run, |fight, run| {
            let post = fight.posts[1].at;
            for group in &mut fight.theater.groups {
                (group.at, group.from, group.goal) = (post, post, 1);
            }
            for n in 0..4 {
                fight.join_line(run, side.other(), 0, [post[0] + 3. + f64::from(n), post[1] + 4.], 0.);
            }
            let ground = run.soil(post[0], post[1]);
            for foe in fight.friends.iter_mut().chain(&mut run.host) {
                (foe.t, foe.lift, foe.cool) = (1., ground, 0.);
            }
            post
        });
        assert!(run.nearest(post[0], post[1]) > 92., "no player calls the section in");
        change(&mut run, |fight, run| {
            let before = fight.armies[side as usize].strength;
            let (mut shot, mut wounded) = (false, false);
            for _ in 0..240 {
                fight.t += 0.5;
                run.t += 0.5;
                fight.advance_reserves(run);
                let line = if side == Side::Ours { &run.host } else { &fight.friends };
                shot |= line.iter().any(|foe| foe.rifle.is_some_and(|gun| gun.fired == Some(run.t)));
                wounded |= line.iter().any(|foe| foe.hp < foe.full);
            }
            let lost = 4 - fight.theater.groups[0].count();
            assert!(lost > 0 && wounded && shot, "{side:?}: {lost} lost, wounded {wounded}, shot {shot}");
            assert_eq!(fight.armies[side as usize].strength, before - f64::from(lost), "each loss is one ticket");
        });
    }
}

fn change_with<T>(run: &mut Run, act: impl FnOnce(&mut Conquest, &mut Run) -> T) -> T {
    let mut out = None;
    change(run, |fight, run| out = Some(act(fight, run)));
    out.expect("a fight")
}

#[test]
fn a_section_wiped_out_leaves_the_places_of_the_rest_as_they_were() {
    let mut run = starting(5);
    change(&mut run, |fight, run| {
        fight.open_reserves(run);
        let told = |fight: &Conquest| {
            let mut text = crate::json::Text::default();
            let mut out = Writer::new(&mut text);
            fight.write_theater(&mut out);
            text.0.matches("\"alive\":").count()
        };
        let sections = fight.theater.groups.len();
        assert_eq!(told(fight), sections);
        fight.theater.groups[0].alive = 0;
        assert_eq!(told(fight), sections);
    });
}

#[test]
fn an_unaffiliated_scavenger_cannot_claim_or_freeze_a_flag_or_charge_either_army() {
    let mut run = starting(0);
    change(&mut run, |fight, run| {
        run.host.clear();
        let [x, z] = fight.posts[2].at;
        let without = fight.line_at(run, 2, 0., 0.);
        let before = fight.armies.each_ref().map(|army| army.strength);
        let index = run.enlist(crate::rank::Class::Light, Rank::Minor, x, z, 0.);
        run.host[index].rifle.as_mut().expect("rifle").shelter = Some([x, 0., z]);
        assert_eq!(fight.line_at(run, 2, 0., 0.), without);
        assert_eq!(fight.soldiers(run, Side::Theirs).count(), 0);
        let kills = run.kills;
        fight.strike_lattice(run, false, &|_, _| 99.);
        assert_eq!(run.host[index].hp, 0.);
        assert_eq!(run.kills, kills);
        assert_eq!(fight.armies.each_ref().map(|army| army.strength), before);
    });
}
