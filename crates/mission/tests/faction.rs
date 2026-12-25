//! Surface encounter checks use the ordinary simulation clock and input path.

mod common;
use common::{FIRE, IDLE, PLAIN, Rig};
use mission::agreement::Pilot;
use mission::parts::Status;
use mission::tables::{FACTION_KEYS, Gun, Kind};
use mission::{Act, Command, Held, Step};

fn section() -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Pad);
    rig
}

fn one() -> Rig {
    let mut rig = section();
    rig.run.host.clear();
    let id = rig.run.spawn(Kind::Soldier, 0., -107., 0.);
    rig.run.host[id].cool = 0.;
    rig.until(0.25, IDLE, |run| run.host[0].wind);
    rig
}

#[test]
fn the_opening_gives_control_back_before_the_first_shot_and_bounds_the_firing_line() {
    for story in [false, true] {
        let mut rig = section();
        rig.run.options.story = story;
        assert_eq!(rig.run.host.len(), 16);
        assert!(rig.run.host.iter().all(|foe| foe.kind == Kind::Soldier && foe.rifle.is_some()));
        rig.ticks(195, IDLE);
        assert_eq!(rig.log.count("dorsetShot"), 0);
        assert_eq!(rig.run.player.hp, 100.);
        let mut peak = 0;
        for _ in 0..7 * 60 {
            rig.tick(IDLE);
            let guns = rig.run.host.iter().filter(|foe| foe.status == Status::Attack).count();
            peak = peak.max(guns);
            for foe in &rig.run.host {
                // Over a panel only once he has climbed it.
                assert!(rig.run.cover_at(foe.x, foe.z) <= foe.lift + 0.6, "rifleman {} went through a panel", foe.id);
            }
        }
        // Two rifles and one Scout, or a single gun in the story.
        assert_eq!(peak, if story { 1 } else { 3 });
        assert!(rig.log.count("dorsetShot") > 3);
        assert!(rig.run.player.hp < 100.);
        assert!(!rig.run.dead);
        assert_eq!(rig.log.count("skitter") + rig.log.count("husk"), 0);
    }
}

#[test]
fn a_locked_burst_can_be_dodged_and_does_not_fire_through_friends_or_a_new_screen() {
    let mut stationary = one();
    let start = stationary.run.t;
    stationary.paused_tick(Command::Reload);
    stationary.ticks(40, IDLE);
    assert_eq!(stationary.log.count("dorsetShot"), 0);
    stationary.ticks(40, IDLE);
    assert_eq!(stationary.log.count("dorsetShot"), 3);
    assert_eq!(stationary.run.player.hp, 96.);
    let fired: Vec<_> = stationary.log.fx.iter().filter(|(cue, ..)| *cue == "dorsetShot").collect();
    for (index, (_, _, time)) in fired.into_iter().enumerate() {
        let at = start + 0.68 + index as f64 * Gun::Dorset.arms().interval;
        assert!((at - time).abs() < 0.017);
    }
    let mut dodge = one();
    dodge.ticks(32, Held { x: 1., ..IDLE });
    dodge.ticks(48, IDLE);
    assert_eq!(dodge.log.count("dorsetShot"), 3);
    assert_eq!(dodge.run.player.hp, 100.);
    let mut ally = one();
    ally.ticks(39, IDLE);
    ally.run.spawn(Kind::Soldier, 0., -98., 0.);
    ally.ticks(4, IDLE);
    assert_eq!(ally.log.count("dorsetShot"), 0);
    assert_ne!(ally.run.host[0].status, Status::Attack);

    let mut covered = section();
    covered.run.host.clear();
    // The tall outside panel at x 8.44 blocks an upright soldier. Its east edge
    // leaves a slit open when the player stands a single step farther right.
    let id = covered.run.spawn(Kind::Soldier, 8.44, -103., 0.);
    covered.run.host[id].cool = 0.;
    covered.run.player.x = 10.4;
    covered.run.player.z = -94.;
    covered.until(0.28, IDLE, |run| run.host[0].wind);
    covered.run.player.x = 8.44;
    covered.tick(IDLE);
    assert!(!covered.run.host[0].wind);
    covered.ticks(44, IDLE);
    assert_eq!(covered.log.count("dorsetShot"), 0);
}

#[test]
fn a_round_past_the_shoulder_breaks_aim_without_awarding_a_hit() {
    let mut rig = one();
    rig.run.player.yaw = 0.048;
    rig.run.player.pitch = -0.009;
    let old = rig.run.host[0].clone();
    rig.tick(FIRE);
    let foe = &rig.run.host[0];
    assert_eq!(foe.hp, old.hp);
    assert_eq!(foe.status, Status::Idle);
    assert!(foe.rifle.unwrap().suppressed > 0.);
    assert!(!foe.wind);
    rig.ticks(30, IDLE);
    assert!(rig.run.host[0].rifle.unwrap().step > 0.5);
    assert_eq!(rig.log.count("dorsetShot"), 0);
}

#[test]
fn the_magazine_empties_before_the_reload_and_the_section_cannot_fire_during_fletcher() {
    let mut rig = one();
    rig.until(50., IDLE, |run| run.host[0].rifle.unwrap().reloading);
    assert_eq!(rig.log.count("dorsetShot"), 24);
    let at = (rig.run.host[0].x, rig.run.host[0].z);
    rig.ticks(99, IDLE);
    assert_eq!(at, (rig.run.host[0].x, rig.run.host[0].z));
    assert_eq!(rig.log.count("dorsetShot"), 24);
    assert_eq!(rig.log.count("dorsetReload"), 1);
    rig.until(2., IDLE, |run| run.host[0].wind);
    rig.enter(Step::Strafe);
    rig.ticks(110, IDLE);
    assert_eq!(rig.log.count("dorsetShot"), 24);
    assert!(!rig.run.host[0].wind);
}

#[test]
fn the_relay_dead_survive_the_stage_change_and_only_settled_bodies_behind_the_camera_retire() {
    let mut rig = section();
    rig.run.host.clear();
    for i in 0..31 {
        let index = rig.run.spawn(Kind::Soldier, 0., if i == 0 { -124. } else { -91. }, 0.);
        let foe = &mut rig.run.host[index];
        foe.hp = 0.;
        foe.status = Status::Death;
        foe.age = if i == 1 { 4. } else { 10. };
        foe.down_at = Some(rig.run.t - foe.age);
    }
    rig.run.player.z = -101.;
    let first = rig.run.host[0].id;
    let recent = rig.run.host[1].id;
    rig.enter(Step::Siege);
    assert_eq!(rig.run.host.len(), 31 + 20);
    rig.ticks(10, IDLE);
    let dead: Vec<_> = rig.run.host.iter().filter(|foe| foe.hp <= 0.).map(|foe| foe.id).collect();
    assert_eq!(dead.len(), 29);
    assert!(dead.contains(&first) && dead.contains(&recent));
}

#[test]
fn checkpoint_retry_restores_guards_and_both_routes_without_inheriting_the_old_target() {
    let mut rig = section();
    rig.until(6., IDLE, |run| run.player.hp < 100.);
    rig.run.dead = true;
    rig.act(&Act::Retry { flip_damage: false });
    assert_eq!(rig.run.step, Step::Pad);
    assert_eq!(rig.run.host.len(), 16);
    assert_eq!(rig.run.route.alerted, [false; 2]);
    assert!(rig.run.host.iter().all(|foe| !foe.wind && foe.rifle.unwrap().fired.is_none()));
    for (x, z) in [(-36., -114.), (34., -129.)] {
        (rig.run.player.x, rig.run.player.z) = (x, z);
        rig.command(Command::Use);
        rig.command(Command::Use);
    }
    assert_eq!(rig.run.host.len(), 40);
    assert!(rig.run.host.iter().all(|foe| foe.kind == Kind::Soldier));
    assert_eq!(rig.log.count("skitter"), 0);
}

#[test]
fn each_starter_can_clear_the_yard_after_the_surface_checkpoint() {
    for gun in FACTION_KEYS {
        let mut pilot = Pilot::new();
        pilot.run.profile.starter = Some(gun);
        pilot.run.start(Step::Pad);
        for _ in 0..180 * 60 {
            if pilot.run.step == Step::Repair || pilot.run.dead {
                break;
            }
            assert!(pilot.fly());
            let _ = pilot.run.drain();
        }
        assert_eq!(pilot.run.step, Step::Repair, "stranded with {gun:?}");
        assert_eq!(pilot.run.kills, 128, "unresolved soldiers with {gun:?}");
        assert!(pilot.run.host.iter().all(|foe| foe.kind == Kind::Soldier && foe.hp <= 0.));
    }
}

#[test]
fn fletcher_hits_the_panthers_and_every_runner_even_with_all_three_waves_alive() {
    let mut rig = section();
    rig.run.host.clear();
    rig.enter(Step::Siege);
    // Survive without returning fire so every reinforcement reaches the pass.
    for _ in 0..24 * 60 {
        if rig.run.step == Step::Strafe {
            break;
        }
        rig.run.player.hp = 100.;
        rig.tick(IDLE);
    }
    assert_eq!(rig.run.step, Step::Strafe);
    assert_eq!(rig.run.host.len(), 88);
    let mut fixed = [None; 60];
    fixed[0] = Some([0., -147.]);
    fixed[7] = Some([-10., -149.]);
    fixed[14] = Some([10., -149.]);
    let mut slots = fixed.map(|target| target.is_some());
    let mut doubled = 0;
    for foe in &rig.run.host {
        let time = foe.kill_at.expect("a scheduled impact");
        let slot = ((time - 1.55) * 20.8 - 0.28).round() as usize;
        doubled += usize::from(slots[slot]);
        slots[slot] = true;
        assert!(rig.run.fletcher[slot].is_some());
        assert!((time - (1.55 + (0.14 + slot as f64 * 0.5) / 10.4)).abs() < 1e-12);
    }
    // 57 rounds have a runner each. The 31 beyond them share the nearest round's blast.
    assert_eq!(doubled, 88 - 57);
    let start = rig.run.t;
    for _ in 0..6 * 60 {
        rig.tick(IDLE);
        for i in 0..60 {
            let release = 1.55 + (i as f64 * 0.5 - 0.5) / 10.4;
            if slots[i] && rig.run.age >= release {
                let point = rig.run.fletcher[i].unwrap();
                assert_eq!(*fixed[i].get_or_insert(point), point);
            }
        }
    }
    assert_eq!(rig.run.kills, 88);
    for foe in &rig.run.host {
        let delay = foe.down_at.unwrap() - start - foe.kill_at.unwrap();
        assert!((0.0..=1. / 60. + 1e-8).contains(&delay));
    }
    let state = rig.run.state_json();
    assert!(state.contains(r#""fall":"gib""#));
    assert!(state.contains(r#""fall":"blast""#));
    rig.ticks(120, IDLE);
    assert_eq!(rig.run.step, Step::Repair);
    assert_eq!(rig.run.fletcher.as_slice(), &fixed);
    rig.start(Step::Pad);
    assert!(rig.run.fletcher.is_empty());
}

#[test]
fn an_oversized_formation_cannot_steal_a_round_from_the_lead_panther() {
    let mut rig = section();
    rig.run.host.clear();
    for i in 0..58 {
        rig.run.spawn(Kind::Soldier, f64::from(i) - 29., -125., 0.);
    }
    rig.enter(Step::Strafe);
    assert_eq!(rig.run.host.iter().filter(|foe| foe.kill_at.is_some()).count(), 58);
    assert!(rig.run.fletcher.iter().all(Option::is_some));
    assert_eq!(rig.run.fletcher[0], Some([0., -147.]));
}

#[test]
fn an_occupied_gate_changes_before_first_sight_and_never_after() {
    let mut rig = section();
    rig.run.host.clear();
    rig.enter(Step::Siege);
    for i in 0..20 {
        let enemy = &rig.run.host[i];
        assert!(enemy.t < 0.);
        // A player who boosted to the entry lane after the wave was scheduled.
        (rig.run.player.x, rig.run.player.z) = (enemy.x, enemy.z);
        rig.until(1., IDLE, |run| run.host[i].t >= 0.);
        let enemy = &rig.run.host[i];
        let (x, z) = (enemy.x, enemy.z);
        assert!(rig.run.near(x, z) >= 16.);
        assert_eq!(rig.run.cover_at(x, z), 0.);
        assert!(!enemy.wind);
        // Once visible, reaching the same position only produces ordinary avoidance.
        (rig.run.player.x, rig.run.player.z) = (x, z);
        rig.tick(IDLE);
        assert!(rig.run.near(rig.run.host[i].x, rig.run.host[i].z) < 0.06);
    }
}

#[test]
fn the_last_files_do_not_enter_on_top_of_an_earlier_rifleman() {
    for (x, z) in [(-8., -125.), (18., -137.), (20., -141.), (27., -141.), (0., -101.)] {
        let mut rig = section();
        rig.enter(Step::Siege);
        rig.run.host.clear();
        rig.run.wave = 2;
        rig.run.age = 20.99;
        (rig.run.player.x, rig.run.player.z) = (x, z);
        let mut arrivals = 0;
        for _ in 0..2 * 60 {
            rig.tick(IDLE);
            for foe in rig.run.host.iter().filter(|foe| (0.0..1. / 60.).contains(&foe.t)) {
                arrivals += 1;
                assert!(rig.run.near(foe.x, foe.z) >= 16.);
                assert_eq!(rig.run.cover_at(foe.x, foe.z), 0.);
                for other in rig.run.host.iter().filter(|other| other.id != foe.id && other.t >= 0.) {
                    let gap = mission::maths::hypot(&[foe.x - other.x, foe.z - other.z]);
                    assert!(gap > 1., "gate overlap at ({x}, {z}): {} and {} are {gap} m apart", foe.id, other.id);
                }
            }
        }
        assert_eq!(arrivals, 40);
    }
}

#[test]
fn guards_whose_sight_is_lost_rally_to_the_remaining_alerted_relay() {
    let mut rig = section();
    rig.run.host.clear();
    rig.run.route.alerted = [true, true];
    rig.run.route.linked = [true, false];
    (rig.run.player.x, rig.run.player.z) = (36., -128.);
    rig.run.spawn(Kind::Soldier, -18., -113., 0.);
    rig.ticks(38, IDLE);
    // The recovered west relay is behind him. He crosses the field to his east.
    assert!(rig.run.host[0].x > -17.);
    assert!(rig.run.host[0].z < -113.);
}

#[test]
fn the_same_sentries_wait_through_the_exit_shot_or_a_skip() {
    for frames in [0, 75, 350] {
        let mut rig = Rig::kestrel(PLAIN);
        rig.start(Step::Exit);
        rig.run.enter(Step::Emerge);
        let before = rig.run.host.clone();
        assert_eq!(before.len(), 16);
        assert!(
            before.iter().all(|guard| guard.kind == Kind::Soldier && guard.status == Status::Idle && guard.t >= 0.)
        );
        rig.ticks(frames, IDLE);
        assert_eq!(rig.run.step, Step::Emerge);
        rig.run.advance();
        assert_eq!(rig.run.step, Step::Pad);
        assert_eq!(rig.run.host, before);
        rig.ticks(120, IDLE);
        assert_eq!(rig.log.count("dorsetShot"), 0);
        assert_eq!(rig.run.player.hp, 100.);
    }
}

#[test]
fn contact_breaks_the_lock_for_the_blade_and_the_whole_warning_plays_before_a_fresh_burst() {
    let mut rig = section();
    rig.run.host.clear();
    rig.run.player.z = -109.;
    let id = rig.run.spawn(Kind::Soldier, 0., -114., 0.);
    rig.run.host[id].cool = 0.;
    rig.until(0.25, IDLE, |run| run.host[0].wind);
    rig.ticks(39, IDLE);
    rig.run.player.z = -113.55;
    rig.tick(IDLE);
    assert!(!rig.run.host[0].wind);
    assert_eq!(rig.log.count("dorsetShot"), 0);
    rig.until(0.25, IDLE, |run| run.host[0].rifle.unwrap().blade);
    // Out of the blade's reach, he raises the rifle again.
    rig.run.player.z = -100.;
    rig.until(4., IDLE, |run| run.host[0].wind && !run.host[0].rifle.unwrap().blade);
    assert_eq!(rig.run.player.hp, 100.);
    rig.ticks(40, IDLE);
    assert_eq!(rig.log.count("dorsetShot"), 0);
    rig.ticks(2, IDLE);
    assert_eq!(rig.log.count("dorsetShot"), 1);
}

#[test]
fn a_pack_landing_forces_clearance_in_open_ground_against_panels_and_in_corners() {
    for (x, z, px, pz) in
        [(0., -112., 0., -112.), (7., -96.7, 7., -97.1), (43.6, -140.6, 42.7, -139.7), (-43.6, -89.4, -43.4, -89.6)]
    {
        let mut rig = section();
        rig.run.host.clear();
        (rig.run.player.x, rig.run.player.z) = (px, pz);
        let id = rig.run.spawn(Kind::Soldier, x, z, 0.);
        rig.run.host[id].cool = 0.;
        for _ in 0..240 {
            rig.run.player.hp = 100.;
            rig.tick(IDLE);
            let guard = &rig.run.host[0];
            assert_eq!(rig.run.cover_at(guard.x, guard.z), 0.);
            assert!((-43.6..=43.6).contains(&guard.x) && (-140.6..=-89.4).contains(&guard.z));
            if guard.wind && !guard.rifle.unwrap().blade {
                assert!(rig.run.near(guard.x, guard.z) >= 1.85);
                break;
            }
        }
        let guard = &rig.run.host[0];
        assert!(guard.wind && !guard.rifle.unwrap().blade, "guard trapped at ({x}, {z})");
        assert_eq!(rig.log.count("dorsetShot"), 0);
    }
}

#[test]
fn two_runners_at_the_same_gate_split_before_they_raise_their_rifles() {
    let mut rig = section();
    rig.run.host.clear();
    for _ in 0..2 {
        rig.run.spawn(Kind::Soldier, 0., -112., 0.005);
    }
    rig.tick(IDLE);
    assert!(rig.run.host[0].x < 0. && rig.run.host[1].x > 0.);
    rig.ticks(29, IDLE);
    let [left, right] = &rig.run.host[..] else { panic!("both runners must be present") };
    assert!((left.x - right.x).abs() > 0.76);
    assert_eq!(rig.log.count("dorsetShot"), 0);
}

#[test]
fn riflemen_hold_their_distance_and_do_not_turn_on_the_spot() {
    // A minute in the open at the yard's middle: the section keeps its firing distance from where it saw the player,
    // and a step into cover does not turn a man straight back out of it, his sprite flipping each think.
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Siege);
    (rig.run.player.x, rig.run.player.z) = (12., -110.);
    let (mut close, mut turns, mut last) = (0, 0, std::collections::BTreeMap::new());
    for _ in 0..60 * 60 {
        rig.run.player.hp = 100.;
        rig.run.dead = false;
        rig.tick(IDLE);
        for foe in rig.run.host.iter().filter(|foe| foe.hp > 0. && foe.t >= 0.) {
            let Some(gun) = foe.rifle else { continue };
            if mission::maths::hypot(&[foe.x - rig.run.player.x, foe.z - rig.run.player.z]) < 6. {
                close += 1;
            }
            let back = |old: f64| {
                (gun.heading - old + std::f64::consts::PI).rem_euclid(std::f64::consts::TAU) - std::f64::consts::PI
            };
            if let Some(&(old, x, z)) = last.get(&foe.id)
                && (x, z) != (foe.x, foe.z)
                && back(old).abs() > 2.
            {
                turns += 1;
            }
            last.insert(foe.id, (gun.heading, foe.x, foe.z));
        }
    }
    // Before: 338 rifleman-ticks inside 6 m and 157 about-turns; the side the section sweeps still changes.
    assert_eq!(close, 0);
    assert!(turns < 130, "{turns} about-turns");
}
