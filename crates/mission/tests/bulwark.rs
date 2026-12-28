//! bulwark.cjs at 60 Hz: the windup and the strike survive hits, the contact lands on its clock, and the fall plays
//! its four cues with their stains while the player moves freely, the gate opening once on the last; then the
//! package's v3.3: either shoulder first, its wound bleeding, the roar, and the death that shoulder picks, and every
//! pose shot where its sprite shows the organ.

mod common;

use common::{FIRE, IDLE, PLAIN, Rig, file, ticks};
use mission::foes::{bulwark_pose, bulwark_sites};
use mission::parts::{Rage, Stain, Status, Volley};
use mission::poses::{hooks_at, points_at};
use mission::tables::{BULWARK_ASPECT, BULWARK_FOOT, Gun, Kind, Step};
use mission::{Act, Command, Held, Options};

const DT: f64 = 1.0 / 60.0;

/// The Bulwark's sprite and how far into it, now.
fn pose(rig: &Rig) -> (&'static str, f64) {
    bulwark_pose(&rig.run.host[0], rig.run.t)
}

#[test]
fn the_bulwark_winds_up_strikes_and_falls_on_its_clock() {
    let mut rig = Rig::kestrel(Options { steady: true, ..PLAIN });
    rig.start(Step::Vault);
    rig.run.player.z = -65.0;
    rig.enter(Step::Boss);
    rig.tick(IDLE);
    assert_eq!(pose(&rig).0, "idle");
    rig.until(10.0, IDLE, |run| run.host[0].wind);
    let start = rig.run.host[0].volley.as_ref().expect("a volley").start;
    let mut wound = 0.0;
    while rig.run.host[0].wind {
        rig.run.host[0].hurt = 0.1;
        let (name, age) = pose(&rig);
        assert_eq!(name, "windup");
        assert!(age >= wound && age <= 0.8);
        wound = age;
        rig.tick(IDLE);
    }
    assert!(wound > 0.73);
    assert_eq!(pose(&rig).0, "attack");
    assert!((rig.run.t - start - 0.96).abs() < 2.0 * DT);
    let charged = rig.run.t;
    while !rig.run.host[0].dealt {
        rig.run.host[0].hurt = 0.1;
        assert_eq!(pose(&rig).0, "attack");
        rig.tick(IDLE);
    }
    assert!(rig.run.shock.is_some() && rig.run.player.hp == 79.0);
    assert!((rig.run.t - charged - 0.45).abs() < DT + 1e-8);
    // The middle claws of the strike's frame meet the deck along the look, fixed on the tick of the strike.
    let (shock, boss, me) = (rig.run.shock.as_ref().expect("a strike"), &rig.run.host[0], rig.run.player);
    assert_eq!((shock.contact_x, shock.contact_z, shock.contact_yaw, shock.contact_mask), (boss.x, boss.z, me.yaw, 0));
    assert_eq!(hooks_at("attack", 0.45, 0), [[50.5, 169.25], [157.5, 169.25]]);
    for ([cx, cy], [x, z]) in hooks_at("attack", 0.45, 0).into_iter().zip(shock.claw_hits) {
        let h = 4.6 / 172.0;
        let (along, py) = ((cx + 0.5 - 104.0) * h, (164.0 - cy - 0.5) * h);
        let reach = (me.y - 0.063) / (me.y - py);
        assert_eq!(x, me.x + (boss.x + libm::cos(me.yaw) * along - me.x) * reach);
        assert_eq!(z, me.z + (boss.z + libm::sin(me.yaw) * along - me.z) * reach);
    }
    assert_eq!(pose(&rig).0, "attack");

    // One hit left, to the opened chest, mid-strike.
    let boss = &mut rig.run.host[0];
    (boss.mask, boss.parts, boss.hp) = (3, [0.0, 0.0, 1.5], 1.5);
    let (bx, bz) = (boss.x, boss.z);
    // The chest where the strike's frame shows it.
    let [across, high, _] = bulwark_sites(boss, rig.run.t)[2];
    let offset = (across - 0.5) * BULWARK_ASPECT * 4.6;
    let me = &mut rig.run.player;
    let range = libm::hypot(bx - me.x, bz - me.z);
    me.yaw = libm::atan2(bx - me.x, me.z - bz) + libm::asin(offset / range);
    me.pitch = libm::atan2((high - BULWARK_FOOT) * 4.6 - me.y, roots::sqrt(range * range - offset * offset));
    rig.tick(FIRE);
    assert_eq!(rig.run.step, Step::Exit);
    assert_eq!(rig.run.host[0].hp, 0.0);
    assert_eq!(pose(&rig), ("death", 0.0));
    assert!(rig.run.shock.is_none() && rig.run.discharge.is_none() && rig.run.host[0].volley.is_none());
    assert_eq!(rig.run.alarm, 0.0);
    let down = rig.run.t;
    let said = rig.log.fx.len();
    let rest = rig.run.marks.len();
    rig.paused_tick(Command::Use);
    assert_eq!(pose(&rig).1, 0.0);

    // The camera is free while it falls; the gate opens only on the last contact.
    rig.tick(Held { turn: 0.45, ..IDLE });
    assert_eq!(rig.run.door, 0.0);
    // The rupture bursts from the chest where the death's frame shows it, fixed under the look it fell under.
    rig.until(10.0, IDLE, |run| run.host[0].age >= 0.85);
    let [ru, rv, _] = points_at("death", 0.85, 7)[2];
    let rx = (ru - 0.5) * 4.6 * BULWARK_ASPECT;
    let (boss, burst) = (&rig.run.host[0], rig.run.discharge.expect("the rupture"));
    let yaw = boss.down_yaw.expect("its fall's look");
    assert!((burst.x - boss.x - rx * libm::cos(yaw)).abs() < 1e-8);
    assert!((burst.z - boss.z - rx * libm::sin(yaw)).abs() < 1e-8);
    assert!((burst.y - (rv - BULWARK_FOOT) * 4.6).abs() < 1e-8);
    rig.until(10.0, IDLE, |run| run.host[0].age >= 2.8);
    assert_eq!(rig.run.door, 0.0);
    assert_eq!(rig.log.fx[said..].iter().filter(|(name, ..)| *name == "gate").count(), 0);
    rig.until(10.0, IDLE, |run| run.door > 0.0);
    assert!(rig.run.host[0].age >= 2.9);
    rig.until(10.0, IDLE, |run| run.host[0].age >= 4.9);
    assert_eq!(rig.run.door, 1.0);
    assert!(pose(&rig).0 == "death" && pose(&rig).1 >= 4.2);
    let marks = rig.run.marks[rest..].to_vec();
    // The Gatling that felled it spins down first.
    let own = ["gate", "gatlingCoast"];
    let cues: Vec<_> = rig.log.fx[said..].iter().filter(|(name, ..)| !own.contains(name)).copied().collect();
    let gates: Vec<_> = rig.log.fx[said..].iter().filter(|(name, ..)| *name == "gate").copied().collect();
    assert_eq!(gates.len(), 1);
    assert!((gates[0].2 - down - 2.9).abs() < DT + 1e-8);
    let timings = [("blast", 17.0), ("crack", 32.0), ("down", 44.0), ("flesh", 58.0)];
    assert_eq!((cues.len(), marks.len()), (timings.len(), timings.len()));
    for (((name, frame), (said, _, at)), mark) in timings.iter().zip(&cues).zip(&marks) {
        assert_eq!(said, name);
        let lag = at - down - frame / 20.0;
        assert!((-1e-8..DT + 1e-8).contains(&lag), "{name} cue {lag} s late");
        assert_eq!((mark.born, mark.kind), (*at, Stain::Ichor));
    }
    assert!(rig.run.discharge.is_none());
    assert_eq!((rig.run.player.hp, rig.run.kills), (100.0, 1));
    rig.until(10.0, IDLE, |run| run.host[0].age > 8.0);
    assert_eq!(rig.log.fx.len(), said + timings.len() + own.len());
    assert_eq!(rig.run.marks.len(), rest + timings.len());
    assert_eq!(rig.run.host[0].kind, Kind::Bulwark);
}

/// The look onto the Bulwark's organ `j` where its sprite shows it now.
fn track(rig: &mut Rig, j: usize) {
    let boss = &rig.run.host[0];
    let [across, high, _] = bulwark_sites(boss, rig.run.t)[j];
    let (bx, bz) = (boss.x, boss.z);
    let me = &mut rig.run.player;
    let dist = libm::hypot(bx - me.x, me.z - bz);
    let off = (across - 0.5) * BULWARK_ASPECT * 4.6;
    me.yaw = libm::atan2(bx - me.x, me.z - bz) + libm::asin(off / dist);
    me.pitch = libm::atan2((high - BULWARK_FOOT) * 4.6 - me.y, roots::sqrt(dist * dist - off * off));
}

/// Shoots the organ `j` until it breaks, through the gun's own cadence.
fn break_part(rig: &mut Rig, j: usize) {
    let mut frames = 0;
    while rig.run.host[0].parts[j] > 0.0 {
        track(rig, j);
        rig.tick(FIRE);
        // Keep the actual ballistics and reload, but isolate the animation from adds
        // that otherwise walk in front of the ray during this stationary test.
        for nest in &mut rig.run.brood {
            nest.cancelled = Some(rig.run.t);
        }
        frames += 1;
        assert!(
            frames < 60 * 9,
            "failed shot at {j}, HP {}, boss HP {}, ammo {:?}",
            rig.run.player.hp,
            rig.run.host[0].hp,
            rig.run.rounds(Gun::Gatling)
        );
    }
}

/// Uneven damage once left the boss a sliver of health and no organ to take it from.
#[test]
fn a_fitted_weapon_whose_damage_is_uneven_fells_the_bulwark_with_its_last_organ() {
    let mut rig = Rig::kestrel(Options { assist: true, story: true, steady: true });
    rig.start(Step::Vault);
    rig.run.player.z = -65.0;
    rig.enter(Step::Boss);
    rig.act(&Act::Pause);
    rig.act(&Act::Armory { foundry: Gun::Crimson, variant: 1, sight: 0 });
    rig.act(&Act::Pause);
    for j in 0..3 {
        let mut left = ticks(60.0);
        while rig.run.host[0].parts[j] > 0.0 {
            // Held off at its cooldown, and the player kept whole: only the damage is under test.
            rig.run.host[0].cool = 2.0;
            rig.run.player.hp = 100.0;
            for nest in &mut rig.run.brood {
                nest.cancelled = Some(rig.run.t);
            }
            track(&mut rig, j);
            rig.tick(Held { aim: true, ..FIRE });
            left -= 1;
            assert!(left > 0, "organ {j} holds {:?}", rig.run.host[0].parts);
        }
    }
    assert_eq!((rig.run.host[0].hp, rig.run.step), (0.0, Step::Exit));
    let impacts = &rig.log.damage;
    assert_eq!(impacts.iter().filter(|hit| hit.2 == "break").count(), 2);
    assert_eq!(impacts.last().unwrap().2, "kill");
    assert!((impacts.iter().map(|hit| hit.1).sum::<f64>() - 950.).abs() < 1e-8);
}

#[test]
fn either_shoulder_first_bleeds_roars_and_picks_its_death() {
    for first in [0, 1] {
        let mut rig = Rig::kestrel(Options { steady: true, ..PLAIN });
        rig.start(Step::Vault);
        rig.run.player.z = -65.0;
        rig.enter(Step::Boss);
        rig.run.host[0].cool = 6.0;
        rig.run.gun = Some(Gun::Gatling);
        break_part(&mut rig, first);
        let boss = &rig.run.host[0];
        assert_eq!((boss.first_break, boss.mask), (Some(first), 1 << first));
        assert_eq!(boss.wounds.iter().map(|wound| wound.j).collect::<Vec<_>>(), [first]);
        assert_eq!(pose(&rig).0, "hit");
        // The chest stays locked behind the other shoulder.
        let locked = rig.run.host[0].hp;
        let impacts = rig.log.damage.len();
        for _ in 0..44 {
            track(&mut rig, 2);
            rig.tick(FIRE);
        }
        assert_eq!(rig.run.host[0].hp, locked);
        assert_eq!(rig.log.damage.len(), impacts);
        assert!(rig.run.marks.iter().any(|mark| mark.kind == Stain::Seep));
        // The reinforced shoulder takes 22 hits after the carapace opens. Allow a 1.6 s roar.
        rig.ticks(31, IDLE);
        rig.run.host[0].cool = 5.25;
        break_part(&mut rig, 1 - first);
        let boss = &rig.run.host[0];
        assert_eq!((boss.wounds.len(), boss.first_break, boss.mask), (2, Some(first), 3));
        assert_eq!(pose(&rig).0, "rage");
        assert_eq!(rig.log.voices.iter().filter(|voice| **voice == Some("bwRage")).count(), 1);
        let mut previous = -1.0;
        while !rig.run.host[0].wind {
            let (action, time) = pose(&rig);
            assert_eq!(action, "rage");
            assert!(time >= previous && time < 1.6);
            previous = time;
            rig.tick(IDLE);
        }
        assert!(previous > 1.42);
        assert_eq!(pose(&rig).0, "windup");
        break_part(&mut rig, 2);
        let expected = if first == 1 { "deathR" } else { "death" };
        assert_eq!(pose(&rig).0, expected);
        let boss = &rig.run.host[0];
        assert_eq!((boss.mask, boss.first_break, rig.run.kills), (7, Some(first), 1));
        let deaths: Vec<_> =
            rig.log.voices.iter().filter(|voice| matches!(voice, Some("bwDeath" | "bwDeathR"))).collect();
        assert_eq!(deaths, [&Some(if first == 1 { "bwDeathR" } else { "bwDeath" })]);
        assert!(boss.volley.is_none() && rig.run.shock.is_none());
        let after = rig.run.marks.len();
        // The contacts stay where the fall fixed them when the player turns away.
        rig.run.player.yaw += core::f64::consts::PI;
        rig.ticks(ticks(5.0), IDLE);
        let boss = &rig.run.host[0];
        assert!(boss.drops.is_empty());
        assert_eq!(pose(&rig).0, expected);
        let impacts: Vec<_> = rig.run.marks[after..].iter().filter(|mark| mark.kind == Stain::Ichor).collect();
        assert_eq!(impacts.len(), 4);
        assert!(impacts[1].x < boss.x, "the left brace stays planted through the reach");
        for mark in &impacts[2..] {
            assert_eq!((mark.x - boss.x).signum(), if first == 1 { 1.0 } else { -1.0 }, "an impact changed sides");
        }
        assert!(rig.run.marks.len() <= 52 && boss.wounds.len() == 2);
    }
}

#[test]
fn every_pose_is_shot_where_its_sprite_shows_the_organ() {
    let mut rig = Rig::new(file("Scout", Some(Gun::Crimson)), Options { steady: true, ..PLAIN });
    let phases = [("idle", 44, 2.2), ("walk", 32, 1.6), ("windup", 16, 0.8), ("attack", 25, 1.22), ("hit", 7, 0.28)];
    let mut samples = 0;
    for mask in 0..4 {
        for (id, count, duration) in phases.into_iter().chain([("rage", 32, 1.6)]) {
            for frame in 0..count {
                let age = (f64::from(frame) + 0.25) * duration / f64::from(count);
                for (j, [across, high, _]) in points_at(id, age, mask).into_iter().enumerate() {
                    if mask & (1 << j) != 0 {
                        continue;
                    }
                    rig.start(Step::Vault);
                    rig.enter(Step::Boss);
                    // The round flies on the next tick's clock.
                    let shot = rig.run.t + 1.0 / 60.0;
                    let boss = &mut rig.run.host[0];
                    boss.status = match id {
                        "walk" => Status::Walk,
                        "attack" => Status::Attack,
                        _ => Status::Idle,
                    };
                    (boss.mask, boss.age, boss.cool, boss.parts[j]) = (mask, age, 3.0, 1.5);
                    match id {
                        "windup" => {
                            let start = shot - age / 0.8;
                            boss.wind = true;
                            let volley = Volley {
                                tracks: Vec::new(),
                                phase: 0,
                                radius: 0.0,
                                power: 0.0,
                                start,
                                finish: start + 1.45,
                            };
                            boss.volley = Some(volley);
                        }
                        "rage" => boss.rage = Some(Rage { born: shot - age, end: shot - age + 1.6 }),
                        "hit" => boss.hurt = 0.16 * (1.0 - age / 0.28),
                        _ => {}
                    }
                    rig.run.gun = Some(Gun::Gatling);
                    assert_eq!(bulwark_pose(&rig.run.host[0], shot).0, id);
                    let (bx, bz) = (rig.run.host[0].x, rig.run.host[0].z);
                    let me = &mut rig.run.player;
                    (me.z, me.x) = (-62.0, if frame % 2 == 1 { -3.9 } else { 4.3 });
                    let (offset, y) = ((across - 0.5) * 4.6 * BULWARK_ASPECT, (high - BULWARK_FOOT) * 4.6);
                    let dist = libm::hypot(bx - me.x, bz - me.z);
                    me.yaw = libm::atan2(bx - me.x, me.z - bz) + libm::asin(offset / dist);
                    me.pitch = libm::atan2(y - me.y, roots::sqrt(dist * dist - offset * offset));
                    let (x, z) = (bx + libm::cos(me.yaw) * offset, bz + libm::sin(me.yaw) * offset);
                    let mut then = rig.run.clone();
                    then.t = shot;
                    let target = then.target(&then.host[0]).expect("a target");
                    assert_eq!(target.part, Some(j), "wrong socket on {id}/{mask}/{frame}/{j}");
                    assert_eq!(target.shield, j == 2 && mask != 3);
                    rig.tick(FIRE);
                    let anchored = |[px, py, pz]: [f64; 3]| libm::hypot(libm::hypot(px - x, py - y), pz - z) < 1e-8;
                    let trace = rig.run.trace.expect("a shot");
                    assert!(anchored([trace.x, trace.y, trace.z]), "the shot drifted on {id}/{mask}/{frame}/{j}");
                    if j < 2 {
                        let wound = rig.run.host[0].wounds[0];
                        assert!(anchored([wound.x, wound.y, wound.z]), "the shell drifted");
                    }
                    samples += 1;
                }
            }
        }
    }
    assert!(samples > 1000);
}

/// Meet one cast through the live lock and attack clock, with room to sidestep.
fn locked(round: u32) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Vault);
    rig.run.player.z = -56.0;
    rig.enter(Step::Boss);
    rig.run.host[0].round = round;
    rig.until(2.0, IDLE, |run| run.host[0].wind);
    rig
}

#[test]
fn the_low_wave_misses_a_timed_jump_but_catches_a_premature_one() {
    for (delay, hp) in [(0.0, 68.0), (0.02, 68.0), (0.2, 100.0), (0.53, 100.0), (1.35, 68.0)] {
        let mut rig = locked(2);
        let cast = rig.run.host[0].volley.as_ref().unwrap().clone();
        assert_eq!((cast.phase, cast.tracks.len()), (3, 2));
        if delay > 0.0 {
            rig.until(2.0, IDLE, |run| run.alarm - run.t < delay);
            rig.command(Command::Jump);
        }
        rig.until(2.0, IDLE, |run| run.shock.is_some());
        assert_eq!(rig.run.player.hp, hp);
        assert_eq!(rig.run.player.motion.height >= 0.25, hp == 100.0);
        assert!((rig.run.t - cast.finish).abs() < 2.0 * DT);
        rig.ticks(20, IDLE);
        assert_eq!(rig.run.player.hp, hp, "a second hit after contact");
    }
}

#[test]
fn a_charge_plants_on_its_original_axis_and_crosscuts_can_be_sidestepped() {
    for (round, phase, count, hp) in [(1, 4, 1, 64.0), (4, 5, 4, 66.0)] {
        for dodge in [true, false] {
            let mut rig = locked(round);
            let boss = &rig.run.host[0];
            let cast = boss.volley.clone().unwrap();
            assert_eq!((cast.phase, cast.tracks.len()), (phase, count));
            let (x, z) = (boss.x, boss.z);
            let input = Held { x: if dodge { 1.0 } else { 0.0 }, ..IDLE };
            rig.until(1.2, input, |run| run.host[0].status == Status::Attack);
            let mut previous = 0.0;
            while !rig.run.host[0].dealt {
                let boss = &rig.run.host[0];
                if phase == 4 {
                    let [origin, tip] = cast.tracks[0];
                    assert!(mission::foes::area_dist(boss.x, boss.z, origin, tip) < 1e-8, "retargeted dash");
                } else {
                    assert_eq!(boss.x, x);
                }
                assert_eq!(boss.volley.as_ref(), Some(&cast));
                let age = pose(&rig).1;
                assert!(age >= previous && age <= 0.45);
                previous = age;
                rig.tick(input);
            }
            let boss = &rig.run.host[0];
            if phase == 4 {
                assert!((libm::hypot(boss.x - x, boss.z - z) - 6.8).abs() < 1e-6);
            } else {
                assert_eq!(boss.z, z);
            }
            assert_eq!(rig.run.player.hp, if dodge { 100.0 } else { hp });
            assert!((rig.run.t - cast.finish).abs() < 2.0 * DT);
        }
    }
}

#[test]
fn a_newly_broken_plate_absorbs_three_quarters_of_a_hit_then_falls_away() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Vault);
    rig.run.player.z = -64.0;
    rig.enter(Step::Boss);
    rig.run.gun = Some(Gun::Gatling);
    rig.run.host[0].cool = 6.0;
    break_part(&mut rig, 0);
    rig.ticks(9, IDLE);
    track(&mut rig, 1);
    rig.tick(FIRE);
    let boss = &rig.run.host[0];
    let chipped = boss.parts[1];
    assert_eq!(chipped, 33.0 - 1.5 * 0.25);
    let (id, amount, result) = *rig.log.damage.last().unwrap();
    assert_eq!((id, result), (boss.id, "weak"));
    assert!((amount - 1.5 * 0.25 / boss.full * 950.).abs() < 1e-8);
    rig.until(1.3, IDLE, |run| !mission::foes::braced(&run.host[0], run.t));
    track(&mut rig, 1);
    rig.tick(FIRE);
    assert_eq!(rig.run.host[0].parts[1], chipped - 1.5);
}
