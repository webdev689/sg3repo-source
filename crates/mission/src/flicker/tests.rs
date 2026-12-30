use super::*;
use crate::{Options, Profile, Step, tables::Kind};

fn scene(intro: bool) -> (Run, Enemy) {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1847);
    run.start(Step::Survivors);
    run.host.clear();
    run.furthest_z = 155.;
    let id = run.spawn(Kind::Husk, 11., 143., 0.);
    let mut foe = run.host.remove(id);
    assert_eq!(foe.lift, 2.42);
    foe.flicker = Some(Flicker::new(1847, intro));
    pilot(&mut run, 9., 153.);
    (run, foe)
}

fn pilot(run: &mut Run, x: f64, z: f64) {
    run.player.x = x;
    run.player.z = z;
    run.player.motion.height = crate::foes::navigation::footing(x, z);
    run.player.y = run.player.motion.height + 1.61;
}

fn hunt(foe: &Enemy) -> &Flicker {
    foe.flicker.as_ref().expect("Flicker")
}

fn ticks(run: &mut Run, foe: &mut Enemy, count: u32) {
    for _ in 0..count {
        run.advance_flicker(foe, 1. / 60.);
    }
}

#[test]
fn demonstration_marks_the_glass_then_changes_lane_before_any_live_shot() {
    let (mut run, mut foe) = scene(true);
    let hp = run.player.hp;
    ticks(&mut run, &mut foe, 38);
    assert_eq!(hunt(&foe).phase, Phase::Listen);
    ticks(&mut run, &mut foe, 1);
    assert_eq!(hunt(&foe).phase, Phase::Charge);
    let ray = hunt(&foe).ray;
    assert!((ray[0] - 7.05).abs() < 1e-9);
    assert_eq!(ray[2], 143.);
    assert!((3.35..3.77).contains(&ray[1]));
    // Run right through the warning shot. A collision would ordinarily be certain.
    pilot(&mut run, 9., 143.);
    assert!(touches(&run, [11., 3.35, 143.], ray));
    ticks(&mut run, &mut foe, CHARGE + FIRE - 1);
    assert_eq!(hunt(&foe).phase, Phase::Fire);
    assert_eq!(hunt(&foe).ray, ray);
    assert_eq!(run.player.hp, hp);
    pilot(&mut run, 5.6, 155.);
    ticks(&mut run, &mut foe, 1);
    assert_eq!(hunt(&foe).phase, Phase::Shift);
    assert!(!hunt(&foe).demo);
    let mark = hunt(&foe).to;
    assert!((mark[0] - 11.).abs() > 0.5, "mark {mark:?} yaw {}", run.player.yaw);
    for tick in 1..=29 {
        ticks(&mut run, &mut foe, 1);
        assert_eq!(hunt(&foe).invulnerable(), (4..24).contains(&tick));
        assert_eq!(run.wall_at(foe.x, foe.z, 0.3), 0.);
    }
    assert_eq!(hunt(&foe).phase, Phase::Idle);
    assert!(hypot(&difference(mark, [foe.x, foe.lift, foe.z])) < 1e-9);
    assert!(sees(&run, [foe.x, foe.lift + MUZZLE, foe.z], target(run.player)));
    ticks(&mut run, &mut foe, WAIT + CHARGE - 1);
    assert_eq!(hunt(&foe).phase, Phase::Charge);
    assert_eq!(run.player.hp, hp);
    ticks(&mut run, &mut foe, 1);
    assert_eq!(hunt(&foe).phase, Phase::Fire);
    assert_eq!(run.player.hp, hp - 25.);
}

#[test]
fn a_locked_lane_survives_a_dodge_but_can_only_hit_once_on_reentry() {
    let (mut run, mut foe) = scene(false);
    let hp = run.player.hp;
    ticks(&mut run, &mut foe, 39);
    let initial = hunt(&foe).direction;
    pilot(&mut run, 4., 143.); // Behind the specimen case.
    ticks(&mut run, &mut foe, 20);
    assert_eq!(hunt(&foe).direction, initial);
    pilot(&mut run, 11., 149.);
    ticks(&mut run, &mut foe, LOCK - 20);
    let locked = hunt(&foe).direction;
    assert_ne!(locked, initial);
    assert_eq!(locked[0], 0.);
    pilot(&mut run, 10., 149.);
    ticks(&mut run, &mut foe, CHARGE - LOCK);
    assert_eq!(hunt(&foe).phase, Phase::Fire);
    assert_eq!(hunt(&foe).direction, locked);
    assert_eq!(run.player.hp, hp);
    pilot(&mut run, 11., 149.);
    run.player.motion.height += 1.6;
    ticks(&mut run, &mut foe, 1);
    assert_eq!(run.player.hp, hp, "jump clears the beam");
    run.player.motion.height -= 1.6;
    ticks(&mut run, &mut foe, FIRE - 2);
    assert_eq!(run.player.hp, hp - 25.);
    assert_eq!(hunt(&foe).phase, Phase::Fire);
    ticks(&mut run, &mut foe, 1);
    assert_eq!(hunt(&foe).phase, Phase::Recover);
    assert_eq!(hunt(&foe).multiplier(), 1.5);
    ticks(&mut run, &mut foe, RECOVER);
    assert_eq!(hunt(&foe).phase, Phase::Shift);
    assert_eq!(hunt(&foe).multiplier(), 1.);
}

#[test]
fn damage_includes_the_rupture_bonus_and_stun_multiplier() {
    let (mut run, _) = scene(true);
    run.stage_specimen();
    let actor = run.host[0].flicker.as_mut().unwrap();
    actor.phase = Phase::Charge;
    actor.stress = 2;
    for expected in [28., 30.] {
        run.lattice_hit(0, 1., [11., 3., 143.]);
        let amount = run.drain().into_iter().find_map(|event| match event {
            crate::Event::Damage { amount, result: "hit", .. } => Some(amount),
            _ => None,
        });
        assert!((amount.unwrap() - expected).abs() < 1e-8);
    }
}

#[test]
fn rupture_requires_a_single_charge_and_cancels_the_demonstration() {
    let (mut run, mut foe) = scene(true);
    let actor = foe.flicker.as_mut().expect("actor");
    assert!(!actor.hit(crate::rank::Rank::Minor));
    ticks(&mut run, &mut foe, 39 + CHARGE - 1);
    let actor = foe.flicker.as_mut().expect("actor");
    assert!(!actor.hit(crate::rank::Rank::Minor));
    assert!(!actor.hit(crate::rank::Rank::Minor));
    assert!(actor.rupture(crate::rank::Rank::Minor));
    let mut lethal = actor.clone();
    lethal.die();
    assert!(lethal.burst());
    assert_eq!(lethal.phase, Phase::Death);
    assert!(actor.hit(crate::rank::Rank::Minor));
    assert!(!actor.demo);
    assert_eq!(actor.multiplier(), 1.5);
    ticks(&mut run, &mut foe, STUN - 1);
    assert_eq!(hunt(&foe).phase, Phase::Stun);
    ticks(&mut run, &mut foe, 1);
    assert_eq!(hunt(&foe).phase, Phase::Shift);
    ticks(&mut run, &mut foe, 29 + WAIT);
    let actor = foe.flicker.as_mut().expect("actor");
    assert_eq!(actor.phase, Phase::Charge);
    assert!(!actor.hit(crate::rank::Rank::Minor));
    assert!(!actor.rupture(crate::rank::Rank::Minor));
    ticks(&mut run, &mut foe, CHARGE);
    let actor = foe.flicker.as_mut().expect("actor");
    assert!(!actor.hit(crate::rank::Rank::Minor));
    assert_eq!(actor.stress, 0);
    actor.die();
    assert!(!actor.burst());
}

#[test]
fn a_shift_cut_short_by_a_pilot_stops_without_losing_its_cooldown() {
    let (mut run, mut foe) = scene(true);
    ticks(&mut run, &mut foe, 39 + CHARGE + FIRE);
    let [x, _, z] = hunt(&foe).to;
    pilot(&mut run, (foe.x + x) * 0.5, (foe.z + z) * 0.5);
    for _ in 0..29 {
        ticks(&mut run, &mut foe, 1);
        assert!(run.near(foe.x, foe.z) >= PILOT + 0.3);
        if hunt(&foe).phase != Phase::Shift {
            break;
        }
    }
    assert_eq!(hunt(&foe).phase, Phase::Idle);
    assert!(!hunt(&foe).invulnerable());
    assert!(hunt(&foe).cooldown > 86);
    let gap = run.near(foe.x, foe.z);
    ticks(&mut run, &mut foe, 2);
    assert!(run.near(foe.x, foe.z) > gap);
    assert!(hunt(&foe).backing);
}

#[test]
fn a_locked_beam_respects_live_panels_height_and_the_visible_edge_of_glass() {
    let (mut run, mut foe) = scene(false);
    pilot(&mut run, 4.8, 143.);
    let from = [11., 3.35, 143.];
    let dir = [-1., 0., 0.];
    let distance = clip(&run, from, dir, RANGE);
    assert!(!touches(&run, from, [11. - distance, 3.35, 143.]));
    // Low, live cover blocks damage even when the player approaches the beam end.
    pilot(&mut run, 8., 196.4);
    (foe.x, foe.lift, foe.z) = (12., 0., 196.4);
    let actor = foe.flicker.as_mut().expect("actor");
    actor.enter(Phase::Fire);
    actor.direction = dir;
    let hp = run.player.hp;
    ticks(&mut run, &mut foe, 1);
    assert!((hunt(&foe).ray[0] - 10.34).abs() < 1e-9);
    assert_eq!(run.player.hp, hp);
    run.smash_cover(10., 196.4);
    ticks(&mut run, &mut foe, 1);
    assert!(hunt(&foe).ray[0] < run.player.x);
    assert_eq!(run.player.hp, hp - 25.);
}

#[test]
fn a_different_shift_seed_or_stress_is_part_of_the_authoritative_fingerprint() {
    let (mut run, mut foe) = scene(true);
    ticks(&mut run, &mut foe, 39);
    run.host.push(foe);
    let before = run.fingerprint();
    run.host[0].flicker.as_mut().expect("actor").seed += 1;
    let different = run.fingerprint();
    assert_ne!(before, different);
    assert!(!run.host[0].flicker.as_mut().expect("actor").hit(crate::rank::Rank::Minor));
    assert_ne!(different, run.fingerprint());
}

#[test]
fn a_pilot_approaching_the_gallery_can_see_the_first_destination() {
    for (x, z, yaw) in [
        (5.6, 155., 0.),
        (5.6, 155., 0.45),
        (8., 151., 0.),
        (8., 151., 0.5),
        (10., 149., 0.),
        (12., 145., 0.),
        (9., 139., 0.),
    ] {
        let (mut run, mut foe) = scene(true);
        pilot(&mut run, x, z);
        run.player.yaw = yaw;
        ticks(&mut run, &mut foe, 39 + CHARGE + FIRE);
        let [tx, _, tz] = hunt(&foe).to;
        let forward = (tx - x) * libm::sin(yaw) - (tz - z) * libm::cos(yaw);
        assert_eq!(hunt(&foe).phase, Phase::Shift);
        assert!(forward > 0.82 * run.near(tx, tz));
        assert!(sees(&run, [tx, 2.42 + MUZZLE, tz], target(run.player)));
    }
}

#[test]
fn waiting_before_the_bend_preserves_the_tell_but_an_early_hit_can_wake_it() {
    for early in [true, false] {
        let (mut run, mut foe) = scene(true);
        run.furthest_z = 163.;
        ticks(&mut run, &mut foe, 350);
        assert_eq!(hunt(&foe).phase, Phase::Listen);
        assert_eq!(hunt(&foe).ready, 39);
        if early {
            foe.hp -= 1.;
        } else {
            run.furthest_z = 155.;
        }
        ticks(&mut run, &mut foe, 39);
        assert_eq!(hunt(&foe).phase, Phase::Charge);
        assert_eq!(hunt(&foe).tick, 0);
        assert!(hunt(&foe).demo);
    }
}

#[test]
fn a_regular_flicker_can_follow_a_pilot_around_the_next_bend() {
    let (mut run, foe) = scene(false);
    run.host.push(foe);
    pilot(&mut run, 5., 110.);
    run.furthest_z = 110.;
    let hp = run.player.hp;
    for _ in 0..1200 {
        run.t += 1. / 60.;
        run.pursue(1. / 60.);
        let foe = &run.host[0];
        assert_eq!(run.wall_at(foe.x, foe.z, 0.21), 0.);
        if run.player.hp < hp {
            assert_eq!(hunt(foe).phase, Phase::Fire);
            assert!(!hunt(foe).demo);
            return;
        }
    }
    let foe = &run.host[0];
    panic!("no pursuit from gallery at {}, {} {:?}", foe.x, foe.z, hunt(foe));
}

#[test]
fn only_the_specimen_holds_the_upper_deck_when_bypassed() {
    let (mut run, foe) = scene(true);
    run.host.push(foe);
    pilot(&mut run, 5., 110.);
    run.furthest_z = 110.;
    let hp = run.player.hp;
    for _ in 0..1000 {
        run.t += 1. / 60.;
        run.pursue(1. / 60.);
        assert!((127.0..=161.).contains(&run.host[0].z));
    }
    let foe = &run.host[0];
    assert!(foe.z < 127.1, "approach the exit, stopping at the edge of the gallery");
    assert_eq!(hunt(foe).phase, Phase::Idle);
    assert_eq!(run.player.hp, hp);
    pilot(&mut run, 9., 135.);
    run.pursue(1. / 60.);
    assert_eq!(hunt(&run.host[0]).phase, Phase::Charge);
    assert!(!hunt(&run.host[0]).demo);
}

#[test]
fn a_shoulder_cannot_cut_the_glass_corner_even_with_a_clear_centre_line() {
    let (mut run, mut foe) = scene(true);
    foe.z = 146.45;
    assert!(sees(&run, [11., 3.35, foe.z], [4., 3.35, foe.z]));
    // Inject a stale mark. The in-flight recheck must still stop the body before the glass.
    let actor = foe.flicker.as_mut().expect("actor");
    actor.enter(Phase::Shift);
    actor.from = [11., foe.lift, foe.z];
    actor.to = [4., foe.lift, foe.z];
    ticks(&mut run, &mut foe, 24);
    assert_eq!(hunt(&foe).phase, Phase::Idle);
    assert!(foe.x >= 7.35 && foe.x < 8.);
    assert_eq!(run.wall_at(foe.x, foe.z, 0.3), 0.);
}

#[test]
fn a_pilot_behind_the_specimen_is_protected_until_the_flicker_rounds_the_glass() {
    let (mut run, foe) = scene(true);
    run.host.push(foe);
    pilot(&mut run, 4., 143.);
    let hp = run.player.hp;
    for _ in 0..900 {
        run.t += 1. / 60.;
        run.pursue(1. / 60.);
        let foe = &run.host[0];
        assert_eq!(run.wall_at(foe.x, foe.z, 0.3), 0.);
        if run.player.hp < hp {
            assert!(sees(&run, [foe.x, foe.lift + MUZZLE, foe.z], target(run.player)));
            return;
        }
    }
    let foe = &run.host[0];
    panic!("no reacquisition at {}, {} {:?}", foe.x, foe.z, hunt(foe));
}

#[test]
fn a_flicker_waits_while_anothers_special_attack_is_on_the_same_soldier() {
    use crate::assault::{Cast, library::Move};
    let (mut run, mut foe) = scene(false);
    run.stand_on(crate::land::field::land(&[]));
    foe.round = 1;
    foe.flicker.as_mut().unwrap().ready = 0;
    let k = run.spawn(Kind::Husk, foe.x + 3., foe.z, 0.);
    let mut peer = run.host.remove(k);
    peer.flicker = Some(Flicker::new(2, false));
    run.host.push(peer);
    assert!(hunt(&foe).may_follow(&run, &foe));
    let peer = &mut run.host[0];
    let at = [run.player.x, run.player.motion.height, run.player.z];
    peer.intent.cast = Some(Box::new(Cast::base(peer, Move::Eruption, run.t, foe.prey, at)));
    assert!(!hunt(&foe).may_follow(&run, &foe));
    foe.prey += 1;
    assert!(hunt(&foe).may_follow(&run, &foe), "it is after somebody else");
}

#[test]
fn a_flicker_heats_the_panel_once_at_ignition_and_never_during_warning() {
    let (mut run, mut foe) = scene(false);
    pilot(&mut run, 8., 196.4);
    (foe.x, foe.lift, foe.z) = (12., 0., 196.4);
    let actor = foe.flicker.as_mut().unwrap();
    actor.enter(Phase::Charge);
    actor.tick = CHARGE - 2;
    actor.direction = [-1., 0., 0.];
    let sound = run.damage.clone();
    ticks(&mut run, &mut foe, 1);
    assert_eq!(run.damage, sound);
    ticks(&mut run, &mut foe, 1);
    assert_ne!(run.damage, sound);
    let scorched = run.damage.clone();
    ticks(&mut run, &mut foe, FIRE - 1);
    assert_eq!(run.damage, scorched);
}
